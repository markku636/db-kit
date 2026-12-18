//! 本機終端機核心：portable-pty 在不同平台開真 PTY（Windows ConPTY / Unix openpty），
//! 把預設 shell 掛上去，輸出合併後走 `TermSink`（GUI 那端接 Tauri Channel），輸入寫回 master。
//!
//! 跟 SSH 終端機（`ssh/terminal.rs`）刻意用同一套 `TermEvent` / `TermSink`：前端只要換命令前綴，
//! xterm 接資料的方式完全一樣。讀端 / 結束偵測各在一條 std thread 上跑——portable-pty 是阻塞 API，
//! 不能放進 tokio runtime 的工作執行緒。

use std::collections::{BTreeMap, HashSet};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::RecvTimeoutError;
use std::sync::Arc;
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use parking_lot::Mutex;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};

use crate::error::{AppError, AppResult};
use crate::ssh::terminal::{TermEvent, TermSink};

/// 輸出合併門檻：與 SSH 一致（IPC 才是瓶頸，不是 xterm）。
const COALESCE_BYTES: usize = 16 * 1024;
const COALESCE_DELAY: Duration = Duration::from_millis(8);
/// 子程序結束用輪詢而非阻塞 wait，才能同時支援「關閉終端機」。
const EXIT_POLL: Duration = Duration::from_millis(120);
/// 同時活著的本機終端上限（避免使用者一直開分頁吃滿行程）。
pub const MAX_LOCAL_TERMS: usize = 16;

fn size_of(cols: u32, rows: u32) -> PtySize {
    PtySize {
        cols: cols.max(1).min(u16::MAX as u32) as u16,
        rows: rows.max(1).min(u16::MAX as u32) as u16,
        pixel_width: 0,
        pixel_height: 0,
    }
}

/// 一個自動偵測到的本機 shell；`id` 由前端存進分頁，重新連線時原樣送回。
#[derive(Clone, Debug, serde::Serialize)]
pub struct LocalShellInfo {
    pub id: String,
    pub label: String,
    pub path: String,
    /// powershell / cmd / git-bash / bash / zsh / fish / sh / other
    pub kind: String,
}

#[derive(Clone, Debug, serde::Serialize)]
pub struct LocalShellList {
    pub default_id: String,
    pub shells: Vec<LocalShellInfo>,
}

fn env_nonempty(key: &str) -> Option<String> {
    let v = std::env::var(key).ok()?;
    let v = v.trim();
    if v.is_empty() {
        None
    } else {
        Some(v.to_string())
    }
}

/// 讀環境變數當 shell：空白略過；路徑含分隔符就要確認存在；裸命令名（cmd.exe / zsh）交給 PATH 解析。
fn shell_env(key: &str) -> Option<String> {
    let v = env_nonempty(key)?;
    let looks_like_path = v.contains('\\') || v.contains('/');
    if !looks_like_path || std::path::Path::new(&v).exists() {
        return Some(v);
    }
    None
}

/// 掃 PATH 找可執行檔（Windows PATH 以 `;` 分隔，Unix 以 `:`；個別項目可能被雙引號包住）。
fn find_in_path(exe: &str) -> Option<String> {
    let path = env_nonempty("PATH")?;
    #[cfg(windows)]
    let dirs: Vec<String> = path
        .split(';')
        .map(|d| d.trim().trim_matches('"').to_string())
        .filter(|d| !d.is_empty())
        .collect();
    #[cfg(not(windows))]
    let dirs: Vec<String> = path
        .split(':')
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty())
        .collect();
    for dir in dirs {
        let cand = std::path::Path::new(&dir).join(exe);
        if cand.is_file() {
            return Some(cand.to_string_lossy().to_string());
        }
    }
    None
}

fn same_path(a: &str, b: &str) -> bool {
    let key = |p: &str| {
        std::fs::canonicalize(p)
            .map(|x| x.to_string_lossy().to_lowercase())
            .unwrap_or_else(|_| p.to_lowercase())
    };
    key(a) == key(b)
}

