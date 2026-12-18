//! 本機終端機核心：portable-pty 在不同平台開真 PTY（Windows ConPTY / Unix openpty），
//! 把預設 shell 掛上去，輸出合併後走 `TermSink`（GUI 那端接 Tauri Channel），輸入寫回 master。
//!
//! 跟 SSH 終端機（`ssh/terminal.rs`）刻意用同一套 `TermEvent` / `TermSink`：前端只要換命令前綴，
//! xterm 接資料的方式完全一樣。讀端 / 結束偵測各在一條 std thread 上跑——portable-pty 是阻塞 API，
//! 不能放進 tokio runtime 的工作執行緒。

use std::collections::BTreeMap;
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

/// 預設 shell：跨平台。
/// - `DBKIT_SHELL` 可覆寫任何平台（驗證存在 / 裸命令名）。
/// - **Windows 以 PowerShell 為主**：優先 PowerShell 7 `pwsh.exe`，再 Windows PowerShell `powershell.exe`
///   （`%SystemRoot%\System32\WindowsPowerShell\v1.0\` / PATH），都沒有才退回 `COMSPEC`（cmd.exe）。
/// - macOS：`$SHELL`（GUI 啟動 app 時可能沒設），退回 `/bin/zsh` → `/bin/bash` → `/bin/sh`。
/// - Linux / 其他 Unix：`$SHELL`，退回 `/bin/bash` → `/bin/sh`。
fn default_shell() -> String {
    if let Some(s) = shell_env("DBKIT_SHELL") {
        return s;
    }
    #[cfg(windows)]
    {
        if let Some(pwsh) = find_windows_shell("pwsh.exe") {
            return pwsh;
        }
        if let Some(ps) = find_windows_shell("powershell.exe") {
            return ps;
        }
        shell_env("COMSPEC").unwrap_or_else(|| "cmd.exe".to_string())
    }
    #[cfg(not(windows))]
    {
        if let Some(s) = shell_env("SHELL") {
            return s;
        }
        #[cfg(target_os = "macos")]
        let fallbacks = ["/bin/zsh", "/bin/bash", "/bin/sh"];
        #[cfg(not(target_os = "macos"))]
        let fallbacks = ["/bin/bash", "/bin/sh"];
        fallbacks
            .iter()
            .find(|p| std::path::Path::new(p).exists())
            .unwrap_or(&"/bin/sh")
            .to_string()
    }
}

/// 在 PATH / System32 找 `pwsh.exe` / `powershell.exe`。
#[cfg(windows)]
fn find_windows_shell(exe: &str) -> Option<String> {
    if let Ok(path) = std::env::var("PATH") {
        for dir in path.split(';') {
            let dir = dir.trim();
            if dir.is_empty() {
                continue;
            }
            let cand = std::path::Path::new(dir).join(exe);
            if cand.is_file() {
                return Some(cand.to_string_lossy().to_string());
            }
        }
    }
    if exe.eq_ignore_ascii_case("powershell.exe") {
        let root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string());
        let ps = std::path::Path::new(&root)
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");
        if ps.is_file() {
            return Some(ps.to_string_lossy().to_string());
        }
    }
    None
}

/// PowerShell 啟動：不顯示 logo、保持互動，並把主控台輸入/輸出 + `$OutputEncoding` 設為 UTF-8。
#[cfg(windows)]
fn is_powershell(shell: &str) -> bool {
    let s = shell.to_lowercase();
    s.ends_with("pwsh.exe") || s.ends_with("powershell.exe") || s.ends_with("pwsh") || s.ends_with("powershell")
}

/// 讀環境變數當 shell：空白略過；路徑含分隔符就要確認存在；裸命令名（cmd.exe / zsh）交給 PATH 解析。
fn shell_env(key: &str) -> Option<String> {
    let v = std::env::var(key).ok()?;
    let v = v.trim().to_string();
    if v.is_empty() {
        return None;
    }
    let looks_like_path = v.contains('\\') || v.contains('/');
    if !looks_like_path || std::path::Path::new(&v).exists() {
        return Some(v);
    }
    None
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
    /// 開 PTY + shell，並啟動讀端 / 結束偵測。
    pub fn open(cols: u32, rows: u32, sink: TermSink) -> AppResult<Arc<Self>> {
        let pty = native_pty_system();
        let pair = pty
            .openpty(size_of(cols, rows))
            .map_err(|e| AppError::LocalTerminal(tf!("開啟本機終端機失敗：{e}", e = e)))?;
        let shell = default_shell();
        let mut cmd = CommandBuilder::new(shell.clone());
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        #[cfg(windows)]
        {
            cmd.env("CLICOLOR_FORCE", "1");
            cmd.env("POWERSHELL_TELEMETRY_OPTOUT", "1");
            // 只帶 -NoLogo、不另外跑 -Command：先前的 UTF-8 設定腳本在 ConPTY 下會讓互動
            // shell 卡在啟動階段（畫面空白、不接受輸入）。環境變數改由 CommandBuilder 直接帶入；
            // ConPTY 的輸出本身就是 UTF-8，不必再改 Console 編碼。
            if is_powershell(&shell) {
                cmd.arg("-NoLogo");
            }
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
