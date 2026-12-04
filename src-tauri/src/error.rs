use serde::Serialize;

/// 統一錯誤型別。對前端序列化成 `{ kind, code, message }`（additive；舊程式讀 `message` / `kind` 不破）。
///
/// `#[error(...)]` 屬性一律為中性英文，僅供 `Display` / Debug / log —— thiserror 屬性在編譯期展開，
/// 無法呼叫 `t!()`。使用者可見的 `message` 於序列化時以 `tf!` 依當前語言即時產生（見 `Serialize`）。
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("connection not found: {0}")]
    NotFound(String),

    #[error("connection failed: {0}")]
    Connect(String),

    #[error("query failed: {0}")]
    Query(String),

    #[error("unsupported database kind: {0}")]
    #[allow(dead_code)]
    Unsupported(String),

    #[error("pool exhausted or closed")]
    #[allow(dead_code)] // 保留：連線池耗盡 / 關閉時的錯誤類型（與 Unsupported 同為預留變體）
    PoolUnavailable,

    #[error("storage error: {0}")]
    Storage(String),

    #[error("ssh tunnel error: {0}")]
    Ssh(String),

    /// 本機終端機（PTY / shell）失敗。detail 已本地化。
    #[error("local terminal error: {0}")]
    LocalTerminal(String),

    /// SSH 認證被伺服器拒絕（帳號 / 密碼 / 金鑰 / OTP 不對）。傳輸層錯誤仍走 `Ssh`。
    #[error("ssh auth failed: {0}")]
    SshAuth(String),

    /// host key 驗證失敗：指紋不符、known_hosts 讀寫不到（fail-closed）。
    #[error("ssh host key rejected: {0}")]
    SshHostKey(String),

    /// 使用者在 host key / 密碼對話框按了取消，或連線中途被 `ssh_disconnect`。
    /// 前端收到此碼不該 toast（是使用者自己的動作）。
    #[error("ssh cancelled by user")]
    SshCancelled,

    /// SFTP 操作失敗（detail 已依 SFTP 狀態碼本地化）。
    #[error("sftp error: {0}")]
    Sftp(String),

    /// FTP / FTPS 操作失敗（detail 已本地化，或是伺服器回的那一行訊息）。
    #[error("ftp error: {0}")]
    Ftp(String),
    /// 遠端桌面（RDP / VNC / RustDesk）傳輸或協定錯誤。
    #[error("remote desktop error: {0}")]
    Rd(String),

    /// 遠端桌面認證被拒（帳號 / 密碼 / NLA）。
    #[error("remote desktop auth failed: {0}")]
    RdAuth(String),

    /// 使用者在憑證 / 認證對話框按了取消，或連線中途被 `rd_disconnect`。前端收到此碼不該 toast。
    #[error("remote desktop cancelled by user")]
    RdCancelled,

    /// 檔案 / 資料夾 / 二進位比對（掃描、讀檔、同步）失敗。detail 已本地化。
    #[error("compare error: {0}")]
    Compare(String),

    /// 比對視窗存檔時，檔案在開啟之後已被別人改過（mtime / 大小對不上）。detail 是完整句子。
    #[error("compare save conflict: {0}")]
    CompareConflict(String),

    /// 使用者取消了比對 / 同步工作。前端收到此碼不該 toast。
    #[error("compare cancelled by user")]
    CompareCancelled,

    /// 自動更新（查 Release、下載 / 驗證安裝檔、啟動安裝程式）失敗。detail 已本地化。
    #[error("update failed: {0}")]
    Update(String),

    /// 讀寫本機系統剪貼簿失敗。detail 已是完整的使用者可見句子。
    #[error("clipboard error: {0}")]
    Clipboard(String),

    /// 讀寫 Windows 使用者變數（`HKCU\Environment`）失敗，或這份 App 不是免安裝版。
    /// detail 已是完整的使用者可見句子（見 `commands::winenv`）。
    #[error("user environment error: {0}")]
    Env(String),

    /// 查詢超過全域逾時（毫秒）。注意：伺服器端查詢可能仍在執行，
    /// 前端錯誤文案應引導使用者以行程清單（ProcessList）手動 KILL。
    #[error("query timed out after {0} ms")]
    Timeout(u64),

    /// 寫入動作缺少明確確認（dbk CLI 的 `--yes` / `--force`）。detail 已是完整的使用者可見句子
    /// （含「未執行」與該補哪個旗標），故 `message()` 原樣輸出，不再外包一層「查詢失敗：」。
    #[error("confirmation required: {0}")]
    #[allow(dead_code)] // GUI 端不會產生此變體（改用對話框確認）
    NeedsConfirm(String),
}