fn shell_kind_for_path(path: &str) -> &'static str {
    let lower = path.to_lowercase();
    let file = lower.rsplit(|c| c == '\\' || c == '/').next().unwrap_or(&lower);
    let stem = file.strip_suffix(".exe").unwrap_or(file);
    match stem {
        "pwsh" | "powershell" => "powershell",
        "cmd" => "cmd",
        "bash" => {
            if lower.contains("git") {
                "git-bash"
            } else {
                "bash"
            }
        }
        "zsh" => "zsh",
        "fish" => "fish",
        "sh" | "dash" => "sh",
        _ => "other",
    }
}

fn shell_label_for_path(path: &str) -> String {
    let lower = path.to_lowercase();
    let file = lower.rsplit(|c| c == '\\' || c == '/').next().unwrap_or(&lower);
    let stem = file.strip_suffix(".exe").unwrap_or(file);
    match stem {
        "pwsh" => "PowerShell 7+".to_string(),
        "powershell" => "Windows PowerShell".to_string(),
        "cmd" => "Command Prompt".to_string(),
        "bash" => {
            if lower.contains("git") {
                "Git Bash".to_string()
            } else {
                "Bash".to_string()
            }
        }
        "zsh" => "Zsh".to_string(),
        "fish" => "Fish".to_string(),
        "sh" | "dash" => "sh".to_string(),
        _ => file.to_string(),
    }
}

fn mk_shell(id: &str, label: &str, kind: &str, path: String) -> LocalShellInfo {
    LocalShellInfo {
        id: id.to_string(),
        label: label.to_string(),
        path,
        kind: kind.to_string(),
    }
}

fn push_shell(out: &mut Vec<LocalShellInfo>, seen: &mut HashSet<String>, info: LocalShellInfo) {
    // 以 canonicalize 後的路徑去重：Windows 大小寫不敏感；Unix 上 /bin 與 /usr/bin 常互為 symlink。
    let key = std::fs::canonicalize(&info.path)
        .map(|p| p.to_string_lossy().to_lowercase())
        .unwrap_or_else(|_| info.path.to_lowercase());
    if seen.insert(key) {
        out.push(info);
    }
}

#[cfg(windows)]
fn env_join(var: &str, rest: &[&str]) -> Option<String> {
    let base = env_nonempty(var)?;
    let mut p = std::path::PathBuf::from(base);
    for part in rest {
        p.push(part);
    }
    p.is_file().then(|| p.to_string_lossy().to_string())
}

#[cfg(windows)]
fn system_root() -> String {
    env_nonempty("SystemRoot").unwrap_or_else(|| r"C:\Windows".to_string())
}

/// 找 Git for Windows 的 bash.exe：常見安裝目錄、從 PATH 上的 git.exe 反推根目錄、最後才直接看 PATH。
#[cfg(windows)]
fn find_git_bash() -> Option<String> {
    let mut roots: Vec<std::path::PathBuf> = Vec::new();
    for var in ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"] {
        if let Some(base) = env_nonempty(var) {
            roots.push(std::path::Path::new(&base).join("Git"));
        }
    }
    if let Some(local) = env_nonempty("LOCALAPPDATA") {
        roots.push(std::path::Path::new(&local).join("Programs").join("Git"));
    }
    if let Some(profile) = env_nonempty("USERPROFILE") {
        roots.push(std::path::Path::new(&profile).join("scoop").join("apps").join("git").join("current"));
    }
    if let Some(git) = find_in_path("git.exe") {
        let mut cur = std::path::Path::new(&git).parent().map(|p| p.to_path_buf());
        for _ in 0..4 {
            let Some(dir) = cur else { break };
            if dir.join("bin").join("bash.exe").is_file() || dir.join("usr").join("bin").join("bash.exe").is_file() {
                roots.push(dir);
                break;
            }
            cur = dir.parent().map(|p| p.to_path_buf());
        }
    }
    for root in roots {
        let bin = root.join("bin").join("bash.exe");
        if bin.is_file() {
            return Some(bin.to_string_lossy().to_string());
        }
        let usr = root.join("usr").join("bin").join("bash.exe");
        if usr.is_file() {
            return Some(usr.to_string_lossy().to_string());
        }
    }
    // PATH 上直接有 bash.exe（排除 System32 / SysWOW64 裡的 WSL 舊啟動器）。
    if let Some(bash) = find_in_path("bash.exe") {
        let low = bash.to_lowercase();
        if !low.contains("\\windows\\system32\\") && !low.contains("\\windows\\syswow64\\") {
            return Some(bash);
        }
    }
    None
}

/// Windows 偵測順序＝預設優先序：PowerShell 7+ → Windows PowerShell → Command Prompt → Git Bash。
#[cfg(windows)]
fn detect_shells() -> Vec<LocalShellInfo> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();

    let pwsh = find_in_path("pwsh.exe")
        .or_else(|| env_join("ProgramFiles", &["PowerShell", "7", "pwsh.exe"]))
        .or_else(|| env_join("ProgramW6432", &["PowerShell", "7", "pwsh.exe"]))
        .or_else(|| env_join("ProgramFiles", &["PowerShell", "7-preview", "pwsh.exe"]))
        .or_else(|| env_join("LOCALAPPDATA", &["Microsoft", "WindowsApps", "pwsh.exe"]))
        .or_else(|| env_join("USERPROFILE", &["scoop", "shims", "pwsh.exe"]));
    if let Some(path) = pwsh {
        push_shell(&mut out, &mut seen, mk_shell("pwsh", "PowerShell 7+", "powershell", path));
    }

    let ps5 = find_in_path("powershell.exe").or_else(|| {
        let p = std::path::Path::new(&system_root())
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");
        p.is_file().then(|| p.to_string_lossy().to_string())
    });
    if let Some(path) = ps5 {
        push_shell(&mut out, &mut seen, mk_shell("powershell", "Windows PowerShell", "powershell", path));
    }

    let cmd = env_nonempty("COMSPEC")
        .filter(|p| std::path::Path::new(p).is_file())
        .or_else(|| {
            let p = std::path::Path::new(&system_root()).join("System32").join("cmd.exe");
            p.is_file().then(|| p.to_string_lossy().to_string())
        })
        .or_else(|| find_in_path("cmd.exe"));
    if let Some(path) = cmd {
        push_shell(&mut out, &mut seen, mk_shell("cmd", "Command Prompt", "cmd", path));
    }

    if let Some(path) = find_git_bash() {
        push_shell(&mut out, &mut seen, mk_shell("git-bash", "Git Bash", "git-bash", path));
    }

    out
}

/// Unix：`$SHELL` 優先，再掃常見目錄的 zsh / bash / fish / sh（symlink 去重）。
#[cfg(not(windows))]
fn detect_shells() -> Vec<LocalShellInfo> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let mut push_posix = |path: String| {
        let kind = shell_kind_for_path(&path);
        let base = std::path::Path::new(&path)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("sh")
            .to_lowercase();
        let id = match kind {
            "zsh" => "zsh".to_string(),
            "bash" => "bash".to_string(),
            "fish" => "fish".to_string(),
            "sh" => "sh".to_string(),
            _ => base,
        };
        let label = shell_label_for_path(&path);
        push_shell(&mut out, &mut seen, LocalShellInfo { id, label, path, kind: kind.to_string() });
    };

    if let Some(sh) = shell_env("SHELL") {
        push_posix(sh);
    }
    for dir in ["/bin", "/usr/bin", "/usr/local/bin", "/opt/homebrew/bin"] {
        for exe in ["zsh", "bash", "fish", "sh"] {
            let p = std::path::Path::new(dir).join(exe);
            if p.is_file() {
                push_posix(p.to_string_lossy().to_string());
            }
        }
    }
    out
}