impl AppError {
    /// 錯誤大類（snake_case）。維持與舊版序列化相同的值，前端 switch 不破。
    pub fn kind(&self) -> &'static str {
        match self {
            AppError::NotFound(_) => "not_found",
            AppError::Connect(_) => "connect",
            AppError::Query(_) => "query",
            AppError::Unsupported(_) => "unsupported",
            AppError::PoolUnavailable => "pool_unavailable",
            AppError::Storage(_) => "storage",
            AppError::LocalTerminal(_) => "local_terminal",
            AppError::Ssh(_) => "ssh",
            AppError::SshAuth(_) => "ssh_auth",
            AppError::SshHostKey(_) => "ssh_hostkey",
            AppError::SshCancelled => "ssh_cancelled",
            AppError::Sftp(_) => "sftp",
            AppError::Ftp(_) => "ftp",
            AppError::Rd(_) => "rd",
            AppError::RdAuth(_) => "rd_auth",
            AppError::RdCancelled => "rd_cancelled",
            AppError::Compare(_) => "compare",
            AppError::CompareConflict(_) => "compare_conflict",
            AppError::CompareCancelled => "compare_cancelled",
            AppError::Update(_) => "update",
            AppError::Clipboard(_) => "clipboard",
            AppError::Env(_) => "env",
            AppError::Timeout(_) => "timeout",
            AppError::NeedsConfirm(_) => "needs_confirm",
        }
    }

    /// 穩定的機器可讀錯誤碼（與語言無關；供前端分支 / 遙測用）。
    pub fn code(&self) -> &'static str {
        match self {
            AppError::NotFound(_) => "ERR_NOT_FOUND",
            AppError::Connect(_) => "ERR_CONNECT",
            AppError::Query(_) => "ERR_QUERY",
            AppError::Unsupported(_) => "ERR_UNSUPPORTED",
            AppError::PoolUnavailable => "ERR_POOL_UNAVAILABLE",
            AppError::Storage(_) => "ERR_STORAGE",
            AppError::LocalTerminal(_) => "ERR_LOCAL_TERMINAL",
            AppError::Ssh(_) => "ERR_SSH",
            AppError::SshAuth(_) => "ERR_SSH_AUTH",
            AppError::SshHostKey(_) => "ERR_SSH_HOSTKEY",
            AppError::SshCancelled => "ERR_SSH_CANCELLED",
            AppError::Sftp(_) => "ERR_SFTP",
            AppError::Ftp(_) => "ERR_FTP",
            AppError::Rd(_) => "ERR_RD",
            AppError::RdAuth(_) => "ERR_RD_AUTH",
            AppError::RdCancelled => "ERR_RD_CANCELLED",
            AppError::Compare(_) => "ERR_COMPARE",
            AppError::CompareConflict(_) => "ERR_COMPARE_CONFLICT",
            AppError::CompareCancelled => "ERR_COMPARE_CANCELLED",
            AppError::Update(_) => "ERR_UPDATE",
            AppError::Clipboard(_) => "ERR_CLIPBOARD",
            AppError::Env(_) => "ERR_ENV",
            AppError::Timeout(_) => "ERR_TIMEOUT",
            AppError::NeedsConfirm(_) => "ERR_NEEDS_CONFIRM",
        }
    }

    /// 使用者可見訊息，依當前語言即時產生。內層 detail（`{0}`）多為 call site 已本地化的字串
    /// 或原生驅動錯誤，此處僅做外層包裝與插值。
    pub fn message(&self) -> String {
        match self {
            AppError::NotFound(s) => tf!("找不到連線：{detail}", detail = s),
            AppError::Connect(s) => tf!("連線失敗：{detail}", detail = s),
            AppError::Query(s) => tf!("查詢失敗：{detail}", detail = s),
            AppError::Unsupported(s) => tf!("不支援的資料庫種類：{detail}", detail = s),
            AppError::PoolUnavailable => t!("連線池已耗盡或關閉").to_string(),
            AppError::Storage(s) => tf!("儲存錯誤：{detail}", detail = s),
            AppError::LocalTerminal(s) => tf!("本機終端機錯誤：{detail}", detail = s),
            AppError::Ssh(s) => tf!("SSH 通道錯誤：{detail}", detail = s),
            AppError::SshAuth(s) => tf!("SSH 認證失敗：{detail}", detail = s),
            AppError::SshHostKey(s) => tf!("SSH 主機金鑰驗證失敗：{detail}", detail = s),
            AppError::SshCancelled => t!("使用者已取消 SSH 連線").to_string(),
            AppError::Sftp(s) => tf!("SFTP 錯誤：{detail}", detail = s),
            AppError::Ftp(s) => tf!("FTP 錯誤：{detail}", detail = s),
            AppError::Rd(s) => tf!("遠端桌面錯誤：{detail}", detail = s),
            AppError::RdAuth(s) => tf!("遠端桌面認證失敗：{detail}", detail = s),
            AppError::RdCancelled => t!("使用者已取消遠端桌面連線").to_string(),
            AppError::Compare(s) => tf!("比對錯誤：{detail}", detail = s),
            AppError::CompareConflict(s) => s.clone(),
            AppError::CompareCancelled => t!("已取消比對").to_string(),
            AppError::Update(s) => tf!("更新失敗：{detail}", detail = s),
            AppError::Clipboard(s) => s.clone(),
            AppError::Env(s) => s.clone(),
            AppError::Timeout(ms) => tf!(
                "查詢逾時（{ms} ms）；伺服器端查詢可能仍在執行，可從行程清單手動終止",
                ms = ms
            ),
            AppError::NeedsConfirm(s) => s.clone(),
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 3)?;
        s.serialize_field("kind", self.kind())?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.message())?;
        s.end()
    }
}

pub type AppResult<T> = Result<T, AppError>;