/// 偵測本機可用的 shell 清單（前端側欄「本機連線」與開啟分頁時選 shell 用）。
/// `DBKIT_SHELL` 仍可覆寫：優先當預設，若不在偵測清單內會以 id `env` 插到最前面。
pub fn shell_list() -> LocalShellList {
    let mut shells = detect_shells();
    let mut default_id = shells.first().map(|s| s.id.clone()).unwrap_or_default();

    if let Some(raw) = shell_env("DBKIT_SHELL") {
        let resolved = if raw.contains('\\') || raw.contains('/') {
            raw.clone()
        } else {
            find_in_path(&raw).unwrap_or(raw.clone())
        };
        if let Some(existing) = shells.iter().find(|s| same_path(&s.path, &resolved)).cloned() {
            default_id = existing.id;
        } else {
            let kind = shell_kind_for_path(&resolved);
            let label = format!("{} (DBKIT_SHELL)", shell_label_for_path(&resolved));
            shells.insert(
                0,
                LocalShellInfo { id: "env".to_string(), label, path: resolved, kind: kind.to_string() },
            );
            default_id = "env".to_string();
        }
    }

    if shells.is_empty() {
        // 幾乎不會發生：仍保留一個平台後備，讓錯誤留在 spawn 時而非空白清單。
        #[cfg(windows)]
        {
            let path = std::path::Path::new(&system_root())
                .join("System32")
                .join("cmd.exe")
                .to_string_lossy()
                .to_string();
            shells.push(mk_shell("cmd", "Command Prompt", "cmd", path));
            default_id = "cmd".to_string();
        }
        #[cfg(not(windows))]
        {
            let path = shell_env("SHELL").unwrap_or_else(|| "/bin/sh".to_string());
            let kind = shell_kind_for_path(&path);
            shells.push(mk_shell("sh", "sh", kind, path));
            default_id = "sh".to_string();
        }
    }

    LocalShellList { default_id, shells }
}

/// 依前端傳來的 shell id 找對應偵測結果；None = 預設 shell。
fn resolve_shell(shell: Option<&str>) -> AppResult<LocalShellInfo> {
    let list = shell_list();
    if let Some(id) = shell.and_then(|s| {
        let s = s.trim();
        (!s.is_empty()).then_some(s)
    }) {
        return list
            .shells
            .into_iter()
            .find(|s| s.id == id)
            .ok_or_else(|| AppError::LocalTerminal(tf!("找不到指定的本機 shell：{id}", id = id)));
    }
    let default_id = list.default_id;
    list.shells
        .into_iter()
        .find(|s| s.id == default_id)
        .ok_or_else(|| AppError::LocalTerminal(t!("沒有可用的本機 shell").into()))
}

/// 一條活著的本機 PTY。包 Arc 給 command 共用；所有方法都是 `&self`。
pub struct LocalTerm {
    master: Mutex<Box<dyn MasterPty + Send>>,
    /// Option 是為了 close 時直接 drop 掉 writer（等價於送 EOF 給 shell）。
    writer: Mutex<Option<Box<dyn Write + Send>>>,
    child: Mutex<Box<dyn Child + Send + Sync>>,
    reader: Mutex<Option<JoinHandle<()>>>,
    flusher: Mutex<Option<JoinHandle<()>>>,
    watcher: Mutex<Option<JoinHandle<()>>>,
    /// 手動 close 時不要再把「shell 結束」當事件送一次給已卸載的前端。
    closing: Arc<AtomicBool>,
}

impl LocalTerm {
    /// 開 PTY + shell，並啟動讀端 / 結束偵測。`shell` = `local_term_shells` 的 id（None = 預設）。
    pub fn open(cols: u32, rows: u32, shell: Option<String>, sink: TermSink) -> AppResult<Arc<Self>> {
        let pty = native_pty_system();
        let pair = pty
            .openpty(size_of(cols, rows))
            .map_err(|e| AppError::LocalTerminal(tf!("開啟本機終端機失敗：{e}", e = e)))?;
        let spec = resolve_shell(shell.as_deref())?;
        let mut cmd = CommandBuilder::new(&spec.path);
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        #[cfg(windows)]
        cmd.env("CLICOLOR_FORCE", "1");
        match spec.kind.as_str() {
            "powershell" => {
                // 只帶 -NoLogo、不另外跑 -Command：先前的 UTF-8 設定腳本在 ConPTY 下會讓互動
                // shell 卡在啟動階段（畫面空白、不接受輸入）。環境變數改由 CommandBuilder 直接帶入；
                // ConPTY 的輸出本身就是 UTF-8，不必再改 Console 編碼。
                cmd.env("POWERSHELL_TELEMETRY_OPTOUT", "1");
                cmd.arg("-NoLogo");
            }
            "git-bash" => {
                // 與 Windows Terminal 的 Git Bash profile 相同：登入 + 互動式 shell。
                cmd.arg("-l");
                cmd.arg("-i");
            }
            _ => {}
        }
        if let Some(home) = dirs::home_dir() {
            cmd.cwd(home);
        }
        let child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| AppError::LocalTerminal(tf!("啟動本機 shell 失敗：{e}", e = e)))?;
        // 釋放 slave 端握有的句柄（官方範例同樣在 spawn 後立刻 drop）；留著會讓父行程
        // 替 child 撐著 PTY，Unix 上等不到 EOF、Windows 上也多佔一份 ConPTY 控制代碼。
        drop(pair.slave);
        let mut reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| AppError::LocalTerminal(tf!("讀取本機終端機失敗：{e}", e = e)))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| AppError::LocalTerminal(tf!("寫入本機終端機失敗：{e}", e = e)))?;

        let term = Arc::new(Self {
            master: Mutex::new(pair.master),
            writer: Mutex::new(Some(writer)),
            child: Mutex::new(child),
            reader: Mutex::new(None),
            flusher: Mutex::new(None),
            watcher: Mutex::new(None),
            closing: Arc::new(AtomicBool::new(false)),
        });

        // 讀端與輸出合併分兩條執行緒：先前把「累積 / 8ms 合併」寫在阻塞的 read 迴圈裡，
        // read 一停就會一直卡在 pending，小量輸出（例如 PowerShell 提示符）永遠送不出去。
        // 改由 mpsc 把讀到的 bytes 交給合併執行緒，閒置滿 COALESCE_DELAY 就 flush。
        let (chunk_tx, chunk_rx) = std::sync::mpsc::channel::<Vec<u8>>();
        *term.reader.lock() = Some(thread::spawn(move || {
            let mut buf = [0u8; 16 * 1024];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        if chunk_tx.send(buf[..n].to_vec()).is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        }));
        let read_sink = sink.clone();
        *term.flusher.lock() = Some(thread::spawn(move || {
            let mut pending: Vec<u8> = Vec::new();
            let mut deadline: Option<Instant> = None;
            loop {
                let res = match deadline {
                    None => chunk_rx.recv().map_err(|_| RecvTimeoutError::Disconnected),
                    Some(d) => chunk_rx.recv_timeout(d.saturating_duration_since(Instant::now())),
                };
                match res {
                    Ok(chunk) => {
                        if deadline.is_none() {
                            deadline = Some(Instant::now() + COALESCE_DELAY);
                        }
                        pending.extend_from_slice(&chunk);
                        if pending.len() >= COALESCE_BYTES {
                            read_sink(TermEvent::Data(std::mem::take(&mut pending)));
                            deadline = None;
                        }
                    }
                    Err(RecvTimeoutError::Timeout) => {
                        if !pending.is_empty() {
                            read_sink(TermEvent::Data(std::mem::take(&mut pending)));
                        }
                        deadline = None;
                    }
                    Err(RecvTimeoutError::Disconnected) => {
                        if !pending.is_empty() {
                            read_sink(TermEvent::Data(pending));
                        }
                        break;
                    }
                }
            }
        }));

        let watch_term = term.clone();
        *term.watcher.lock() = Some(thread::spawn(move || loop {
            let status = {
                let mut c = watch_term.child.lock();
                c.try_wait().ok().flatten()
            };
            if let Some(st) = status {
                if !watch_term.closing.swap(true, Ordering::SeqCst) {
                    sink(TermEvent::Exit {
                        status: Some(st.exit_code()),
                        signal: st.signal().map(str::to_string),
                    });
                }
                break;
            }
            if watch_term.closing.load(Ordering::SeqCst) {
                break;
            }
            thread::sleep(EXIT_POLL);
        }));

        Ok(term)
    }

    /// xterm `onData` / `onBinary` 的輸入。
    pub fn write(&self, data: &[u8]) -> AppResult<()> {
        if data.is_empty() {
            return Ok(());
        }
        let mut w = self.writer.lock();
        let writer = w
            .as_mut()
            .ok_or_else(|| AppError::LocalTerminal(t!("本機終端機已關閉").into()))?;
        writer
            .write_all(data)
            .map_err(|e| AppError::LocalTerminal(tf!("寫入本機終端機失敗：{e}", e = e)))?;
        writer
            .flush()
            .map_err(|e| AppError::LocalTerminal(tf!("寫入本機終端機失敗：{e}", e = e)))
    }

    /// 送一整行（補 `\r`）：命令列輸入條與 AI 送到終端機專用。
    pub fn send_line(&self, line: &str) -> AppResult<()> {
        let mut s = line.trim_end_matches(['\r', '\n']).to_string();
        s.push('\r');
        self.write(s.as_bytes())
    }

    pub fn resize(&self, cols: u32, rows: u32) -> AppResult<()> {
        self.master
            .lock()
            .resize(size_of(cols, rows))
            .map_err(|e| AppError::LocalTerminal(tf!("調整本機終端機大小失敗：{e}", e = e)))
    }

    /// 關掉 shell：先標記，再殺子程序 + drop writer，讓兩條背景執行緒自然結束。
    pub fn close(&self) {
        self.closing.store(true, Ordering::SeqCst);
        {
            let mut c = self.child.lock();
            let _ = c.kill();
        }
        let _ = self.writer.lock().take();
        if let Some(r) = self.reader.lock().take() {
            // 不等 join：讀端阻塞在 pipe 上，kill 之後會自己 EOF；join 只會拖慢關分頁。
            drop(r);
        }
        if let Some(f) = self.flusher.lock().take() {
            drop(f);
        }
        if let Some(w) = self.watcher.lock().take() {
            drop(w);
        }
    }
}

/// 本機終端機 registry（每個分頁一個 term_id）。
pub struct LocalTerminalRuntime {
    terms: Mutex<BTreeMap<String, Arc<LocalTerm>>>,
}

impl Default for LocalTerminalRuntime {
    fn default() -> Self {
        Self::new()
    }
}

impl LocalTerminalRuntime {
    pub fn new() -> Self {
        Self { terms: Mutex::new(BTreeMap::new()) }
    }

    pub fn insert(&self, id: String, term: Arc<LocalTerm>) -> AppResult<()> {
        let mut terms = self.terms.lock();
        if terms.len() >= MAX_LOCAL_TERMS && !terms.contains_key(&id) {
            return Err(AppError::LocalTerminal(
                t!("本機終端機開得太多了，請先關掉幾個分頁").into(),
            ));
        }
        terms.insert(id, term);
        Ok(())
    }

    pub fn term(&self, id: &str) -> AppResult<Arc<LocalTerm>> {
        self.terms
            .lock()
            .get(id)
            .cloned()
            .ok_or_else(|| AppError::LocalTerminal(t!("本機終端機不存在").into()))
    }

    pub fn remove(&self, id: &str) -> Option<Arc<LocalTerm>> {
        self.terms.lock().remove(id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shell_kind_and_label_from_path() {
        assert_eq!(shell_kind_for_path(r"C:\Program Files\Git\bin\bash.exe"), "git-bash");
        assert_eq!(shell_label_for_path(r"C:\Program Files\Git\bin\bash.exe"), "Git Bash");
        assert_eq!(shell_kind_for_path(r"C:\Program Files\PowerShell\7\pwsh.exe"), "powershell");
        assert_eq!(shell_label_for_path(r"C:\Program Files\PowerShell\7\pwsh.exe"), "PowerShell 7+");
        assert_eq!(shell_label_for_path(r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"), "Windows PowerShell");
        assert_eq!(shell_label_for_path(r"C:\Windows\System32\cmd.exe"), "Command Prompt");
        assert_eq!(shell_kind_for_path("/bin/zsh"), "zsh");
        assert_eq!(shell_label_for_path("/usr/bin/fish"), "Fish");
    }

    #[test]
    fn shell_list_has_valid_default() {
        let list = shell_list();
        assert!(!list.shells.is_empty());
        assert!(list.shells.iter().any(|s| s.id == list.default_id));
        assert!(list.shells.iter().all(|s| !s.path.is_empty() && !s.label.is_empty()));
    }
}
