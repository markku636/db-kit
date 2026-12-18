// AI 資源庫（人設 / 技能 / 提示範本）的 command。
pub mod ai_library;
// 本機系統剪貼簿的文字讀寫（SSH 終端機、各處的「複製」、遠端桌面的剪貼簿同步共用）。
pub mod clipboard;
// 檔案 / 資料夾 / 二進位比對的 command。
pub mod filecmp;
// 本機終端機（PTY shell）的 command。
pub mod local_terminal;
// MCP 設定（AI 用戶端設定的產生 / 寫入、背景 HTTP 伺服器）的 command。
pub mod mcp;
// 遠端桌面（RDP / VNC）的 command。
pub mod rd;
pub mod tenon;
// SSH 終端機 / SFTP / 已存主機的 command（含 TauriUi）。
pub mod ssh;
// 自動更新（從 GitHub Release 下載安裝檔、驗證後交給安裝程式）的 command。
pub mod update;
// Windows 免安裝版的「使用者變數」（HKCU\Environment）設定，含「把資料夾加進 PATH」。
pub mod winenv;
// Docker（容器 / 映像 / volume / network、log 與 exec 串流）的 command。
#[cfg(feature = "docker")]
pub mod docker;
// 預存程序整合測試（核心在 crate::sptest）。
pub mod sptest;
// Kubernetes（資源 / YAML / 事件 / 指標、log 與 exec 串流、port-forward）的 command。
#[cfg(feature = "docker")]
pub mod k8s;

use std::collections::HashMap;
use std::sync::Arc;

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use parking_lot::Mutex;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::backup::{self, BackupResult};
use crate::db::{
    AlterOp, BatchUpdateResult, BigKey, CellEdit, ClientInfo, ColumnInfo, ConnectionConfig, DataQuery, ErModel,
    DbKind, ForeignKeyInfo, KeyDetail, KeyEdit, KeyPage, MongoIndexOptions, MongoIndexStat, MongoOp,
    MongoProfile, MongoSlowQuery, MongoValidation, PagedData, PoolStatus, QueryResult, RedisKeys,
    RoutineInfo, RowDelete, RowInsert, SearchHit, SearchOptions, ServerInfoSection, SlowLogEntry, TableColumns,
    TableInfo, ValidationReport,
};
use crate::error::{AppError, AppResult};
use crate::manager::ConnectionManager;
use crate::db::redis::{RedisImportKey, RedisImportSummary, RedisKeyspaceSummary};
use crate::scheduler::{self, BackupHistoryEntry, BackupSchedule, BackupStatus};
use crate::store::{self, PersistedConnection};
#[cfg(feature = "kafka")]
use crate::db::kafka::dto::{
    KafkaBatchResult, KafkaClusterInfo, KafkaConfigEntry, KafkaConsumeQuery, KafkaConsumeResult,
    KafkaConsumerGroup, KafkaCreateTopicSpec, KafkaDeleteRecordsResult, KafkaGroupDetail,
    KafkaHealthReport, KafkaOffsetPlanRow, KafkaOffsetReset, KafkaPartitionInfo,
    KafkaProduceRequest, KafkaProduceResult, KafkaSchema, KafkaSchemaSubject, KafkaStart, KafkaTopic,
};
#[cfg(feature = "elastic")]
use crate::db::elastic::dto::{EsClusterHealth, EsIndexInfo, EsNodeInfo};
#[cfg(feature = "rabbitmq")]
use crate::db::rabbitmq::dto::{
    RabbitExchange, RabbitMessage, RabbitOverview, RabbitPublishResult, RabbitQueue,
};

pub struct AppState {
    /// 包 `Arc`：壓測 worker 以 `tokio::spawn` 送進 runtime 執行緒池才是真並行，
    /// 而 spawn 的 future 需要 'static —— 借用 `&ConnectionManager` 滿足不了。
    /// 其餘呼叫端不受影響（`Arc<T>` deref 成 `T`，`state.manager.query(..)` 寫法不變）。
    pub manager: Arc<ConnectionManager>,
    /// 排程清單的執行時權威副本（背景迴圈每 tick 讀取；命令變更後持久化）。
    pub schedules: Arc<Mutex<Vec<BackupSchedule>>>,
    /// 序列化 history.json 的讀-改-寫（避免排程 append 與 clear_history 競態）。
    pub history_lock: Arc<tokio::sync::Mutex<()>>,
    /// 唯讀連線 id（前端 setConnReadonly 同步過來）。後端指令通道也要擋，
    /// 不能只靠 UI 按鈕隱藏——Mongo DDL / query DSL 都能直接寫入。
    pub readonly_conns: Arc<Mutex<std::collections::HashSet<String>>>,
    /// Redis Pub/Sub 訂閱的背景任務（key = 連線 id）。重新訂閱 / 取消訂閱 / 斷線時 abort。
    pub pubsub: Arc<Mutex<HashMap<String, tauri::async_runtime::JoinHandle<()>>>>,
    /// Redis MONITOR 的背景任務（key = 連線 id）。MONITOR 會讓連線只收推播，必須用專屬連線。
    pub redis_monitors: Arc<Mutex<HashMap<String, tauri::async_runtime::JoinHandle<()>>>>,
    /// AI 助手進行中的問答背景任務（key = req_id）。取消時 abort 即終止 claude 子程序。
    pub agent_jobs: Arc<Mutex<HashMap<String, tauri::async_runtime::JoinHandle<()>>>>,
    /// HTTP 供應商（Anthropic / OpenAI 相容）的對話歷史（key = session id）。
    /// CLI 後端的 session 由 CLI 自己保管，走 HTTP 就得自己存 —— 每回合整串重送，
    /// 故 `llm::agent_loop::trim_history` 會修剪長度。App 關閉即消失（不落地）。
    pub llm_sessions: Arc<Mutex<HashMap<String, Vec<crate::llm::Message>>>>,
    /// 本機終端機的登記簿：活著的 PTY（key = term_id）。
    pub local: Arc<crate::local_terminal::LocalTerminalRuntime>,
    /// SSH 終端機 / SFTP 的登記簿：活著的連線、終端、SFTP、待答提示、傳輸取消旗標。
    /// 包 `Arc`：傳輸背景任務與斷線 watcher 都要 `'static` 地拿著它。
    pub ssh: Arc<crate::ssh::SshRuntime>,
    /// 遠端桌面（RDP / VNC）的登記簿：活著的連線與待答提示。
    pub rd: Arc<crate::rd::RdRuntime>,
    /// Kafka live-tail 的取消旗標（key = 連線 id；每連線一個 tail）。停止 / 斷線時設 true，
    /// poll 執行緒下一輪見到即退出並釋放 consumer（BaseConsumer drop 快速）。
    #[cfg(feature = "kafka")]
    pub kafka_tails: Arc<Mutex<HashMap<String, Arc<std::sync::atomic::AtomicBool>>>>,
    /// Kafka 長跑工作的取消旗標（key = "{連線 id}:{kind}"，如 "c1:scan" / "c1:csv"）。
    #[cfg(feature = "kafka")]
    pub kafka_jobs: Arc<Mutex<HashMap<String, Arc<std::sync::atomic::AtomicBool>>>>,
    /// Kafka 背景取樣器的取消旗標（key = 連線 id；每連線一個取樣器）。
    #[cfg(feature = "kafka")]
    pub kafka_samplers: Arc<Mutex<HashMap<String, Arc<std::sync::atomic::AtomicBool>>>>,
    /// Kafka 指標環形緩衝（key = 連線 id；上限 2880 點 = 24h@30s）。
    #[cfg(feature = "kafka")]
    pub kafka_metrics: Arc<Mutex<HashMap<String, std::collections::VecDeque<crate::db::kafka::dto::KafkaSample>>>>,
    /// Kafka 告警規則的執行時權威副本（取樣 tick 評估；命令變更後持久化）。
    #[cfg(feature = "kafka")]
    pub kafka_alert_rules: Arc<Mutex<Vec<crate::db::kafka::dto::KafkaAlertRule>>>,
    /// 序列化 kafka_alert_history.json 的讀-改-寫（多條告警同時觸發 / 清除時不丟事件）。
    #[cfg(feature = "kafka")]
    pub kafka_alert_history_lock: Arc<tokio::sync::Mutex<()>>,
    /// Docker log / exec 串流登記簿（斷線 / 移除連線時依連線 id 收掉）。
    #[cfg(feature = "docker")]
    pub docker_streams: Arc<crate::db::docker::stream::DockerStreams>,
    /// Kubernetes log / exec 串流登記簿。
    #[cfg(feature = "docker")]
    pub k8s_streams: Arc<crate::db::k8s::stream::K8sStreams>,
    /// 使用者開的 Kubernetes port-forward（斷線 / 移除連線時收掉）。
    #[cfg(feature = "docker")]
    pub k8s_forwards: Arc<crate::db::k8s::forward::K8sForwards>,
}

/// 若前端送來的 secret 為空（存檔但未重新輸入的連線），從 keychain 補回。
/// 剛輸入的新密碼非空 → 跳過，向後相容。
fn hydrate_secrets(config: &mut ConnectionConfig) {
    if config.password.is_empty() {
        config.password = store::kc_get(&config.id).unwrap_or_default();
    }
    if config.otp_secret.is_empty() {
        config.otp_secret = store::kc_get(&store::otp_account(&config.id)).unwrap_or_default();
    }
    if config.options.contains_key(crate::db::proxy::PROXY_OPTION)
        && config.options.get(crate::db::proxy::PROXY_PASSWORD_OPTION).map_or(true, |p| p.is_empty())
    {
        if let Some(pw) = store::kc_get(&store::proxy_account(&config.id)) {
            config.options.insert(crate::db::proxy::PROXY_PASSWORD_OPTION.to_string(), pw);
        }
    }
    // Kafka SR / Connect 密碼：存檔時已抽到 keychain，連線前補回。
    for (url_key, pass_key, account) in [
        (
            crate::db::kafka::config::KAFKA_SR_URL_OPTION,
            crate::db::kafka::config::KAFKA_SR_PASSWORD_OPTION,
            store::kafka_sr_account(&config.id),
        ),
        (
            crate::db::kafka::config::KAFKA_CONNECT_URL_OPTION,
            crate::db::kafka::config::KAFKA_CONNECT_PASSWORD_OPTION,
            store::kafka_connect_account(&config.id),
        ),
    ] {
        if config.options.contains_key(url_key)
            && config.options.get(pass_key).map_or(true, |p| p.is_empty())
        {
            if let Some(pw) = store::kc_get(&account) {
                config.options.insert(pass_key.to_string(), pw);
            }
        }
    }
    if config.ssh_enabled {
        if config.ssh_password.is_empty() {
            config.ssh_password = store::kc_get(&store::ssh_account(&config.id)).unwrap_or_default();
        }
        if config.ssh_passphrase.is_empty() {
            config.ssh_passphrase =
                store::kc_get(&store::ssh_passphrase_account(&config.id)).unwrap_or_default();
        }
    }
}

/// Mongo DSL 是否寫入（與前端 mongoDsl.ts 同一份規則）。
fn mongo_dsl_writes(raw: &str) -> bool {
    fn walk(v: &serde_json::Value) -> bool {
        match v {
            serde_json::Value::Array(a) => a.iter().any(walk),
            serde_json::Value::Object(m) => m.iter().any(|(k, v)| {
                k == "$out" || k == "$merge" || walk(v)
            }),
            _ => false,
        }
    }
    let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) else { return false; };
    let Some(m) = v.as_object() else { return false; };
    if ["insert", "update", "delete"].iter().any(|k| m.contains_key(*k)) { return true; }
    m.get("pipeline").is_some_and(walk)
}

/// 唯讀連線的 query 通道守門：SQL 由前端擋，Mongo DSL 在後端再擋一層。
fn ensure_query_writable(state: &AppState, id: &str, sql: &str) -> AppResult<()> {
    if !state.readonly_conns.lock().contains(id) { return Ok(()); }
    if state.manager.kind(id).ok() == Some(DbKind::Mongo) && mongo_dsl_writes(sql) {
        return Err(AppError::Query(t!("此連線為唯讀，已擋下 MongoDB 寫入指令").to_string()));
    }
    Ok(())
}

/// 前端切換「唯讀模式」時同步到後端，讓指令通道也能擋寫入。
#[tauri::command]
pub fn set_conn_readonly(state: State<'_, AppState>, id: String, ro: bool) {
    let mut set = state.readonly_conns.lock();
    if ro { set.insert(id); } else { set.remove(&id); }
}

/// 寫入類命令的統一守門。回傳 Err 時 caller 直接 `?` 即可。
pub(crate) fn ensure_conn_writable(state: &AppState, id: &str) -> AppResult<()> {
    if state.readonly_conns.lock().contains(id) {
        return Err(AppError::Query(t!("此連線為唯讀，已擋下寫入操作。可在連線右鍵關閉「唯讀模式」。").to_string()));
    }
    Ok(())
}

/// 前端骨架屏完成首次繪製後呼叫：顯示主視窗。
/// 配合 tauri.conf.json 的 visible:false，消除 WebView2 初始化期間的白屏。
#[tauri::command]
pub fn show_main_window(window: tauri::WebviewWindow) {
    let _ = window.show();
    let _ = window.set_focus();
}

/// 設定介面語言：更新進程內語言（供後端錯誤訊息本地化），並寫回 `app_settings.json`
/// （GUI 與 dbk CLI 共用）。未知語言碼一律退回預設（zh-TW）。
#[tauri::command]
pub async fn set_lang(app: AppHandle, lang: String) -> AppResult<()> {
    let l = crate::i18n::Lang::from_code(&lang).unwrap_or_default();
    crate::i18n::set_lang(l);
    let mut s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    s.lang = Some(l.as_code().to_string());
    store::write_json(&app, store::APP_SETTINGS_FILE, &s).await
}

/// 查詢防護設定（互動查詢 row cap / 逾時），全域生效。
/// 前端於啟動與設定變更時呼叫；持久化在前端 localStorage（非機密、UI 偏好層級）。
#[tauri::command]
pub fn set_query_guard(max_rows: usize, timeout_ms: u64) {
    crate::db::limits::set_row_cap(max_rows);
    crate::db::limits::set_timeout_ms(timeout_ms);
}

/// 解析使用者貼上的連線字串（URL / DSN / JDBC / ADO.NET / libpq / TNS / Kafka properties），
/// 回填連線對話框欄位。同步純函式：不建連線、不碰 State。直接回傳 `conn_url::Parsed`
/// （已 Serialize，kind 沿 DbKind lowercase serde），欄位皆可選（None = 字串未提供，前端保留現值）。
///
/// `kind` 為對話框當下選的類型，當作解析提示：有些格式本身不帶類型資訊
/// （Oracle EZConnect `host:1521/svc`、裸 `host:port`、sqlite 檔案路徑），沒有提示就只能報錯。
#[tauri::command]
pub fn parse_connection_url(
    url: String,
    kind: Option<crate::db::DbKind>,
) -> AppResult<crate::db::conn_url::Parsed> {
    let url = url.trim();
    // hint 會讓 kind 一定是 Some，等於關掉下面那道「判不出類型」的防呆。所以有 hint 時
    // 先擋一道結構檢查，否則在 MySQL 對話框貼一段隨手複製的文字也會「成功」並塞進 host。
    if kind.is_some() && !crate::db::conn_url::looks_structured(url) {
        return Err(AppError::Connect(t!("無法解析連線字串").into()));
    }
    let p = crate::db::conn_url::parse_url(url, kind)?;
    // GUI 匯入至少要判得出 kind（否則對話框無法切到正確類型）；判不出即明確報錯，
    // 而非把整段當 host 靜默填入（貼到非連線字串時的假成功）。
    if p.kind.is_none() {
        return Err(AppError::Connect(t!("無法解析連線字串").into()));
    }
    Ok(p)
}

/// 把使用者本次手動輸入的 OTP 驗證碼放進 `options["otp_code"]`，供外部 gateway 驅動取用。
///
/// 刻意走「連線請求當下的這份 config」而非 keychain / PersistedConnection：
/// 此 config 只活在這次 connect / test，永遠不會被 `save_connection` 寫進 connections.json
///（存檔走對話框另一份 config），所以一次性碼不會落地。
fn inject_otp_code(config: &mut ConnectionConfig, otp_code: Option<String>) {
    if let Some(code) = otp_code {
        let code = code.trim();
        if !code.is_empty() {
            config.options.insert("otp_code".into(), code.to_string());
        }
    }
}

/// 資料庫連線經由 Kubernetes port-forward 時，把父連線（Kubernetes）的完整設定（含 keychain 裡的 token）
/// 放進記憶體內的 options，manager 開轉發時直接用，不必再讀設定檔。
#[cfg(feature = "docker")]
async fn inject_k8s_parent(app: &AppHandle, config: &mut ConnectionConfig) -> AppResult<()> {
    use crate::db::k8s::forward::{wants_forward, OPT_CONN, OPT_PARENT};
    if !wants_forward(config) {
        return Ok(());
    }
    let pid = config.options.get(OPT_CONN).cloned().unwrap_or_default();
    let parent = store::load_connection(app, pid.trim()).await.map_err(|e| match e {
        AppError::NotFound(_) => AppError::Connect(t!("找不到這個連線指定的 Kubernetes 連線（可能已被刪除）").into()),
        other => other,
    })?;
    let json = serde_json::to_string(&parent).map_err(|e| AppError::Connect(e.to_string()))?;
    config.options.insert(OPT_PARENT.to_string(), json);
    Ok(())
}

#[tauri::command]
pub async fn test_connection(
    app: AppHandle,
    state: State<'_, AppState>,
    config: ConnectionConfig,
    otp_code: Option<String>,
) -> AppResult<()> {
    let mut config = config;
    hydrate_secrets(&mut config);
    inject_otp_code(&mut config, otp_code);
    #[cfg(feature = "docker")]
    inject_k8s_parent(&app, &mut config).await?;
    let _ = &app;
    state.manager.test(&config).await
}

#[tauri::command]
pub async fn connect(
    app: AppHandle,
    state: State<'_, AppState>,
    config: ConnectionConfig,
    otp_code: Option<String>,
) -> AppResult<()> {
    let mut config = config;
    hydrate_secrets(&mut config);
    inject_otp_code(&mut config, otp_code);
    #[cfg(feature = "docker")]
    inject_k8s_parent(&app, &mut config).await?;
    let id = config.id.clone();
    #[cfg(feature = "kafka")]
    let is_kafka = matches!(config.kind, crate::db::DbKind::Kafka);
    state.manager.connect(config).await?;
    // Kafka：若持久化設定 enabled，連線成功後自動恢復背景取樣。
    #[cfg(feature = "kafka")]
    if is_kafka {
        let cfgs = read_monitor_configs(&app).await;
        if let Some(cfg) = cfgs.get(&id) {
            if cfg.enabled {
                spawn_kafka_sampler(app.clone(), id.clone(), cfg.clone());
            }
        }
    }
    let _ = (&app, &id);
    Ok(())
}

// ---- 連線設定持久化 ----

#[tauri::command]
pub async fn list_saved_connections(app: AppHandle) -> AppResult<Vec<PersistedConnection>> {
    store::load_all(&app).await
}

#[tauri::command]
pub async fn list_connection_groups(app: AppHandle) -> AppResult<Vec<store::ConnGroup>> {
    store::load_groups(&app).await
}

/// 側欄一筆連線的擺放位置（前端算好的完整排版結果的一項）。
#[derive(serde::Deserialize)]
pub struct ConnPlacement {
    pub id: String,
    /// 所屬群組 id；`None` = 未分組。
    #[serde(default)]
    pub group_id: Option<String>,
}

/// 套用側欄排版（拖曳排序 / 移動群組 / 新增・重新命名・刪除群組）。
///
/// 前端一律送出「完整」的群組清單與連線順序，後端整份取代並原子寫入——增量指令
/// （move_connection / delete_group…）在拖曳這種高頻連續操作下容易讓兩邊狀態岔開。
#[tauri::command]
pub async fn save_connection_layout(
    app: AppHandle,
    groups: Vec<store::ConnGroup>,
    order: Vec<ConnPlacement>,
) -> AppResult<()> {
    let order: Vec<(String, Option<String>)> =
        order.into_iter().map(|p| (p.id, p.group_id)).collect();
    store::save_layout(&app, groups, &order).await
}

#[tauri::command]
pub async fn save_connection(app: AppHandle, config: ConnectionConfig) -> AppResult<()> {
    // secret 進 keychain（空字串 = 不變動）、其餘 upsert；與 `dbk conn add` 共用同一份實作。
    store::save_connection_in(&store::app_config_dir(&app)?, &config).await
}

#[tauri::command]
pub async fn remove_saved_connection(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    if let Some(h) = state.pubsub.lock().remove(&id) {
        h.abort();
    }
    #[cfg(feature = "kafka")]
    {
        if let Some(c) = state.kafka_tails.lock().remove(&id) {
            c.store(true, std::sync::atomic::Ordering::Relaxed);
        }
        cancel_kafka_jobs(&state, &id);
    }
    #[cfg(feature = "docker")]
    {
        state.docker_streams.close_conn(&id).await;
        state.k8s_streams.close_conn(&id).await;
        state.k8s_forwards.close_conn(&id).await;
    }
    stop_redis_monitor(&app, &state, &id);
    state.manager.disconnect(&id).await;
    store::remove_connection_in(&store::app_config_dir(&app)?, &id).await
}

#[tauri::command]
pub async fn disconnect(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    stop_redis_monitor(&app, &state, &id);
    if let Some(h) = state.pubsub.lock().remove(&id) {
        h.abort();
    }
    #[cfg(feature = "kafka")]
    {
        if let Some(c) = state.kafka_tails.lock().remove(&id) {
            c.store(true, std::sync::atomic::Ordering::Relaxed);
        }
        cancel_kafka_jobs(&state, &id);
    }
    #[cfg(feature = "docker")]
    {
        state.docker_streams.close_conn(&id).await;
        state.k8s_streams.close_conn(&id).await;
        state.k8s_forwards.close_conn(&id).await;
    }
    state.manager.disconnect(&id).await;
    Ok(())
}

/// 取消並移除某連線所有登記中的 Kafka 長跑工作（key 前綴 "{id}:"）+ 取樣器 + 指標。
#[cfg(feature = "kafka")]
fn cancel_kafka_jobs(state: &AppState, id: &str) {
    let prefix = format!("{id}:");
    let mut jobs = state.kafka_jobs.lock();
    let keys: Vec<String> = jobs
        .keys()
        .filter(|k| k.starts_with(&prefix))
        .cloned()
        .collect();
    for k in keys {
        if let Some(c) = jobs.remove(&k) {
            c.store(true, std::sync::atomic::Ordering::Relaxed);
        }
    }
    drop(jobs);
    if let Some(c) = state.kafka_samplers.lock().remove(id) {
        c.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    state.kafka_metrics.lock().remove(id);
}

/// 清除指定連線驅動的查詢快取（外部 gateway 等），供前端「重新整理」強制重抓。
///
/// 注意：這裡**只清驅動的行程內快取**，不動落地的結構快取（schema_cache）。兩者刻意分開——
/// 本指令綁在 F5 與各層級右鍵「重新整理」上，若順手把磁碟快取一起砍了，對單一表按一次
/// 「重新整理」就會丟掉整庫（大型 Oracle 可能好幾分鐘）的結構載入結果。
#[tauri::command]
pub async fn clear_cache(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.manager.clear_cache(&id).await
}

/// 此 external 連線在本次 app 執行中是否已有可複用的登入 session。
///
/// 前端在跳 OTP 窗前先問這個：session 還在（例如中斷連線後再連）就直接放行，不必重輸驗證碼；
/// 只有重開 app 或 session 被 gateway 判過期時才會再問。不需要 secrets，故不做 hydrate。
#[tauri::command]
pub async fn external_session_alive(config: ConnectionConfig) -> AppResult<bool> {
    Ok(crate::db::external::external_session_alive(&config))
}

// ---- 結構快取（SQL 自動完成的智慧提示來源）----

/// 正式環境連線預設不把結構寫上磁碟，除非該連線明確開啟（`options.schema_cache = "on"`）。
/// 沿用既有的 `options.prod` 旗標，不另立一套「敏感連線」概念。
/// 查不到已存連線時從嚴（不寫）——快取只是加速，失敗頂多慢一點；寫錯地方是把正式環境的
/// 表名欄名留在磁碟上。
async fn schema_cache_allowed(app: &AppHandle, id: &str) -> bool {
    let conns = store::load_all(app).await.unwrap_or_default();
    match conns.iter().find(|c| c.id == id) {
        Some(c) => {
            let prod = c.options.get("prod").map(|v| v == "1").unwrap_or(false);
            let opted_in = c.options.get("schema_cache").map(|v| v == "on").unwrap_or(false);
            !prod || opted_in
        }
        None => false,
    }
}

/// 讀取已落地的結構快取。**純讀檔、不連線**——所以未連線時也能立刻給出自動完成。
#[tauri::command]
pub async fn get_schema_cache(
    app: AppHandle,
    id: String,
    database: String,
) -> AppResult<Option<crate::schema_cache::CachedDatabase>> {
    let dir = store::app_config_dir(&app)?;
    Ok(crate::schema_cache::get(&dir, &id, &database).await)
}

/// 重抓整庫結構並（在政策允許時）落地。
///
/// 即使因正式環境政策不寫磁碟，本次仍照常回傳新鮮快照——「不留下痕跡」不等於「不給提示」。
#[tauri::command]
pub async fn refresh_schema_cache(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<crate::schema_cache::CachedDatabase> {
    // 兩邊都要：schema_columns 是欄名來源，list_tables 才有完整的物件清單與順序
    // （沒有任何欄位紀錄的物件不會出現在前者，卻仍該能被 FROM 補全）。
    let tables = state.manager.list_tables(&id, &database).await?;
    let cols = state.manager.schema_columns(&id, &database).await?;
    let mut by_name: HashMap<String, Vec<String>> =
        cols.into_iter().map(|tc| (tc.table, tc.columns)).collect();
    let merged: Vec<TableColumns> = tables
        .into_iter()
        .map(|t| {
            let columns = by_name.remove(&t.name).unwrap_or_default();
            TableColumns { table: t.name, columns }
        })
        .collect();
    let entry = crate::schema_cache::CachedDatabase {
        database: database.clone(),
        updated_at_ms: chrono::Utc::now().timestamp_millis(),
        tables: merged,
    };
    if schema_cache_allowed(&app, &id).await {
        let dir = store::app_config_dir(&app)?;
        crate::schema_cache::put(&dir, &id, entry.clone()).await?;
    }
    Ok(entry)
}

/// 清除結構快取：帶 id 清單一連線，不帶則整個目錄清掉。
#[tauri::command]
pub async fn clear_schema_cache(app: AppHandle, id: Option<String>) -> AppResult<()> {
    let dir = store::app_config_dir(&app)?;
    crate::schema_cache::clear(&dir, id.as_deref()).await
}

/// 結構快取摘要（設定頁：存放路徑 + 各連線的資料庫數 / 表數 / 佔用空間 / 最後更新）。
#[tauri::command]
pub async fn schema_cache_stats(
    app: AppHandle,
) -> AppResult<crate::schema_cache::SchemaCacheSummary> {
    let dir = store::app_config_dir(&app)?;
    Ok(crate::schema_cache::summary(&dir).await)
}

// ---- 啟動鎖定（app-lock 閘門）----
//
// GUI 啟動時擋一道，兩種解法互相獨立、可單開也可併用：
//   1. 啟動密碼：Argon2id PHC 雜湊存 app_settings.json（非機密、可落地）。驗證在後端做，
//      明文密碼不落地、不入 keychain。
//   2. 生物辨識：Windows Hello / macOS Touch ID（見 crate::biometric），只在設定檔存一個布林旗標。
//
// 刻意不加密連線機密——機密仍走 OS keychain，dbk CLI 不受影響（見 store::AppSettings）。

/// 啟動鎖定的整體狀態。前端啟動閘門與設定頁共用同一次查詢。
#[derive(Debug, serde::Serialize)]
pub struct AppLockStatus {
    /// 已設定啟動密碼。
    pub password: bool,
    /// 已啟用生物辨識解鎖。
    pub biometric: bool,
    /// 閒置自動重新鎖定的分鐘數；0 = 關閉。
    pub auto_lock_minutes: u32,
}

/// 解鎖提示要顯示給使用者看的理由字串（Windows Hello 對話框與 Touch ID 都會秀出來）。
/// 依當前語言即時產生。
fn unlock_reason() -> String {
    t!("驗證以解鎖 DB Kit").to_string()
}

/// 取主視窗的 HWND（Windows 專用；其他平台回 0，`biometric::verify` 會忽略）。
///
/// 轉成 `isize` 而非直接傳 `HWND`：Tauri 與本 crate 各自相依 `windows` crate，
/// 型別雖然目前同版，但用整數傳遞就永遠不會因為哪天版本分岔而編不過。
#[allow(unused_variables)]
fn window_handle(window: &tauri::WebviewWindow) -> isize {
    #[cfg(windows)]
    {
        window.hwnd().map(|h| h.0 as isize).unwrap_or(0)
    }
    #[cfg(not(windows))]
    {
        0
    }
}

/// 跑一次生物辨識驗證。底層是阻塞呼叫（等使用者刷指紋），必須丟到 blocking 執行緒，
/// 否則會把 tokio 的 worker 卡住，連帶讓其他 command 一起沒回應。
async fn run_biometric_verify(window: &tauri::WebviewWindow) -> AppResult<bool> {
    let hwnd = window_handle(window);
    let reason = unlock_reason();
    tokio::task::spawn_blocking(move || crate::biometric::verify(hwnd, &reason))
        .await
        .map_err(|e| AppError::Storage(tf!("驗證執行緒異常結束：{e}", e = e)))?
}

/// 以隨機 salt 產生 Argon2id PHC 雜湊字串。
fn hash_startup_password(password: &str) -> AppResult<String> {
    let salt_bytes: [u8; 16] = rand::random();
    let salt = SaltString::encode_b64(&salt_bytes)
        .map_err(|e| AppError::Storage(tf!("salt 產生失敗：{e}", e = e)))?;
    let phc = Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| AppError::Storage(tf!("密碼雜湊失敗：{e}", e = e)))?;
    Ok(phc.to_string())
}

/// 常數時間比對（由 argon2 `verify_password` 保證）。雜湊字串無法解析時回 false。
fn verify_startup_hash(password: &str, phc: &str) -> bool {
    match PasswordHash::new(phc) {
        Ok(parsed) => Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok(),
        Err(_) => false,
    }
}

/// 啟動鎖定狀態：前端據此決定啟動時要不要顯示鎖定畫面、要顯示哪幾種解法。
#[tauri::command]
pub async fn app_lock_status(app: AppHandle) -> AppResult<AppLockStatus> {
    let s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    Ok(AppLockStatus {
        password: s.startup_password_hash.is_some(),
        biometric: s.biometric_unlock,
        auto_lock_minutes: s.auto_lock_minutes,
    })
}

/// 驗證啟動密碼。
///
/// **未設定密碼時回 `false`**：沒設密碼，密碼這條路本來就不該通得過。舊版在此回 `true`
/// （當時「沒密碼」等於「沒鎖」，前端也只在有密碼時才會呼叫），但生物辨識加進來之後，
/// 「只開生物辨識、沒設密碼」是合法狀態，再回 `true` 就等於開了一條任意字串都能過的旁路。
#[tauri::command]
pub async fn verify_startup_password(app: AppHandle, password: String) -> AppResult<bool> {
    let s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    Ok(match s.startup_password_hash {
        Some(h) => verify_startup_hash(&password, &h),
        None => false,
    })
}

/// 探測生物辨識可用性。**不會跳出任何提示**，設定頁開啟時即可呼叫。
#[tauri::command]
pub async fn biometric_status() -> AppResult<crate::biometric::BiometricStatus> {
    Ok(tokio::task::spawn_blocking(crate::biometric::status)
        .await
        .unwrap_or_else(|_| crate::biometric::status()))
}

/// 跳出 OS 生物辨識提示以解鎖。使用者取消 / 比對失敗回 `Ok(false)`。
#[tauri::command]
pub async fn biometric_verify(window: tauri::WebviewWindow) -> AppResult<bool> {
    run_biometric_verify(&window).await
}

/// 開啟 / 關閉生物辨識解鎖。
///
/// 授權規則對齊「改密碼要先驗目前密碼」的既有精神——改動鎖，就得先證明你過得了這道鎖：
///
/// * **開啟**：必須當場驗證成功。順帶確認這台機器真的驗得過，避免存進一個開不了的鎖。
/// * **關閉**：驗證成功即可；**驗不過（感測器壞了、Hello 被移除）時，若另設有啟動密碼，
///   可改用密碼關閉**。少了這條退路，感測器一壞使用者就只能去刪 `app_settings.json`。
#[tauri::command]
pub async fn set_biometric_unlock(
    app: AppHandle,
    window: tauri::WebviewWindow,
    enabled: bool,
    password: Option<String>,
) -> AppResult<()> {
    let mut s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    if s.biometric_unlock == enabled {
        return Ok(());
    }

    if enabled {
        let status = crate::biometric::status();
        if !status.available {
            return Err(AppError::Storage(t!("此裝置無法使用生物辨識").into()));
        }
        if !run_biometric_verify(&window).await? {
            return Err(AppError::Storage(t!("驗證未通過，尚未啟用生物辨識解鎖").into()));
        }
    } else {
        // 先給生物辨識一次機會；驗不過再看密碼這條備援。
        let by_biometric = run_biometric_verify(&window).await.unwrap_or(false);
        if !by_biometric {
            let by_password = match (&s.startup_password_hash, password.as_deref()) {
                (Some(h), Some(p)) => verify_startup_hash(p, h),
                _ => false,
            };
            if !by_password {
                return Err(AppError::Storage(
                    t!("驗證未通過；若已設定啟動密碼，可改以密碼關閉").into(),
                ));
            }
        }
    }

    s.biometric_unlock = enabled;
    store::write_json(&app, store::APP_SETTINGS_FILE, &s).await
}

/// 設定閒置自動重新鎖定的分鐘數（0 = 關閉）。
#[tauri::command]
pub async fn set_auto_lock_minutes(app: AppHandle, minutes: u32) -> AppResult<()> {
    let mut s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    s.auto_lock_minutes = minutes;
    store::write_json(&app, store::APP_SETTINGS_FILE, &s).await
}

/// 設定 / 變更啟動密碼。已有密碼時必須先以 `current` 驗證通過才可變更。
#[tauri::command]
pub async fn set_startup_password(
    app: AppHandle,
    current: Option<String>,
    next: String,
) -> AppResult<()> {
    if next.is_empty() {
        return Err(AppError::Storage(t!("密碼不可為空").into()));
    }
    let mut s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    if let Some(existing) = &s.startup_password_hash {
        let ok = current
            .as_deref()
            .map(|c| verify_startup_hash(c, existing))
            .unwrap_or(false);
        if !ok {
            return Err(AppError::Storage(t!("目前密碼不正確").into()));
        }
    }
    s.startup_password_hash = Some(hash_startup_password(&next)?);
    store::write_json(&app, store::APP_SETTINGS_FILE, &s).await
}

/// 移除啟動密碼。必須先以 `current` 驗證通過。
///
/// 生物辨識若仍啟用，鎖定不會因此解除——只是少了密碼這條解法。
#[tauri::command]
pub async fn clear_startup_password(app: AppHandle, current: String) -> AppResult<()> {
    let mut s: store::AppSettings = store::read_json(&app, store::APP_SETTINGS_FILE).await?;
    if let Some(existing) = &s.startup_password_hash {
        if !verify_startup_hash(&current, existing) {
            return Err(AppError::Storage(t!("目前密碼不正確").into()));
        }
    }
    s.startup_password_hash = None;
    store::write_json(&app, store::APP_SETTINGS_FILE, &s).await
}

/// 加密匯出連線（可選範圍與機密政策，見 `conn_export::ExportScope`）：資料庫連線 + 側欄的
/// SSH 主機與遠端桌面（連同群組 / 資料夾），從 keychain 取出勾選的機密，以 passphrase 派生金鑰
/// 用 AES-256-GCM 加密整包寫入 path。回傳各類筆數與「因 PROD 規則被抹掉帳密」的筆數。
///
/// `scope` 省略 = 全部 + 全部機密（改版前的行為）。PROD 連線的帳密永遠不會被帶出，
/// 這條規則在 `conn_export` 而不在此處——CLI 走同一份。
#[tauri::command]
pub async fn export_connections_encrypted(
    app: AppHandle,
    path: String,
    passphrase: String,
    scope: Option<crate::conn_export::ExportScope>,
) -> AppResult<crate::conn_export::ExportSummary> {
    if passphrase.is_empty() {
        return Err(AppError::Storage(t!("請提供 passphrase").into()));
    }
    let scope = scope.unwrap_or_default();
    let conns = store::load_all(&app).await?;
    let groups = store::load_groups(&app).await?;
    let dir = store::app_config_dir(&app)?;
    let (file, summary) = crate::conn_export::build_all(&dir, conns, groups, &scope).await?;
    if summary.total() == 0 {
        return Err(AppError::Storage(t!("沒有可匯出的連線").into()));
    }
    crate::conn_export::write_encrypted(&path, &passphrase, &file).await?;
    Ok(summary)
}

/// 從加密檔匯入連線與群組（含 SSH 主機 / 遠端桌面與其資料夾）：以 passphrase 解密後，機密寫回
/// keychain、項目與群組合併寫入（群組合併規則見 `store::merge_groups`）。
#[tauri::command]
pub async fn import_connections_encrypted(
    app: AppHandle,
    path: String,
    passphrase: String,
) -> AppResult<crate::conn_export::ImportSummary> {
    let blob = tokio::fs::read(&path)
        .await
        .map_err(|e| AppError::Storage(tf!("讀取失敗：{e}", e = e)))?;
    let plain = crate::conn_crypto::decrypt(&blob, &passphrase)?;
    let file = crate::conn_export::parse(&plain)
        .ok_or_else(|| AppError::Storage(t!("解密成功但內容格式不符（檔案可能來自不同版本）").into()))?;
    let count = file.connections.len();
    // 匯出端可能刻意沒帶帳號（PROD 硬規則）或沒帶某類機密：空值一律解讀成「這次沒帶」，
    // 不是「請清空」。機密靠下面逐項的 is_empty 判斷跳過，帳號則要拿本機既有值補回 ——
    // 否則匯入一份 PROD 匯出檔，會把本機早就填好的帳號抹掉。
    let existing = store::load_all(&app).await.unwrap_or_default();
    let mut conns = Vec::with_capacity(count);
    let mut prod_without_credentials = 0usize;
    for mut e in file.connections {
        let id = e.base.id.clone();
        if let Some(prev) = existing.iter().find(|c| c.id == id) {
            if e.base.username.is_empty() {
                e.base.username = prev.username.clone();
            }
            if e.base.ssh_username.is_empty() {
                e.base.ssh_username = prev.ssh_username.clone();
            }
        }
        if !e.password.is_empty() {
            store::kc_set(&id, &e.password)?;
        }
        if !e.ssh_password.is_empty() {
            store::kc_set(&store::ssh_account(&id), &e.ssh_password)?;
        }
        if !e.ssh_passphrase.is_empty() {
            store::kc_set(&store::ssh_passphrase_account(&id), &e.ssh_passphrase)?;
        }
        if !e.otp_secret.is_empty() {
            store::kc_set(&store::otp_account(&id), &e.otp_secret)?;
        }
        // 從 options 搬到 keychain 的三組 secret：空字串＝這次沒帶，不覆寫本機既有值。
        if !e.proxy_password.is_empty() {
            store::kc_set(&store::proxy_account(&id), &e.proxy_password)?;
        }
        if !e.kafka_sr_password.is_empty() {
            store::kc_set(&store::kafka_sr_account(&id), &e.kafka_sr_password)?;
        }
        if !e.kafka_connect_password.is_empty() {
            store::kc_set(&store::kafka_connect_account(&id), &e.kafka_connect_password)?;
        }
        // 匯入後仍沒帳號的 PROD 連線：前端要提醒「連線前先輸入帳號及密碼」。
        if crate::conn_export::is_prod(&e.base) && e.base.username.is_empty() {
            prod_without_credentials += 1;
        }
        conns.push(e.base);
    }
    let mut groups_added = 0;
    // 只帶 SSH 主機 / 遠端桌面的檔：連線檔不必重寫。
    if !conns.is_empty() || !file.groups.is_empty() {
        groups_added += store::import_connections(&app, file.groups, conns).await?;
    }
    let (ssh, rd) = (file.ssh_hosts.len(), file.rd_hosts.len());
    groups_added += crate::conn_export::import_hosts(
        &store::app_config_dir(&app)?,
        file.ssh_folders,
        file.ssh_hosts,
        file.rd_folders,
        file.rd_hosts,
    )
    .await?;
    Ok(crate::conn_export::ImportSummary { count, groups_added, prod_without_credentials, ssh, rd })
}

/// 此連線在 keychain 是否已存有資料庫密碼（前端連線前的帳密檢查用；不回傳密碼本身）。
///
/// 為何要有這支：磁碟設定與 `list_saved_connections` 都不含密碼，前端無從判斷
/// 「這筆連線到底有沒有密碼」—— PROD 匯出檔一律不帶帳密，匯入後直接連只會得到一句
/// 難懂的 access denied；前端先問這裡，缺的話就提示使用者補填。
#[tauri::command]
pub fn has_stored_password(id: String) -> bool {
    store::kc_get(&id).map(|p| !p.is_empty()).unwrap_or(false)
}

/// 清除已儲存的密碼（資料庫 + SSH 密碼 / passphrase）。
/// 表單的「留空＝不變更」語意讓使用者無法把伺服器已移除的密碼清掉；
/// 有這個明確動作才能真的清空 keychain，下一次連線才會要求重新輸入。
#[tauri::command]
pub fn clear_connection_password(id: String) -> AppResult<()> {
    store::kc_delete(&id);
    store::kc_delete(&store::ssh_account(&id));
    store::kc_delete(&store::ssh_passphrase_account(&id));
    store::kc_delete(&store::kafka_sr_account(&id));
    store::kc_delete(&store::kafka_connect_account(&id));
    Ok(())
}

#[tauri::command]
pub async fn list_databases(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Vec<String>> {
    state.manager.list_databases(&id).await
}

#[tauri::command]
pub async fn list_tables(
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<Vec<TableInfo>> {
    state.manager.list_tables(&id, &database).await
}

#[tauri::command]
pub async fn table_columns(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
) -> AppResult<Vec<ColumnInfo>> {
    state.manager.table_columns(&id, &database, &table).await
}

/// 一次載回整個資料庫所有表的欄名（供 SQL 自動完成批次補全；qland 走單一分頁 information_schema 查詢）。
#[tauri::command]
pub async fn schema_columns(
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<Vec<TableColumns>> {
    state.manager.schema_columns(&id, &database).await
}

#[tauri::command]
pub async fn table_data(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    query: DataQuery,
) -> AppResult<PagedData> {
    state.manager.table_data(&id, &database, &table, &query).await
}

#[tauri::command]
pub async fn run_query(
    state: State<'_, AppState>,
    id: String,
    sql: String,
    max_rows: Option<usize>,
) -> AppResult<QueryResult> {
    ensure_query_writable(&state, &id, &sql)?;
    // max_rows：單次覆寫（「載入更多」以 2× cap 重跑）；未提供則走全域 row cap。
    match max_rows {
        Some(cap) => state.manager.query_capped(&id, &sql, cap).await,
        None => state.manager.query(&id, &sql).await,
    }
}

/// 多結果集版 run_query：批次 / 預存程序的每個結果集各一筆（至少 1 筆）。
/// 未覆寫 query_multi_capped 的驅動回單元素陣列，與 run_query 行為等價。
/// max_rows 語意同 run_query（每集各自截斷）。
#[tauri::command]
pub async fn run_query_multi(
    state: State<'_, AppState>,
    id: String,
    sql: String,
    max_rows: Option<usize>,
) -> AppResult<Vec<QueryResult>> {
    ensure_query_writable(&state, &id, &sql)?;
    match max_rows {
        Some(cap) => state.manager.query_multi_capped(&id, &sql, cap).await,
        None => state.manager.query_multi(&id, &sql).await,
    }
}

/// 取消該連線上執行中的互動查詢——伺服器端真取消（MySQL `KILL QUERY` / PG `pg_cancel_backend`），
/// 被取消的查詢會讓對應的 run_query / run_query_multi 立刻以錯誤回來。
/// 回傳送出取消訊號的查詢數（0 = 已經跑完了）；不具旁路取消通道的驅動回 Unsupported，
/// 前端據此退回「只停止本端等待」。
#[tauri::command]
pub async fn cancel_query(state: State<'_, AppState>, id: String) -> AppResult<usize> {
    state.manager.cancel_query(&id).await
}

/// 將文字內容寫入使用者（透過原生另存對話框）選定的路徑。供匯出查詢結果用。
#[tauri::command]
pub async fn save_text_file(path: String, content: String) -> AppResult<()> {
    std::fs::write(&path, content).map_err(|e| AppError::Query(tf!("寫入失敗：{e}", e = e)))
}

/// 寫入二進位檔（內容以 base64 傳入）：前端產生的圖片（ER 圖 PNG）用。路徑來自原生存檔對話框。
#[tauri::command]
pub async fn save_base64_file(path: String, data: String) -> AppResult<()> {
    use base64::Engine as _;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.trim())
        .map_err(|e| AppError::Query(tf!("寫入失敗：{e}", e = e)))?;
    std::fs::write(&path, bytes).map_err(|e| AppError::Query(tf!("寫入失敗：{e}", e = e)))
}

/// 讀取使用者（透過原生開啟對話框）選定之文字檔內容。供查詢編輯器開啟 .sql 檔用。
/// 上限 8 MiB，避免誤選巨大檔案塞爆編輯器 / 記憶體。
#[tauri::command]
pub async fn read_text_file(path: String) -> AppResult<String> {
    let meta = std::fs::metadata(&path).map_err(|e| AppError::Query(tf!("讀取失敗：{e}", e = e)))?;
    if meta.len() > 8 * 1024 * 1024 {
        return Err(AppError::Query(t!("檔案過大（上限 8 MiB）").into()));
    }
    std::fs::read_to_string(&path).map_err(|e| AppError::Query(tf!("讀取失敗：{e}", e = e)))
}

#[tauri::command]
pub async fn update_cell(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    edit: CellEdit,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.update_cell(&id, &database, &table, &edit).await
}

/// 批次套用多格編輯。關聯式驅動走單一交易，失敗全數回滾（見 BatchUpdateResult.atomic）。
#[tauri::command]
pub async fn update_cells(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    edits: Vec<CellEdit>,
) -> AppResult<BatchUpdateResult> {
    ensure_conn_writable(&state, &id)?;
    state.manager.update_cells(&id, &database, &table, &edits).await
}

#[tauri::command]
pub async fn insert_row(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    row: RowInsert,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.insert_row(&id, &database, &table, &row).await
}

#[tauri::command]
pub async fn delete_row(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    del: RowDelete,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.delete_row(&id, &database, &table, &del).await
}

#[tauri::command]
pub async fn pool_status(state: State<'_, AppState>, id: String) -> AppResult<PoolStatus> {
    state.manager.pool_status(&id)
}

/// 對既有的活躍連線送出一次輕量往返（SELECT 1 / PING / ping），回傳延遲毫秒。
/// 用途：像 DBeaver / TablePlus 的「Ping」，確認連線（含 SSH 通道）仍然有效並量測 RTT。
#[tauri::command]
pub async fn ping_connection(state: State<'_, AppState>, id: String) -> AppResult<u64> {
    let start = std::time::Instant::now();
    state.manager.ping(&id).await?;
    Ok(start.elapsed().as_millis() as u64)
}

#[tauri::command]
pub async fn key_detail(
    state: State<'_, AppState>,
    id: String,
    database: String,
    key: String,
) -> AppResult<Option<KeyDetail>> {
    state.manager.key_detail(&id, &database, &key).await
}

// ---- 壓力測試（對標 SQLQueryStress / pgbench）----

/// 跑一次壓力測試，回傳完整報表。進行中的即時進度以 `stress-progress` 事件推給前端。
///
/// 收 `ConnectionConfig` 而非連線 id（同 `backup_run` / `test_connection` 的路徑）：
/// 壓測要另開一個 `max_connections = threads` 的專屬池，不能借用互動池的設定與大小。
/// 密碼照例由 keychain 補回——前端存過的連線不會把明文帶在手上。
#[tauri::command]
pub async fn stress_run(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    config: ConnectionConfig,
    plan: crate::stress::StressPlan,
) -> AppResult<crate::stress::StressReport> {
    let mut config = config;
    hydrate_secrets(&mut config);
    let manager = state.manager.clone();
    // 進度事件是全域廣播，run_id 由前端產生並隨事件帶回，讓多個壓測視窗各認各的。
    let emit = move |p: crate::stress::StressProgress| {
        let _ = app.emit("stress-progress", p);
    };
    crate::stress::run_stress(manager, &run_id, config, plan, &emit).await
}

/// 要求中止壓測：只設取消旗標，worker 於下一次迭代邊界收手，
/// `stress_run` 仍會回傳一份（部分的）報表並標記 cancelled。
#[tauri::command]
pub async fn stress_cancel(run_id: String) -> AppResult<()> {
    crate::stress::cancel(&run_id);
    Ok(())
}

#[tauri::command]
pub async fn backup_detect_cli(kind: crate::db::DbKind) -> AppResult<bool> {
    Ok(backup::detect_cli(kind).await)
}

#[tauri::command]
pub async fn backup_run(
    config: ConnectionConfig,
    database: String,
    out_path: String,
) -> AppResult<BackupResult> {
    let mut config = config;
    hydrate_secrets(&mut config);
    backup::backup(&config, &database, &out_path).await
}

#[tauri::command]
pub async fn backup_restore(
    state: State<'_, AppState>,
    config: ConnectionConfig,
    database: String,
    in_path: String,
) -> AppResult<()> {
    // 還原會覆寫資料，唯讀連線一律擋下（不能只靠前端隱藏入口）。
    ensure_conn_writable(&state, &config.id)?;
    let mut config = config;
    hydrate_secrets(&mut config);
    backup::restore(&config, &database, &in_path).await
}

// ---- 查詢效能分析 / 結構編輯 / ER 圖 ----

#[tauri::command]
pub async fn explain_query(
    state: State<'_, AppState>,
    id: String,
    sql: String,
) -> AppResult<QueryResult> {
    ensure_query_writable(&state, &id, &sql)?;
    state.manager.explain(&id, &sql).await
}

/// 欄位資料剖析（總數 / 非空 / 相異）。致敬 Navicat / DataGrip 的欄位統計。
#[tauri::command]
pub async fn column_stats(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    column: String,
) -> AppResult<crate::db::ColumnStats> {
    state.manager.column_stats(&id, &database, &table, &column).await
}

/// 資料表統計（引擎 / 列數估計 / 大小 / 排序規則 / 註解）。
#[tauri::command]
pub async fn table_info(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
) -> AppResult<Vec<(String, String)>> {
    state.manager.table_info(&id, &database, &table).await
}

/// 列出本表外鍵（含約束名）。
#[tauri::command]
pub async fn list_foreign_keys(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
) -> AppResult<Vec<ForeignKeyInfo>> {
    state.manager.list_foreign_keys(&id, &database, &table).await
}

/// 集合改名（MongoDB renameCollection）。
#[tauri::command]
pub async fn mongo_rename_collection(
    state: State<'_, AppState>,
    id: String,
    database: String,
    from: String,
    to: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.mongo_driver(&id)?.rename_collection(&database, &from, &to).await
}

/// 建立集合（MongoDB）。
#[tauri::command]
pub async fn create_collection(
    state: State<'_, AppState>,
    id: String,
    database: String,
    name: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.create_collection(&id, &database, &name).await
}

/// 新增資料庫 / schema（MySQL CREATE DATABASE、PostgreSQL CREATE SCHEMA、MongoDB 具現化）。
#[tauri::command]
pub async fn create_database(state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.create_database(&id, &name).await
}

/// 刪除集合（MongoDB）。
#[tauri::command]
pub async fn drop_collection(
    state: State<'_, AppState>,
    id: String,
    database: String,
    name: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.drop_collection(&id, &database, &name).await
}

/// 刪除資料庫 / schema（MySQL DROP DATABASE、PostgreSQL DROP SCHEMA CASCADE、MongoDB Database::drop）。
#[tauri::command]
pub async fn drop_database(state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.drop_database(&id, &name).await
}

/// 列出預存程序 / 函式 / 觸發器。
#[tauri::command]
pub async fn list_routines(state: State<'_, AppState>, id: String, database: String) -> AppResult<Vec<RoutineInfo>> {
    state.manager.list_routines(&id, &database).await
}

/// 取得預存程序 / 函式 / 觸發器的建立 DDL。
#[tauri::command]
pub async fn routine_definition(
    state: State<'_, AppState>,
    id: String,
    database: String,
    name: String,
    routine_type: String,
) -> AppResult<String> {
    state.manager.routine_definition(&id, &database, &name, &routine_type).await
}

/// 全資料庫物件搜尋（SQL Search）：跨資料庫 / schema 比對名稱 / 定義內文 / 註解。
#[tauri::command]
pub async fn search_objects(
    state: State<'_, AppState>,
    id: String,
    options: SearchOptions,
) -> AppResult<Vec<SearchHit>> {
    state.manager.search_objects(&id, &options).await
}

/// 執行 DDL（CREATE / DROP PROCEDURE / FUNCTION / TRIGGER 等，以簡單查詢協定整段送出）。
#[tauri::command]
pub async fn exec_ddl(state: State<'_, AppState>, id: String, sql: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.exec_ddl(&id, &sql).await
}

/// 驗證 DDL 語法而不持久化（PG/SQLite 交易回滾、MySQL 暫存名稱試建）。回傳 ValidationReport。
#[tauri::command]
pub async fn validate_ddl(
    state: State<'_, AppState>,
    id: String,
    database: String,
    sql: String,
) -> AppResult<ValidationReport> {
    state.manager.validate_ddl(&id, &database, &sql).await
}

#[tauri::command]
pub async fn alter_table(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    op: AlterOp,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.alter_table(&id, &database, &table, &op).await
}

#[tauri::command]
pub async fn er_model(
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<ErModel> {
    state.manager.er_model(&id, &database).await
}

#[tauri::command]
pub async fn table_ddl(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
) -> AppResult<String> {
    state.manager.table_ddl(&id, &database, &table).await
}

#[tauri::command]
pub async fn table_indexes(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
) -> AppResult<Vec<crate::db::IndexInfo>> {
    state.manager.table_indexes(&id, &database, &table).await
}

#[tauri::command]
pub async fn drop_index(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    index: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.drop_index(&id, &database, &table, &index).await
}

#[tauri::command]
pub async fn create_index(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    name: String,
    columns: Vec<String>,
    unique: bool,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.create_index(&id, &database, &table, &name, &columns, unique).await
}

#[tauri::command]
pub async fn server_info(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Vec<ServerInfoSection>> {
    state.manager.server_info(&id).await
}

#[tauri::command]
pub async fn redis_keys(
    state: State<'_, AppState>,
    id: String,
    database: String,
    pattern: String,
    limit: usize,
) -> AppResult<RedisKeys> {
    state.manager.scan_keys(&id, &database, &pattern, limit).await
}

/// 文件型：取回整份文件的 canonical extended JSON（供 JSON 編輯器）。
#[tauri::command]
pub async fn document_get(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    doc_id: String,
) -> AppResult<String> {
    state.manager.document_get(&id, &database, &table, &doc_id).await
}

/// 文件型：以整份 extended JSON 文件取代（保真巢狀 / ObjectId / Date）。
#[tauri::command]
pub async fn document_replace(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    doc_id: String,
    doc_json: String,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.document_replace(&id, &database, &table, &doc_id, &doc_json).await
}

// ---- 資料匯出 ----

#[tauri::command]
pub async fn export_table(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    query: DataQuery,
    options: crate::export::ExportOptions,
    out_path: String,
) -> AppResult<crate::export::ExportResult> {
    crate::export::export(&state.manager, &id, &database, &table, &query, &options, &out_path).await
}

/// 以「重新執行查詢」匯出完整結果（不受互動 row cap 限制、rows 不經 IPC 往返）。
/// 供查詢結果已被截斷但要匯出全部的場景；上限沿用匯出管線的 1,000,000 列保護。
#[tauri::command]
pub async fn export_query(
    state: State<'_, AppState>,
    id: String,
    sql: String,
    options: crate::export::ExportOptions,
    out_path: String,
) -> AppResult<crate::export::ExportResult> {
    ensure_query_writable(&state, &id, &sql)?;
    crate::export::export_query(&state.manager, &id, &sql, &options, &out_path).await
}

/// 匯出「已備妥的查詢結果」到檔案（CSV / TSV / Excel / JSON / SQL / Markdown）。
/// 資料已在前端（查詢結果格），故直接帶欄 + 列回後端走同一套 render 管線，xlsx 等二進位格式亦可用。
#[tauri::command]
pub async fn export_rows(
    columns: Vec<String>,
    rows: Vec<Vec<Option<String>>>,
    options: crate::export::ExportOptions,
    out_path: String,
) -> AppResult<crate::export::ExportResult> {
    crate::export::export_rows(columns, rows, &options, &out_path).await
}

/// 一次匯出多個結果集（多語句批次的「全部匯出」）：xlsx 單檔多工作表、
/// markdown / json / sql 單檔分節、csv / tsv 編號多檔。資料同 export_rows 已備妥於前端。
#[tauri::command]
pub async fn export_rows_multi(
    sets: Vec<crate::export::ResultSetPayload>,
    options: crate::export::ExportOptions,
    out_path: String,
) -> AppResult<crate::export::ExportResult> {
    crate::export::export_rows_multi(sets, &options, &out_path).await
}

/// CSV 匯入到資料表（致敬 Navicat / DBeaver 匯入精靈）。逐列以 insert_row 寫入，
/// 沿用各 driver 的型別轉型（PG 等嚴格型別欄位也能匯入），回報成功 / 失敗列數與前幾筆錯誤。
#[tauri::command]
pub async fn import_csv(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    path: String,
    options: crate::import::ImportOptions,
) -> AppResult<crate::import::ImportResult> {
    ensure_conn_writable(&state, &id)?; // 匯入是寫入，唯讀連線不能只靠前端擋
    // 後端讀檔（避免大檔經 JS bridge）；解析 + 寫入由 import::import_csv 處理。
    // 安全上限：避免誤選超大檔（整檔讀進記憶體 + 全列解析）導致 OOM；逐列匯入本就不適合超大檔。
    const MAX_IMPORT_BYTES: u64 = 100 * 1024 * 1024;
    if let Ok(meta) = tokio::fs::metadata(&path).await {
        if meta.len() > MAX_IMPORT_BYTES {
            return Err(AppError::Query(tf!(
                "檔案過大（約 {mb} MB），CSV 匯入上限 100 MB；請先分割檔案",
                mb = meta.len() / 1024 / 1024
            )));
        }
    }
    let content = tokio::fs::read_to_string(&path).await.map_err(|e| {
        // 非 UTF-8（常見於舊版 Excel / ANSI 匯出）給明確指引，而非難懂的原始錯誤。
        if e.kind() == std::io::ErrorKind::InvalidData {
            AppError::Query(
                t!("檔案非 UTF-8 編碼；請在試算表以「另存新檔 → CSV UTF-8」重新匯出後再試").to_string(),
            )
        } else {
            AppError::Query(tf!("讀取檔案失敗：{e}", e = e))
        }
    })?;
    // .json / .jsonl / .ndjson 走同一個指令（同樣是文字檔、同樣的上限與編碼檢查），只換解析器。
    if crate::import::is_json_path(&path) {
        return crate::import::import_json(&state.manager, &id, &database, &table, &content, &options).await;
    }
    crate::import::import_csv(&state.manager, &id, &database, &table, &content, &options).await
}

/// Excel (.xlsx/.xls) 匯入到資料表（致敬 Navicat 匯入精靈的 Excel 來源）。取第一張工作表，
/// 與 CSV 匯入共用同一套逐列寫入邏輯（型別轉型 / 空→NULL / 錯誤回報）。delimiter 對 Excel 無意義。
#[tauri::command]
pub async fn import_excel(
    state: State<'_, AppState>,
    id: String,
    database: String,
    table: String,
    path: String,
    options: crate::import::ImportOptions,
) -> AppResult<crate::import::ImportResult> {
    ensure_conn_writable(&state, &id)?; // 匯入是寫入，唯讀連線不能只靠前端擋
    const MAX_IMPORT_BYTES: u64 = 100 * 1024 * 1024;
    if let Ok(meta) = tokio::fs::metadata(&path).await {
        if meta.len() > MAX_IMPORT_BYTES {
            return Err(AppError::Query(tf!(
                "檔案過大（約 {mb} MB），Excel 匯入上限 100 MB",
                mb = meta.len() / 1024 / 1024
            )));
        }
    }
    let bytes = tokio::fs::read(&path)
        .await
        .map_err(|e| AppError::Query(tf!("讀取檔案失敗：{e}", e = e)))?;
    crate::import::import_xlsx(&state.manager, &id, &database, &table, &bytes, &options).await
}

/// 匯入預覽：讀檔（CSV / Excel，依副檔名）解析後回傳欄名 + 前幾列 + 總列數，供匯入前檢視 / 對應欄位。
#[tauri::command]
pub async fn import_preview(
    path: String,
    options: crate::import::ImportOptions,
) -> AppResult<crate::import::ImportPreview> {
    const PREVIEW_ROWS: usize = 20;
    let is_excel = {
        let p = path.to_ascii_lowercase();
        p.ends_with(".xlsx") || p.ends_with(".xls")
    };
    let rows = if is_excel {
        let bytes = tokio::fs::read(&path)
            .await
            .map_err(|e| AppError::Query(tf!("讀取檔案失敗：{e}", e = e)))?;
        crate::import::parse_xlsx(&bytes)?
    } else if crate::import::is_json_path(&path) {
        let content = tokio::fs::read_to_string(&path)
            .await
            .map_err(|e| AppError::Query(tf!("讀取檔案失敗：{e}", e = e)))?;
        // 預覽以 NULL 字樣顯示 null / 缺鍵；JSON 的第一列一定是欄名。
        let rows = crate::import::parse_json(&content)?
            .into_iter()
            .map(|r| r.into_iter().map(|c| c.unwrap_or_else(|| "NULL".into())).collect())
            .collect();
        let (columns, rows, total_rows) = crate::import::build_preview(rows, true, options.columns.clone(), PREVIEW_ROWS);
        return Ok(crate::import::ImportPreview { columns, rows, total_rows });
    } else {
        let content = tokio::fs::read_to_string(&path)
            .await
            .map_err(|e| AppError::Query(tf!("讀取檔案失敗：{e}", e = e)))?;
        let delim = options.delimiter.as_deref().and_then(|d| d.chars().next()).unwrap_or(',');
        crate::import::parse_csv(&content, delim)
    };
    let (columns, rows, total_rows) =
        crate::import::build_preview(rows, options.has_header, options.columns.clone(), PREVIEW_ROWS);
    Ok(crate::import::ImportPreview { columns, rows, total_rows })
}

/// 資料傳輸：把來源表的資料複製到目標表（可跨連線 / 跨庫）。致敬 Navicat 的 Data Transfer。
/// 以同名欄位交集傳輸，目標表需先存在。
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn transfer_table(
    state: State<'_, AppState>,
    src_id: String,
    src_db: String,
    src_table: String,
    dst_id: String,
    dst_db: String,
    dst_table: String,
    options: crate::transfer::TransferOptions,
) -> AppResult<crate::transfer::TransferResult> {
    // 來源可唯讀，但目標是寫入端；唯讀目標不能當資料轉移的目的地。
    ensure_conn_writable(&state, &dst_id)?;
    crate::transfer::transfer_table(
        &state.manager, &src_id, &src_db, &src_table, &dst_id, &dst_db, &dst_table, &options,
    )
    .await
}

// ---- 結構 / 資料比對（compare/）----

/// 擷取整庫結構快照。`run_id` 有給時以 `compare-progress` 事件回報逐表進度（phase = capture）。
/// `label` 為顯示用（連線名 / 庫名），由前端提供；後端不持有連線名稱。
#[tauri::command]
pub async fn capture_schema(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: Option<String>,
    id: String,
    database: String,
    label: Option<String>,
    options: Option<crate::compare::schema::CaptureOptions>,
) -> AppResult<crate::compare::schema::DbSchema> {
    let opts = options.unwrap_or_default();
    let label = label.unwrap_or_else(|| format!("{id} / {database}"));
    let rid = run_id.clone();
    let emit = move |done: usize, total: usize| {
        if let Some(rid) = &rid {
            let _ = app.emit(
                "compare-progress",
                crate::compare::CompareProgress {
                    run_id: rid.clone(),
                    phase: "capture".into(),
                    table_index: done,
                    table_count: total,
                    ..Default::default()
                },
            );
        }
    };
    let cb: Option<&(dyn Fn(usize, usize) + Send + Sync)> = if run_id.is_some() { Some(&emit) } else { None };
    crate::compare::schema::capture(&state.manager, &id, &database, &label, &opts, cb).await
}

/// 兩份結構快照的差異（純計算；兩側皆可為即時擷取或快照檔載入的結果）。
#[tauri::command]
pub async fn diff_schema(
    src: crate::compare::schema::DbSchema,
    dst: crate::compare::schema::DbSchema,
    options: Option<crate::compare::diff::DiffOptions>,
) -> AppResult<crate::compare::diff::SchemaDiff> {
    Ok(crate::compare::diff::diff(&src, &dst, &options.unwrap_or_default()))
}

/// 產生「讓目標變成來源」的同步 DDL。差異在後端重算（純函式、便宜），前端不必回傳 SchemaDiff；
/// `tables` 可限定只產生這些表的語句（單表 drill-in 用）。
#[tauri::command]
pub async fn generate_schema_sync(
    src: crate::compare::schema::DbSchema,
    dst: crate::compare::schema::DbSchema,
    diff_options: Option<crate::compare::diff::DiffOptions>,
    sync_options: Option<crate::compare::ddl::SyncOptions>,
    tables: Option<Vec<String>>,
) -> AppResult<crate::compare::ddl::SyncScript> {
    let mut d = crate::compare::diff::diff(&src, &dst, &diff_options.unwrap_or_default());
    if let Some(only) = tables {
        d.retain_tables(&only);
    }
    crate::compare::ddl::generate(&d, &src, &dst, &sync_options.unwrap_or_default())
}

/// 把結構快照存成 JSON 檔（路徑由前端的存檔對話框決定）。
#[tauri::command]
pub async fn save_schema_snapshot(
    path: String,
    schema: crate::compare::schema::DbSchema,
) -> AppResult<crate::compare::snapshot::SnapshotInfo> {
    crate::compare::snapshot::save(std::path::Path::new(&path), &schema).await
}

/// 通用文字檔寫入（前端存檔對話框決定路徑）：Redis 鍵匯出等小量資料用。
#[tauri::command]
pub async fn write_text_file(path: String, content: String) -> AppResult<()> {
    tokio::fs::write(&path, content.as_bytes())
        .await
        .map_err(|e| AppError::Storage(e.to_string()))
}

/// 載入結構快照檔（壞檔 / 未知版本 → 錯誤，不會靜默變成空結構）。
#[tauri::command]
pub async fn load_schema_snapshot(path: String) -> AppResult<crate::compare::schema::DbSchema> {
    Ok(crate::compare::snapshot::load(std::path::Path::new(&path)).await?.schema)
}

/// 單表資料列比對（report / sql / apply 由 options.mode 決定）。進度以 `compare-progress` 事件回報，
/// `compare_data_cancel` 可中止；中止後仍回傳（部分的）報表並標記 cancelled。
#[tauri::command]
pub async fn compare_data_table(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    src: crate::compare::data::TableRef,
    dst: crate::compare::data::TableRef,
    options: Option<crate::compare::data::DataCompareOptions>,
) -> AppResult<crate::compare::data::DataDiffReport> {
    let emit = move |p: crate::compare::CompareProgress| {
        let _ = app.emit("compare-progress", p);
    };
    crate::compare::data::compare_table(&state.manager, &run_id, &src, &dst, &options.unwrap_or_default(), &emit).await
}

/// 整庫資料列比對：兩側資料表交集逐表比對（略過視圖與無主鍵表）。
#[tauri::command]
pub async fn compare_data_database(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    src: crate::compare::data::DbRef,
    dst: crate::compare::data::DbRef,
    options: crate::compare::data::DbCompareOptions,
) -> AppResult<crate::compare::data::DataDiffDbReport> {
    let emit = move |p: crate::compare::CompareProgress| {
        let _ = app.emit("compare-progress", p);
    };
    crate::compare::data::compare_database(&state.manager, &run_id, &src, &dst, &options, &emit).await
}

/// 要求中止比對：只設取消旗標，掃描於下一頁邊界、套用於下一批邊界收手。
#[tauri::command]
pub async fn compare_data_cancel(run_id: String) -> AppResult<()> {
    crate::compare::cancel(&run_id);
    Ok(())
}

// ---- 審查並執行（review_run/）----

/// 分析 + 探測 + AI 審查提示。只送唯讀查詢；`sample_rows` > 0 時附上前像樣本給 AI。
/// `personas` 為 DBA 人設清單（多位 = 會審）；空 = 依連線是否為正式環境取資源庫設定的預設人設。
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn review_run_prepare(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    conn_label: String,
    database: String,
    script: String,
    max_capture_rows: Option<usize>,
    sample_rows: Option<usize>,
    personas: Option<Vec<String>>,
) -> AppResult<crate::review_run::run::ReviewPrepared> {
    let dir = store::app_config_dir(&app)?;
    let (lib, lib_settings) = crate::ai_library::settings::load_library(&dir);
    crate::review_run::run::prepare_review(
        &state.manager,
        &id,
        &conn_label,
        &database,
        &script,
        max_capture_rows.unwrap_or(0),
        sample_rows.unwrap_or(0),
        &lib,
        &lib_settings,
        &personas.unwrap_or_default(),
    )
    .await
}

/// SQL Server 估計執行計畫（SHOWPLAN_XML，不執行查詢）。前端解析成計畫樹（explain.ts parseMssqlShowplan）。
#[tauri::command]
pub async fn mssql_showplan(state: State<'_, AppState>, id: String, sql: String) -> AppResult<String> {
    state.manager.mssql_driver(&id)?.showplan_xml(&sql).await
}

/// 寫入語句的影響列預覽：只送唯讀 SELECT，不執行、不送 AI（見 review_run/preview.rs）。
#[tauri::command]
pub async fn preview_dml(
    state: State<'_, AppState>,
    id: String,
    database: String,
    script: String,
) -> AppResult<crate::review_run::preview::DmlPreview> {
    crate::review_run::preview::preview(&state.manager, &id, &database, &script).await
}

/// 執行 SQL 檔：專屬連線上逐句執行，進度以 `sql-file-progress` 事件回報（見 sqlfile.rs）。
#[tauri::command]
pub async fn run_sql_file(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    id: String,
    database: String,
    path: String,
    options: Option<crate::sqlfile::SqlFileOptions>,
) -> AppResult<crate::sqlfile::SqlFileReport> {
    let emit = move |p: crate::sqlfile::SqlFileProgress| {
        let _ = app.emit("sql-file-progress", p);
    };
    crate::sqlfile::run(&state.manager, &id, &database, &path, &options.unwrap_or_default(), &run_id, &emit).await
}

/// 要求中止 SQL 檔執行：下一句開始前收手。
#[tauri::command]
pub async fn run_sql_file_cancel(run_id: String) -> AppResult<()> {
    crate::compare::cancel(&run_id);
    Ok(())
}

/// 只產生備份（mode = backup）或備份後執行（mode = execute），檔案寫進 `out_dir` 底下的新子目錄。
/// 進度以 `review-run-progress` 事件回報，`review_run_cancel` 於語句之間收手。
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn review_run_start(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    id: String,
    conn_label: String,
    database: String,
    script: String,
    out_dir: String,
    mode: crate::review_run::run::RunMode,
    options: Option<crate::review_run::run::RunOptions>,
    review: Option<String>,
) -> AppResult<crate::review_run::run::RunOutcome> {
    let dir = std::path::PathBuf::from(out_dir.trim());
    if !dir.is_absolute() {
        return Err(AppError::Storage(t!("輸出目錄必須是絕對路徑").into()));
    }
    let emit = move |p: crate::review_run::run::Progress| {
        let _ = app.emit("review-run-progress", p);
    };
    let req = crate::review_run::run::RunRequest {
        run_id: &run_id,
        conn_label: &conn_label,
        database: &database,
        script: &script,
        out_dir: &dir,
        mode,
        options: options.unwrap_or_default(),
        review,
    };
    crate::review_run::run::run(&state.manager, &id, req, &emit).await
}

#[tauri::command]
pub async fn review_run_cancel(run_id: String) -> AppResult<()> {
    crate::compare::cancel(&run_id);
    Ok(())
}

/// 在檔案總管開啟某次的輸出目錄。只接受含 manifest.json 的目錄——不讓這支變成任意路徑開啟器。
#[tauri::command]
pub async fn review_run_reveal(path: String) -> AppResult<()> {
    let p = std::path::PathBuf::from(&path);
    if !p.is_dir() || !p.join("manifest.json").is_file() {
        return Err(AppError::Storage(tf!("不是審查並執行的輸出目錄：{path}", path = path)));
    }
    crate::agent::open_path(&p);
    Ok(())
}

/// 匯出整個資料庫的結構 SQL（所有表的建表語句）。致敬 Navicat / DBeaver 的「轉儲結構」。
#[tauri::command]
pub async fn schema_dump(
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<String> {
    crate::export::schema_dump(&state.manager, &id, &database).await
}

// ---- Redis 鍵結構編輯 ----

#[tauri::command]
pub async fn key_edit(
    state: State<'_, AppState>,
    id: String,
    database: String,
    key: String,
    edit: KeyEdit,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.key_edit(&id, &database, &key, &edit).await
}

// ---- Redis 進階：成員分頁 / 維運面板 / Pub-Sub（對齊 Another Redis Desktop Manager）----

/// 分頁讀取大型集合鍵成員（hash/set/zset 游標式；list LRANGE 視窗）。
#[tauri::command]
pub async fn redis_key_page(
    state: State<'_, AppState>,
    id: String,
    database: String,
    key: String,
    cursor: u64,
    count: usize,
    filter: String,
    full: Option<bool>,
    after_id: Option<String>,
) -> AppResult<KeyPage> {
    state
        .manager
        .redis_driver(&id)?
        .key_page(&database, &key, cursor, count, &filter, full.unwrap_or(false), after_id.as_deref())
        .await
}

/// 慢查詢日誌（SLOWLOG GET）。
#[tauri::command]
pub async fn redis_slowlog(
    state: State<'_, AppState>,
    id: String,
    count: i64,
) -> AppResult<Vec<SlowLogEntry>> {
    state.manager.redis_driver(&id)?.slowlog(count).await
}

/// 用戶端連線清單（CLIENT LIST）。
#[tauri::command]
pub async fn redis_clients(state: State<'_, AppState>, id: String) -> AppResult<Vec<ClientInfo>> {
    state.manager.redis_driver(&id)?.clients().await
}

/// 中斷指定用戶端（CLIENT KILL ID）。
#[tauri::command]
pub async fn redis_client_kill(
    state: State<'_, AppState>,
    id: String,
    client_id: String,
) -> AppResult<()> {
    state.manager.redis_driver(&id)?.client_kill(&client_id).await
}

/// 批次刪除鍵（DEL）。回傳實際刪除數（不存在的鍵不計入）。
/// 供鍵樹「刪除整個命名空間」用：呼叫端傳明確鍵名清單，後端不做 pattern 展開。
#[tauri::command]
pub async fn redis_delete_keys(
    state: State<'_, AppState>,
    id: String,
    database: String,
    keys: Vec<String>,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.redis_driver(&id)?.delete_keys(&database, &keys).await
}

/// 批次設定 TTL（管線化 EXPIRE / PERSIST）。回傳實際生效的鍵數。
#[tauri::command]
pub async fn redis_set_ttl(
    state: State<'_, AppState>,
    id: String,
    database: String,
    keys: Vec<String>,
    secs: i64,
) -> AppResult<u64> {
    ensure_conn_writable(&state, &id)?;
    state.manager.redis_driver(&id)?.set_ttl_many(&database, &keys, secs).await
}

/// 依型別過濾鍵清單（仿 ARDM 的 type filter）：用 SCAN TYPE 在伺服器端挑選。
#[tauri::command]
pub async fn redis_keys_typed(
    state: State<'_, AppState>,
    id: String,
    database: String,
    pattern: String,
    type_filter: String,
    limit: usize,
) -> AppResult<RedisKeys> {
    state.manager.redis_driver(&id)?.scan_keys_typed(&database, &pattern, &type_filter, limit).await
}

/// keyspace 抽樣分析（仿 RedisInsight 的 Analysis）：型別分佈與記憶體用量。
#[tauri::command]
pub async fn redis_keyspace_summary(
    state: State<'_, AppState>,
    id: String,
    database: String,
    sample: usize,
) -> AppResult<RedisKeyspaceSummary> {
    state.manager.redis_driver(&id)?.keyspace_summary(&database, sample).await
}

/// 從匯出的 JSON 檔匯入鍵（仿 ARDM 的 Import keys）。
#[tauri::command]
pub async fn redis_import_keys(
    state: State<'_, AppState>,
    id: String,
    database: String,
    payload: String,
) -> AppResult<RedisImportSummary> {
    ensure_conn_writable(&state, &id)?; // 寫入鍵，唯讀連線擋下
    // 接受單鍵物件（舊版「匯出此鍵」）與多鍵陣列（批次匯出）兩種格式。
    #[derive(serde::Deserialize)]
    #[serde(untagged)]
    enum Payload {
        One(RedisImportKey),
        Many(Vec<RedisImportKey>),
    }
    let parsed: Payload = serde_json::from_str(&payload)
        .map_err(|e| AppError::Query(tf!("匯入檔不是有效的鍵 JSON：{e}", e = e)))?;
    let items = match parsed { Payload::One(x) => vec![x], Payload::Many(v) => v };
    state.manager.redis_driver(&id)?.import_keys(&database, items).await
}

/// 複製鍵到新名稱（DUMP + RESTORE，保留型別與 TTL）。
#[tauri::command]
pub async fn redis_clone_key(
    state: State<'_, AppState>,
    id: String,
    database: String,
    source: String,
    target: String,
) -> AppResult<()> {
    state.manager.redis_driver(&id)?.clone_key(&database, &source, &target).await
}

/// 大鍵掃描（SCAN 取樣 + MEMORY USAGE，回前 top 名）。
#[tauri::command]
pub async fn redis_big_keys(
    state: State<'_, AppState>,
    id: String,
    database: String,
    sample: usize,
    top: usize,
) -> AppResult<Vec<BigKey>> {
    state.manager.redis_driver(&id)?.big_keys(&database, sample, top).await
}

/// 指定命名空間前綴的大鍵分析（ARDM 的 Memory Analysis in folder）。
#[tauri::command]
pub async fn redis_folder_big_keys(
    state: State<'_, AppState>,
    id: String,
    database: String,
    prefix: String,
    sample: usize,
    top: usize,
) -> AppResult<Vec<BigKey>> {
    state.manager.redis_driver(&id)?.big_keys_filtered(&database, Some(&prefix), sample, top).await
}

// ---- MongoDB 專屬（監控 / 進階索引 / validation；Redis 模式：直呼 driver inherent 方法）----

/// $indexStats 索引使用統計（前端與 table_indexes 以名稱 join；失敗降級顯示 "—"）。
#[tauri::command]
pub async fn mongo_index_stats(
    state: State<'_, AppState>,
    id: String,
    database: String,
    collection: String,
) -> AppResult<Vec<MongoIndexStat>> {
    state.manager.mongo_driver(&id)?.index_stats(&database, &collection).await
}

/// 進階索引建立（方向 / text / 2dsphere / hashed + unique / sparse / hidden / TTL / partial）。
#[tauri::command]
pub async fn mongo_create_index(
    state: State<'_, AppState>,
    id: String,
    database: String,
    collection: String,
    name: String,
    keys: Vec<(String, String)>,
    options: MongoIndexOptions,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state
        .manager
        .mongo_driver(&id)?
        .create_index_advanced(&database, &collection, &name, &keys, &options)
        .await
}

#[tauri::command]
pub async fn mongo_get_validation(
    state: State<'_, AppState>,
    id: String,
    database: String,
    collection: String,
) -> AppResult<MongoValidation> {
    state.manager.mongo_driver(&id)?.get_validation(&database, &collection).await
}

#[tauri::command]
pub async fn mongo_set_validation(
    state: State<'_, AppState>,
    id: String,
    database: String,
    collection: String,
    validator_json: String,
    level: String,
    action: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state
        .manager
        .mongo_driver(&id)?
        .set_validation(&database, &collection, &validator_json, &level, &action)
        .await
}

/// dbStats 資料庫層級統計。
#[tauri::command]
pub async fn mongo_db_stats(
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<Vec<(String, String)>> {
    state.manager.mongo_driver(&id)?.db_stats(&database).await
}

/// 進行中操作（$currentOp）。
#[tauri::command]
pub async fn mongo_current_ops(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Vec<MongoOp>> {
    state.manager.mongo_driver(&id)?.current_ops().await
}

/// 終止操作（killOp）。
#[tauri::command]
pub async fn mongo_kill_op(
    state: State<'_, AppState>,
    id: String,
    opid: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.mongo_driver(&id)?.kill_op(&opid).await
}

#[tauri::command]
pub async fn mongo_profile_get(
    state: State<'_, AppState>,
    id: String,
    database: String,
) -> AppResult<MongoProfile> {
    state.manager.mongo_driver(&id)?.profile_get(&database).await
}

#[tauri::command]
pub async fn mongo_profile_set(
    state: State<'_, AppState>,
    id: String,
    database: String,
    level: i32,
    slow_ms: i64,
) -> AppResult<MongoProfile> {
    ensure_conn_writable(&state, &id)?;
    state.manager.mongo_driver(&id)?.profile_set(&database, level, slow_ms).await
}

/// system.profile 慢查詢清單。
#[tauri::command]
pub async fn mongo_slow_queries(
    state: State<'_, AppState>,
    id: String,
    database: String,
    limit: u32,
) -> AppResult<Vec<MongoSlowQuery>> {
    state.manager.mongo_driver(&id)?.slow_queries(&database, limit).await
}

/// 發佈訊息（PUBLISH），回傳收到訊息的訂閱者數。
#[tauri::command]
pub async fn redis_publish(
    state: State<'_, AppState>,
    id: String,
    channel: String,
    message: String,
) -> AppResult<i64> {
    state.manager.redis_driver(&id)?.publish(&channel, &message).await
}

/// 推送給前端的 Pub/Sub 訊息（事件 `redis-pubsub`）。
#[derive(Clone, Serialize)]
struct PubSubMessage {
    conn_id: String,
    channel: String,
    pattern: Option<String>,
    payload: String,
}

/// 訂閱頻道 / 樣式：背景任務持有專屬 pub/sub 連線，收到訊息以 `redis-pubsub` 事件推給前端。
/// 重新呼叫會取代既有訂閱（先 abort 舊任務）。
#[tauri::command]
pub async fn redis_subscribe(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    channels: Vec<String>,
    patterns: Vec<String>,
) -> AppResult<()> {
    let driver = state.manager.redis_driver(&id)?;
    let client = driver.pubsub_client();
    // 重新訂閱 = 取代：先收掉舊任務。
    if let Some(h) = state.pubsub.lock().remove(&id) {
        h.abort();
    }

    let app2 = app.clone();
    let id2 = id.clone();
    let handle = tauri::async_runtime::spawn(async move {
        use futures::StreamExt;
        let mut pubsub = match client.get_async_pubsub().await {
            Ok(p) => p,
            Err(e) => {
                let _ = app2.emit("redis-pubsub-error", format!("{id2}: {e}"));
                return;
            }
        };
        for c in &channels {
            if let Err(e) = pubsub.subscribe(c).await {
                let _ = app2.emit(
                    "redis-pubsub-error",
                    tf!("{id2}: subscribe {c} 失敗：{e}", id2 = id2, c = c, e = e),
                );
            }
        }
        for p in &patterns {
            if let Err(e) = pubsub.psubscribe(p).await {
                let _ = app2.emit(
                    "redis-pubsub-error",
                    tf!("{id2}: psubscribe {p} 失敗：{e}", id2 = id2, p = p, e = e),
                );
            }
        }
        let mut stream = pubsub.on_message();
        while let Some(msg) = stream.next().await {
            let channel = msg.get_channel_name().to_string();
            let payload: String = msg.get_payload().unwrap_or_else(|_| {
                String::from_utf8_lossy(msg.get_payload_bytes()).into_owned()
            });
            let pattern = msg.get_pattern::<String>().ok();
            let _ = app2.emit(
                "redis-pubsub",
                PubSubMessage { conn_id: id2.clone(), channel, pattern, payload },
            );
        }
    });
    state.pubsub.lock().insert(id, handle);
    Ok(())
}

/// 取消訂閱：收掉該連線的 pub/sub 背景任務。
#[tauri::command]
pub async fn redis_unsubscribe(state: State<'_, AppState>, id: String) -> AppResult<()> {
    if let Some(h) = state.pubsub.lock().remove(&id) {
        h.abort();
    }
    Ok(())
}

/// MONITOR 的一行輸出（仿 Another Redis Desktop Manager 的 Monitor）。
#[derive(Clone, serde::Serialize)]
pub struct RedisMonitorLine {
    pub conn_id: String,
    pub line: String,
}

/// 開始即時監視：用專屬連線跑 MONITOR，每行以 `redis-monitor` 事件推給前端。
/// MONITOR 會讓連線進入只收推播的模式，所以不能共用連線池的連線。
#[tauri::command]
pub async fn redis_monitor_start(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    let driver = state.manager.redis_driver(&id)?;
    let client = driver.pubsub_client();
    if let Some(h) = state.redis_monitors.lock().remove(&id) {
        h.abort();
    }
    let app2 = app.clone();
    let id2 = id.clone();
    let handle = tauri::async_runtime::spawn(async move {
        use futures::StreamExt;
        let conn = match client.get_async_connection().await {
            Ok(c) => c,
            Err(e) => {
                let _ = app2.emit("redis-monitor-error", format!("{id2}: {e}"));
                let _ = app2.emit("redis-monitor-ended", id2.clone());
                return;
            }
        };
        let mut monitor = conn.into_monitor();
        if let Err(e) = monitor.monitor().await {
            let _ = app2.emit("redis-monitor-error", format!("{id2}: {e}"));
            let _ = app2.emit("redis-monitor-ended", id2.clone());
            return;
        }
        // 收 Value 自己解：into_on_message::<String>() 的串流會把解碼錯 silently 丟掉，
        // 連線中途斷掉時前端只會以為還在監視、畫面永遠停住。
        let mut stream = monitor.into_on_message::<redis::Value>();
        while let Some(v) = stream.next().await {
            match redis::from_redis_value::<String>(&v) {
                Ok(line) => {
                    let _ = app2.emit("redis-monitor", RedisMonitorLine { conn_id: id2.clone(), line });
                }
                Err(e) => {
                    let _ = app2.emit("redis-monitor-error", format!("{id2}: {e}"));
                    break;
                }
            }
        }
        // 串流結束（伺服器斷線或主動停）也讓前端把狀態改回未啟動。
        let _ = app2.emit("redis-monitor-ended", id2.clone());
    });
    state.redis_monitors.lock().insert(id, handle);
    Ok(())
}

/// 停止某連線的 MONITOR 並通知前端。abort 不會執行 task 尾端的 emit，
/// 所以要自己補 `redis-monitor-ended`，否則面板會永遠停在「監視中」。
fn stop_redis_monitor(app: &AppHandle, state: &AppState, id: &str) {
    if let Some(h) = state.redis_monitors.lock().remove(id) {
        h.abort();
        let _ = app.emit("redis-monitor-ended", id.to_string());
    }
}

/// 停止 MONITOR：abort 背景任務並讓專屬連線關閉。
#[tauri::command]
pub async fn redis_monitor_stop(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    stop_redis_monitor(&app, &state, &id);
    Ok(())
}

// ---- 排程備份 + 備份歷史 ----

#[tauri::command]
pub async fn list_schedules(state: State<'_, AppState>) -> AppResult<Vec<BackupSchedule>> {
    Ok(state.schedules.lock().clone())
}

#[tauri::command]
pub async fn save_schedule(
    app: AppHandle,
    state: State<'_, AppState>,
    schedule: BackupSchedule,
) -> AppResult<BackupSchedule> {
    let mut sched = schedule;
    sched.next_run = scheduler::compute_next_run(&sched.cadence, chrono::Local::now());
    let snapshot = {
        let mut g = state.schedules.lock();
        g.retain(|s| s.id != sched.id);
        g.push(sched.clone());
        g.clone()
    };
    store::write_json(&app, scheduler::SCHEDULES_FILE, &snapshot).await?;
    Ok(sched)
}

#[tauri::command]
pub async fn remove_schedule(
    app: AppHandle,
    state: State<'_, AppState>,
    schedule_id: String,
) -> AppResult<()> {
    let snapshot = {
        let mut g = state.schedules.lock();
        g.retain(|s| s.id != schedule_id);
        g.clone()
    };
    store::write_json(&app, scheduler::SCHEDULES_FILE, &snapshot).await
}

#[tauri::command]
pub async fn toggle_schedule(
    app: AppHandle,
    state: State<'_, AppState>,
    schedule_id: String,
    enabled: bool,
) -> AppResult<BackupSchedule> {
    let (snapshot, updated) = {
        let mut g = state.schedules.lock();
        let idx = g
            .iter()
            .position(|s| s.id == schedule_id)
            .ok_or_else(|| AppError::NotFound(schedule_id.clone()))?;
        let next = if enabled {
            scheduler::compute_next_run(&g[idx].cadence, chrono::Local::now())
        } else {
            g[idx].next_run
        };
        g[idx].enabled = enabled;
        g[idx].next_run = next;
        let updated = g[idx].clone();
        (g.clone(), updated)
    };
    store::write_json(&app, scheduler::SCHEDULES_FILE, &snapshot).await?;
    Ok(updated)
}

#[tauri::command]
pub async fn run_schedule_now(
    app: AppHandle,
    state: State<'_, AppState>,
    schedule_id: String,
) -> AppResult<BackupHistoryEntry> {
    let sched = state
        .schedules
        .lock()
        .iter()
        .find(|s| s.id == schedule_id)
        .cloned()
        .ok_or_else(|| AppError::NotFound(schedule_id))?;
    Ok(scheduler::fire_one(&app, &sched).await)
}

#[tauri::command]
pub async fn list_backup_history(app: AppHandle) -> AppResult<Vec<BackupHistoryEntry>> {
    store::read_json(&app, scheduler::HISTORY_FILE).await
}

#[tauri::command]
pub async fn restore_from_history(app: AppHandle, entry_id: String) -> AppResult<()> {
    let hist: Vec<BackupHistoryEntry> =
        store::read_json(&app, scheduler::HISTORY_FILE).await?;
    let entry = hist
        .into_iter()
        .find(|e| e.id == entry_id)
        .ok_or_else(|| AppError::NotFound(entry_id))?;
    if entry.status != BackupStatus::Ok {
        return Err(AppError::Query(t!("此筆為失敗紀錄，無法還原").into()));
    }
    let cfg = store::load_connection(&app, &entry.connection_id).await?;
    backup::restore(&cfg, &entry.database, &entry.path).await
}

#[tauri::command]
pub async fn clear_history(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let _g = state.history_lock.lock().await;
    store::write_json(&app, scheduler::HISTORY_FILE, &Vec::<BackupHistoryEntry>::new()).await
}

// ===================== Kafka（一等公民；kafka feature）=====================

/// 主題清單（含分區數 / 複本數 / 內部標記）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_topics(state: State<'_, AppState>, id: String) -> AppResult<Vec<KafkaTopic>> {
    state.manager.kafka_driver(&id)?.list_topics().await
}

/// 叢集資訊（brokers）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_cluster_info(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<KafkaClusterInfo> {
    state.manager.kafka_driver(&id)?.cluster_info().await
}

/// 某主題各分區資訊（leader / replicas / ISR / low / high）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_topic_partitions(
    state: State<'_, AppState>,
    id: String,
    topic: String,
) -> AppResult<Vec<KafkaPartitionInfo>> {
    state
        .manager
        .kafka_driver(&id)?
        .topic_partitions(&topic)
        .await
}

/// 一次性消費一頁訊息（訊息瀏覽器「查詢」用）。掃描模式下以 `kafka-scan-progress`
/// 回報進度，並登記取消旗標 `{id}:scan`（可由 kafka_job_cancel 中止）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_consume(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    topic: String,
    query: KafkaConsumeQuery,
) -> AppResult<KafkaConsumeResult> {
    use std::sync::atomic::AtomicBool;
    let driver = state.manager.kafka_driver(&id)?;

    // 非掃描模式：直接跑，不登記工作。
    if query.scan.is_none() {
        return driver.consume_page(&topic, &query, None, None).await;
    }

    // 掃描模式：登記取消旗標 + 進度 emit。
    let cancel = Arc::new(AtomicBool::new(false));
    let job_key = format!("{id}:scan");
    if let Some(old) = state.kafka_jobs.lock().insert(job_key.clone(), cancel.clone()) {
        old.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    let app2 = app.clone();
    let conn_id = id.clone();
    let topic2 = topic.clone();
    let progress: crate::db::kafka::consume::ProgressFn = Box::new(move |scanned, matched| {
        let _ = app2.emit(
            "kafka-scan-progress",
            serde_json::json!({ "conn_id": conn_id, "topic": topic2, "scanned": scanned, "matched": matched }),
        );
    });
    let res = driver
        .consume_page(&topic, &query, Some(cancel), Some(progress))
        .await;
    state.kafka_jobs.lock().remove(&job_key);
    res
}

/// 取消 Kafka 長跑工作（kind 如 "scan" / "csv"）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_job_cancel(state: State<'_, AppState>, id: String, kind: String) -> AppResult<()> {
    if let Some(c) = state.kafka_jobs.lock().remove(&format!("{id}:{kind}")) {
        c.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    Ok(())
}

/// 開始 live-tail：背景任務串流新訊息，以 `kafka-message` 事件推給前端（每連線一個 tail，重呼叫即取代）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_tail_start(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    topic: String,
    partition: Option<i32>,
    start: KafkaStart,
    js_filter: Option<String>,
) -> AppResult<()> {
    use std::sync::atomic::{AtomicBool, Ordering};
    let driver = state.manager.kafka_driver(&id)?;
    let consumer = driver.build_tail_consumer(&topic, partition, start).await?;
    // JS 篩選：開跑前先編譯驗證，避免壞運算式進迴圈才發現。
    let js_src = js_filter.filter(|s| !s.trim().is_empty());
    #[cfg(feature = "kafka-js")]
    if let Some(src) = &js_src {
        let src = src.clone();
        // 注意：JsFilter 為 !Send，不可作為 spawn_blocking 的回傳跨執行緒 —— 在 closure 內丟棄。
        tokio::task::spawn_blocking(move || {
            crate::db::kafka::jsfilter::JsFilter::compile(&src).map(|_| ())
        })
        .await
        .map_err(|e| AppError::Query(e.to_string()))?
        .map_err(|e| AppError::Query(crate::tf!("JS 篩選編譯失敗：{e}", e = e)))?;
    }
    #[cfg(not(feature = "kafka-js"))]
    if js_src.is_some() {
        return Err(AppError::Unsupported(
            crate::t!("此版本未啟用 JS 篩選（kafka-js feature）").into(),
        ));
    }
    let cancel = Arc::new(AtomicBool::new(false));
    // 每連線一個 tail：先讓舊的停。
    if let Some(old) = state.kafka_tails.lock().insert(id.clone(), cancel.clone()) {
        old.store(true, Ordering::Relaxed);
    }
    let app2 = app.clone();
    let conn_id = id.clone();
    // 專屬 OS 執行緒跑阻塞 poll 迴圈；BaseConsumer drop 快速，不擋 tokio worker
    //（StreamConsumer 的 drop 在 assign-only 情境會無限阻塞，故不用）。
    std::thread::spawn(move || {
        // JsFilter 為 !Send，於本執行緒內編譯（上方已驗證可編譯）。
        #[cfg(feature = "kafka-js")]
        let mut js = js_src
            .as_deref()
            .and_then(|s| crate::db::kafka::jsfilter::JsFilter::compile(s).ok());
        #[cfg(feature = "kafka-js")]
        let mut js_err_sent = false;
        while !cancel.load(Ordering::Relaxed) {
            match consumer.poll(std::time::Duration::from_millis(250)) {
                Some(Ok(msg)) => {
                    let km = crate::db::kafka::message_to_dto_sync(&msg, &topic, &conn_id);
                    #[cfg(feature = "kafka-js")]
                    if let Some(f) = js.as_mut() {
                        match f.eval(&km) {
                            Ok(true) => {}
                            Ok(false) => continue,
                            Err(e) => {
                                if !js_err_sent {
                                    let _ = app2.emit("kafka-error", format!("{conn_id}: JS {e}"));
                                    js_err_sent = true;
                                }
                                continue;
                            }
                        }
                    }
                    let _ = app2.emit("kafka-message", km);
                }
                Some(Err(rdkafka::error::KafkaError::PartitionEOF(_))) => {}
                Some(Err(e)) => {
                    let _ = app2.emit("kafka-error", format!("{conn_id}: {e}"));
                    std::thread::sleep(std::time::Duration::from_millis(500));
                }
                None => {}
            }
        }
        drop(consumer); // 迴圈結束即釋放（BaseConsumer close 快速返回）
    });
    Ok(())
}

/// 停止 live-tail（設取消旗標，poll 執行緒下一輪退出）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_tail_stop(state: State<'_, AppState>, id: String) -> AppResult<()> {
    if let Some(c) = state.kafka_tails.lock().remove(&id) {
        c.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    Ok(())
}

/// CSV 批次發佈。登記取消旗標 "{id}:csv"，以 kafka-produce-progress 回報進度。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_produce_csv(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    path: String,
    options: crate::db::kafka::dto::KafkaCsvProduceOptions,
) -> AppResult<KafkaBatchResult> {
    ensure_conn_writable(&state, &id)?;
    use std::sync::atomic::AtomicBool;
    let driver = state.manager.kafka_driver(&id)?;
    let cancel = Arc::new(AtomicBool::new(false));
    let job_key = format!("{id}:csv");
    if let Some(old) = state.kafka_jobs.lock().insert(job_key.clone(), cancel.clone()) {
        old.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    let app2 = app.clone();
    let conn_id = id.clone();
    let res = driver
        .produce_csv(&path, &options, cancel, move |sent, failed, total| {
            let _ = app2.emit(
                "kafka-produce-progress",
                serde_json::json!({ "conn_id": conn_id, "sent": sent, "failed": failed, "total": total }),
            );
        })
        .await;
    state.kafka_jobs.lock().remove(&job_key);
    res
}

/// 批次發佈多則訊息（並行）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_produce_batch(
    state: State<'_, AppState>,
    id: String,
    reqs: Vec<KafkaProduceRequest>,
) -> AppResult<KafkaBatchResult> {
    ensure_conn_writable(&state, &id)?;
    state
        .manager
        .kafka_driver(&id)?
        .produce_batch(&reqs)
        .await
}

/// 發佈一則訊息。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_produce(
    state: State<'_, AppState>,
    id: String,
    req: KafkaProduceRequest,
) -> AppResult<KafkaProduceResult> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.produce(&req).await
}

/// 消費者群組清單。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_consumer_groups(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Vec<KafkaConsumerGroup>> {
    state.manager.kafka_driver(&id)?.list_groups().await
}

/// 群組詳細（成員 + 每分區 Lag）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_group_detail(
    state: State<'_, AppState>,
    id: String,
    group: String,
) -> AppResult<KafkaGroupDetail> {
    state.manager.kafka_driver(&id)?.describe_group(&group).await
}

/// 預覽位移重設（不檢查群組狀態、不 commit）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_preview_reset(
    state: State<'_, AppState>,
    id: String,
    reset: KafkaOffsetReset,
) -> AppResult<Vec<KafkaOffsetPlanRow>> {
    state.manager.kafka_driver(&id)?.preview_reset(&reset).await
}

/// 重設群組位移（群組須 Empty）。回傳實際套用的計畫。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_reset_offsets(
    state: State<'_, AppState>,
    id: String,
    reset: KafkaOffsetReset,
) -> AppResult<Vec<KafkaOffsetPlanRow>> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.reset_offsets(&reset).await
}

/// 刪除消費者群組（須 Empty）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_delete_group(
    state: State<'_, AppState>,
    id: String,
    group: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.delete_group(&group).await
}

/// 建立主題。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_create_topic(
    state: State<'_, AppState>,
    id: String,
    spec: KafkaCreateTopicSpec,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.create_topic(&spec).await
}

/// 刪除主題。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_delete_topic(
    state: State<'_, AppState>,
    id: String,
    topic: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.delete_topic(&topic).await
}

/// 讀取主題設定（describe configs）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_topic_config(
    state: State<'_, AppState>,
    id: String,
    topic: String,
) -> AppResult<Vec<KafkaConfigEntry>> {
    state.manager.kafka_driver(&id)?.topic_config(&topic).await
}

/// 讀取 broker 設定（describe configs）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_broker_config(
    state: State<'_, AppState>,
    id: String,
    broker_id: i32,
) -> AppResult<Vec<KafkaConfigEntry>> {
    state
        .manager
        .kafka_driver(&id)?
        .broker_config(broker_id)
        .await
}

/// 設定（value 有值）或還原預設（value = null）單一主題設定鍵。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_set_topic_config(
    state: State<'_, AppState>,
    id: String,
    topic: String,
    key: String,
    value: Option<String>,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state
        .manager
        .kafka_driver(&id)?
        .set_topic_config(&topic, &key, value.as_deref())
        .await
}

/// 增加主題分區數（new_total 為新總數，只能增不能減）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_add_partitions(
    state: State<'_, AppState>,
    id: String,
    topic: String,
    new_total: u32,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state
        .manager
        .kafka_driver(&id)?
        .add_partitions(&topic, new_total as usize)
        .await
}

/// 刪除主題訊息（DeleteRecords）。partitions=null 全分區；before=null 清到 high watermark。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_delete_records(
    state: State<'_, AppState>,
    id: String,
    topic: String,
    partitions: Option<Vec<i32>>,
    before: Option<i64>,
) -> AppResult<Vec<KafkaDeleteRecordsResult>> {
    ensure_conn_writable(&state, &id)?;
    state
        .manager
        .kafka_driver(&id)?
        .delete_records(&topic, partitions.as_deref(), before)
        .await
}

/// 健康風險掃描（一次性）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_health_scan(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<KafkaHealthReport> {
    state.manager.kafka_driver(&id)?.health_scan().await
}

/// 背景取樣設定的持久化檔（HashMap<連線 id, KafkaMonitorConfig>）。
#[cfg(feature = "kafka")]
const KAFKA_MONITOR_FILE: &str = "kafka_monitor.json";
#[cfg(feature = "kafka")]
const KAFKA_METRICS_CAP: usize = 2880; // 24h @ 30s

/// 讀持久化的取樣設定 map。
#[cfg(feature = "kafka")]
async fn read_monitor_configs(
    app: &AppHandle,
) -> HashMap<String, crate::db::kafka::dto::KafkaMonitorConfig> {
    store::read_json(app, KAFKA_MONITOR_FILE).await.unwrap_or_default()
}

/// 啟動背景取樣器（登記取消旗標，spawn OS 執行緒）。
#[cfg(feature = "kafka")]
pub(crate) fn spawn_kafka_sampler(
    app: AppHandle,
    id: String,
    mut cfg: crate::db::kafka::dto::KafkaMonitorConfig,
) {
    use std::sync::atomic::{AtomicBool, Ordering};
    cfg.interval_secs = cfg.interval_secs.clamp(10, 300);
    // 分區數硬保險：監看分區過多則拉長間隔。
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let state = app.state::<AppState>();
        let old = state.kafka_samplers.lock().insert(id.clone(), cancel.clone());
        if let Some(old) = old {
            old.store(true, Ordering::Relaxed);
        }
    }
    std::thread::spawn(move || {
        let mut group_consumers: HashMap<String, rdkafka::consumer::BaseConsumer> = HashMap::new();
        let mut alert_counters: HashMap<String, u32> = HashMap::new();
        loop {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            // 每 tick 重新取得 driver：斷線即退出（雙保險）。
            let driver = {
                let state = app.state::<AppState>();
                match state.manager.kafka_driver(&id) {
                    Ok(d) => d,
                    Err(_) => break,
                }
            };
            match driver.sample_blocking(&cfg, &mut group_consumers) {
                Ok(mut sample) => {
                    sample.ts = chrono::Local::now().timestamp_millis();
                    let state = app.state::<AppState>();
                    {
                        let mut m = state.kafka_metrics.lock();
                        let buf = m.entry(id.clone()).or_default();
                        buf.push_back(sample.clone());
                        while buf.len() > KAFKA_METRICS_CAP {
                            buf.pop_front();
                        }
                    }
                    let _ = app.emit("kafka-metrics", serde_json::json!({ "conn_id": id, "sample": sample }));
                    evaluate_kafka_alerts(&app, &id, &sample, &mut alert_counters);
                }
                Err(_) => {
                    // 取樣失敗不是「違規」，連續計數要清零，避免下一 tick 假觸發。
                    for c in alert_counters.values_mut() { *c = 0; }
                }
            }
            // 分段睡眠以便即時取消。
            let mut slept = 0u32;
            let total_ms = cfg.interval_secs * 1000;
            while slept < total_ms {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(250));
                slept += 250;
            }
        }
        // 執行緒結束（使用者停止 / 斷線）就移除註記，kafka_monitor_status 不再謊報 running。
        // 只有仍是我這個 cancel 時才移除，避免誤清新啟動的取樣器。
        let state = app.state::<AppState>();
        let mut samplers = state.kafka_samplers.lock();
        if samplers.get(&id).is_some_and(|cur| Arc::ptr_eq(cur, &cancel)) {
            samplers.remove(&id);
        }
    });
}

/// 開始 / 更新背景取樣（持久化設定、（重）啟動取樣器）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_monitor_start(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    mut config: crate::db::kafka::dto::KafkaMonitorConfig,
) -> AppResult<()> {
    let _ = &state;
    config.enabled = true;
    config.interval_secs = config.interval_secs.clamp(10, 300);
    // 持久化。
    let mut all = read_monitor_configs(&app).await;
    all.insert(id.clone(), config.clone());
    store::write_json(&app, KAFKA_MONITOR_FILE, &all).await?;
    spawn_kafka_sampler(app.clone(), id, config);
    Ok(())
}

/// 停止背景取樣（設取消旗標、持久化 enabled=false）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_monitor_stop(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    if let Some(c) = state.kafka_samplers.lock().remove(&id) {
        c.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    let mut all = read_monitor_configs(&app).await;
    if let Some(cfg) = all.get_mut(&id) {
        cfg.enabled = false;
        store::write_json(&app, KAFKA_MONITOR_FILE, &all).await?;
    }
    Ok(())
}

/// 取樣器狀態（是否執行中 + 設定）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_monitor_status(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<crate::db::kafka::dto::KafkaMonitorStatus> {
    let running = state.kafka_samplers.lock().contains_key(&id);
    let config = read_monitor_configs(&app).await.get(&id).cloned();
    Ok(crate::db::kafka::dto::KafkaMonitorStatus { running, config })
}

/// 取指標歷史（環形緩衝內全部樣本）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_metrics_history(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Vec<crate::db::kafka::dto::KafkaSample>> {
    let m = state.kafka_metrics.lock();
    Ok(m.get(&id).map(|b| b.iter().cloned().collect()).unwrap_or_default())
}

// ---- Kafka 告警 ----

#[cfg(feature = "kafka")]
pub(crate) const KAFKA_ALERTS_FILE: &str = "kafka_alerts.json";
#[cfg(feature = "kafka")]
const KAFKA_ALERT_HISTORY_FILE: &str = "kafka_alert_history.json";
#[cfg(feature = "kafka")]
const KAFKA_ALERT_HISTORY_CAP: usize = 500;

/// 取樣 tick 內評估告警規則（邊緣觸發：連續 for_ticks 次越界才觸發一次，解除即重置）。
/// `counters` 由取樣執行緒擁有，記錄各規則連續越界次數。
#[cfg(feature = "kafka")]
fn evaluate_kafka_alerts(
    app: &AppHandle,
    conn_id: &str,
    sample: &crate::db::kafka::dto::KafkaSample,
    counters: &mut HashMap<String, u32>,
) {
    use crate::db::kafka::dto::{KafkaAlertEvent, KafkaAlertRule};
    let rules: Vec<KafkaAlertRule> = {
        let state = app.state::<AppState>();
        let g = state.kafka_alert_rules.lock();
        g.iter()
            .filter(|r| r.enabled && r.connection_id == conn_id)
            .cloned()
            .collect()
    };
    for rule in rules {
        // 取本規則要比對的值。
        let value: Option<f64> = match (rule.scope.as_str(), rule.metric.as_str()) {
            ("cluster", "offline") => Some(sample.health.offline as f64),
            ("cluster", "urp") => Some(sample.health.urp as f64),
            ("group", "lag") => sample.group_lag.get(&rule.target).map(|v| *v as f64),
            ("topic", "produce_rate") => produce_rate_for(app, conn_id, &rule.target),
            _ => None,
        };
        let Some(value) = value else {
            // 樣本消失（cluster 消失 / topic 被刪 / 取樣失敗）不代表連續違規中斷：
            // 舊的連續計數要清零，否則下一次違規會用舊的 2/3 直接觸發假告警。
            if let Some(c) = counters.get_mut(&rule.id) { *c = 0; }
            continue;
        };
        let breach = match rule.op.as_str() {
            "lt" => value < rule.threshold,
            _ => value > rule.threshold,
        };
        let need = rule.for_ticks.max(1);
        let c = counters.entry(rule.id.clone()).or_insert(0);
        if breach {
            *c += 1;
            if *c == need {
                // 觸發一次。
                let target = if rule.target.is_empty() { "cluster" } else { &rule.target };
                let msg = format!(
                    "{} {} {} {} (={})",
                    target, rule.metric, rule.op, rule.threshold, value
                );
                let event = KafkaAlertEvent {
                    id: uuid::Uuid::new_v4().to_string(),
                    rule_id: rule.id.clone(),
                    connection_id: conn_id.to_string(),
                    fired_at: chrono::Local::now().timestamp_millis(),
                    message: msg.clone(),
                    value,
                };
                // OS 通知（未打包的 dev build 可能不顯示 → 另有 in-app toast 保底）。
                use tauri_plugin_notification::NotificationExt;
                let _ = app
                    .notification()
                    .builder()
                    .title(t!("Kafka 告警"))
                    .body(&msg)
                    .show();
                let _ = app.emit("kafka-alert", &event);
                // 追加歷史（read-modify-write，上限 500）。多條告警同時觸發時要序列化，
                // 否則兩個 task 讀到同一份快照，後寫的會把前一筆事件沖掉。
                let app2 = app.clone();
                let history_lock = app.state::<AppState>().kafka_alert_history_lock.clone();
                tauri::async_runtime::spawn(async move {
                    let _guard = history_lock.lock().await;
                    let mut hist: Vec<KafkaAlertEvent> = store::read_json(&app2, KAFKA_ALERT_HISTORY_FILE)
                        .await
                        .unwrap_or_default();
                    hist.push(event);
                    let len = hist.len();
                    if len > KAFKA_ALERT_HISTORY_CAP {
                        hist.drain(0..len - KAFKA_ALERT_HISTORY_CAP);
                    }
                    let _ = store::write_json(&app2, KAFKA_ALERT_HISTORY_FILE, &hist).await;
                });
            }
        } else {
            *c = 0;
        }
    }
}

/// 由環形緩衝最後兩筆樣本估算某主題的 produce rate（訊息/秒）。不足回 None。
#[cfg(feature = "kafka")]
fn produce_rate_for(app: &AppHandle, conn_id: &str, topic: &str) -> Option<f64> {
    let state = app.state::<AppState>();
    let m = state.kafka_metrics.lock();
    let buf = m.get(conn_id)?;
    if buf.len() < 2 {
        return None;
    }
    let cur = buf.back()?;
    let prev = &buf[buf.len() - 2];
    let dv = (*cur.topic_end.get(topic)? - *prev.topic_end.get(topic)?) as f64;
    let dt = ((cur.ts - prev.ts) as f64) / 1000.0;
    if dt <= 0.0 {
        return None;
    }
    Some((dv / dt).max(0.0))
}

/// 列出告警規則（可選依連線過濾）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_alert_rules_list(
    state: State<'_, AppState>,
    connection_id: Option<String>,
) -> AppResult<Vec<crate::db::kafka::dto::KafkaAlertRule>> {
    let g = state.kafka_alert_rules.lock();
    Ok(match connection_id {
        Some(id) => g.iter().filter(|r| r.connection_id == id).cloned().collect(),
        None => g.clone(),
    })
}

/// 新增 / 更新告警規則（依 id upsert）並持久化。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_alert_rule_save(
    app: AppHandle,
    state: State<'_, AppState>,
    rule: crate::db::kafka::dto::KafkaAlertRule,
) -> AppResult<()> {
    {
        let mut g = state.kafka_alert_rules.lock();
        if let Some(existing) = g.iter_mut().find(|r| r.id == rule.id) {
            *existing = rule;
        } else {
            g.push(rule);
        }
    }
    persist_alert_rules(&app, &state).await
}

/// 刪除告警規則並持久化。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_alert_rule_remove(
    app: AppHandle,
    state: State<'_, AppState>,
    rule_id: String,
) -> AppResult<()> {
    state.kafka_alert_rules.lock().retain(|r| r.id != rule_id);
    persist_alert_rules(&app, &state).await
}

#[cfg(feature = "kafka")]
async fn persist_alert_rules(app: &AppHandle, state: &AppState) -> AppResult<()> {
    let snapshot = state.kafka_alert_rules.lock().clone();
    store::write_json(app, KAFKA_ALERTS_FILE, &snapshot).await
}

/// 取告警歷史。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_alert_history(
    app: AppHandle,
) -> AppResult<Vec<crate::db::kafka::dto::KafkaAlertEvent>> {
    Ok(store::read_json(&app, KAFKA_ALERT_HISTORY_FILE).await.unwrap_or_default())
}

/// 清除告警歷史。給 conn_id 時只清該連線（面板是依連線過濾顯示的，不能清到別人的）；
/// 不給則向後相容：清全部。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_alert_history_clear(
    app: AppHandle,
    state: State<'_, AppState>,
    conn_id: Option<String>,
) -> AppResult<()> {
    use crate::db::kafka::dto::KafkaAlertEvent;
    // 與告警 append 共用同一把鎖，避免「清除」與「寫入」交錯。
    let _guard = state.kafka_alert_history_lock.lock().await;
    let history: Vec<KafkaAlertEvent> = store::read_json(&app, KAFKA_ALERT_HISTORY_FILE).await.unwrap_or_default();
    let next: Vec<KafkaAlertEvent> = match conn_id {
        Some(id) => history.into_iter().filter(|e| e.connection_id != id).collect(),
        None => Vec::new(),
    };
    store::write_json(&app, KAFKA_ALERT_HISTORY_FILE, &next).await
}

/// 送出測試通知（供前端「測試通知」按鈕驗證 OS 通知是否可用）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_alert_test(app: AppHandle, message: String) -> AppResult<()> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(t!("Kafka 告警"))
        .body(&message)
        .show()
        .map_err(|e| AppError::Query(e.to_string()))?;
    Ok(())
}

/// Schema Registry：subjects 清單。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_subjects(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Vec<KafkaSchemaSubject>> {
    state.manager.kafka_driver(&id)?.schema_subjects().await
}

/// Schema Registry：取某 subject 指定版本（version <= 0 為 latest）的 schema。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema(
    state: State<'_, AppState>,
    id: String,
    subject: String,
    version: i32,
) -> AppResult<KafkaSchema> {
    state
        .manager
        .kafka_driver(&id)?
        .get_schema(&subject, version)
        .await
}

/// SR：註冊新 schema 版本。回傳 schema id。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_register(
    state: State<'_, AppState>,
    id: String,
    subject: String,
    schema: String,
    schema_type: String,
) -> AppResult<i32> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.schema_register(&subject, &schema, &schema_type).await
}

/// SR：檢查相容性。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_compat_check(
    state: State<'_, AppState>,
    id: String,
    subject: String,
    schema: String,
    schema_type: String,
) -> AppResult<crate::db::kafka::dto::KafkaCompatCheck> {
    let (compatible, messages) = state
        .manager
        .kafka_driver(&id)?
        .schema_compat_check(&subject, &schema, &schema_type)
        .await?;
    Ok(crate::db::kafka::dto::KafkaCompatCheck { compatible, messages })
}

/// SR：取相容性層級（subject 為 None 取全域）。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_compat_get(
    state: State<'_, AppState>,
    id: String,
    subject: Option<String>,
) -> AppResult<crate::db::kafka::dto::KafkaCompatibility> {
    let (level, inherited) = state
        .manager
        .kafka_driver(&id)?
        .schema_compat_get(subject.as_deref())
        .await?;
    Ok(crate::db::kafka::dto::KafkaCompatibility { level, inherited })
}

/// SR：設定相容性層級。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_compat_set(
    state: State<'_, AppState>,
    id: String,
    subject: Option<String>,
    level: String,
) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.schema_compat_set(subject.as_deref(), &level).await
}

/// SR：軟刪除 subject。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_delete_subject(
    state: State<'_, AppState>,
    id: String,
    subject: String,
) -> AppResult<Vec<i32>> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.schema_delete_subject(&subject).await
}

/// SR：軟刪除某版本。
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_schema_delete_version(
    state: State<'_, AppState>,
    id: String,
    subject: String,
    version: i32,
) -> AppResult<i32> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.schema_delete_version(&subject, version).await
}

// ---- Kafka Connect ----
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_list(state: State<'_, AppState>, id: String) -> AppResult<Vec<crate::db::kafka::dto::KafkaConnector>> {
    state.manager.kafka_driver(&id)?.connect_list().await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_config(state: State<'_, AppState>, id: String, name: String) -> AppResult<serde_json::Value> {
    state.manager.kafka_driver(&id)?.connect_config(&name).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_pause(state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.connect_pause(&name).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_resume(state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.connect_resume(&name).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_restart(state: State<'_, AppState>, id: String, name: String, include_tasks: bool, only_failed: bool) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.connect_restart(&name, include_tasks, only_failed).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_restart_task(state: State<'_, AppState>, id: String, name: String, task: i32) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.connect_restart_task(&name, task).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_delete(state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.connect_delete(&name).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_put_config(state: State<'_, AppState>, id: String, name: String, config: serde_json::Value) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.connect_put_config(&name, config).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_plugins(state: State<'_, AppState>, id: String) -> AppResult<Vec<crate::db::kafka::dto::KafkaConnectPlugin>> {
    state.manager.kafka_driver(&id)?.connect_plugins().await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_connect_validate(state: State<'_, AppState>, id: String, class: String, config: serde_json::Value) -> AppResult<crate::db::kafka::dto::KafkaConnectValidation> {
    state.manager.kafka_driver(&id)?.connect_validate(&class, config).await
}

// ---- Kafka ACL ----
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_acls_list(state: State<'_, AppState>, id: String, filter: crate::db::kafka::dto::KafkaAclBinding) -> AppResult<Vec<crate::db::kafka::dto::KafkaAclBinding>> {
    state.manager.kafka_driver(&id)?.acls_list(filter).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_acls_create(state: State<'_, AppState>, id: String, bindings: Vec<crate::db::kafka::dto::KafkaAclBinding>) -> AppResult<Vec<crate::db::kafka::dto::KafkaAclBinding>> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.acls_create(bindings).await
}
#[cfg(feature = "kafka")]
#[tauri::command]
pub async fn kafka_acls_delete(state: State<'_, AppState>, id: String, filter: crate::db::kafka::dto::KafkaAclBinding) -> AppResult<Vec<crate::db::kafka::dto::KafkaAclBinding>> {
    ensure_conn_writable(&state, &id)?;
    state.manager.kafka_driver(&id)?.acls_delete(filter).await
}

// ===================== Elasticsearch / OpenSearch（一等公民；elastic feature）=====================

/// 叢集健康總覽（含偵測到的 flavor / version）。
#[cfg(feature = "elastic")]
#[tauri::command]
pub async fn es_cluster_health(state: State<'_, AppState>, id: String) -> AppResult<EsClusterHealth> {
    state.manager.elastic_driver(&id)?.cluster_health().await
}

/// 索引清單（_cat/indices）。
#[cfg(feature = "elastic")]
#[tauri::command]
pub async fn es_indices(state: State<'_, AppState>, id: String) -> AppResult<Vec<EsIndexInfo>> {
    state.manager.elastic_driver(&id)?.indices().await
}

/// 節點清單（_cat/nodes）。
#[cfg(feature = "elastic")]
#[tauri::command]
pub async fn es_nodes(state: State<'_, AppState>, id: String) -> AppResult<Vec<EsNodeInfo>> {
    state.manager.elastic_driver(&id)?.nodes().await
}

/// 某索引的 mapping 原文（pretty JSON）。
#[cfg(feature = "elastic")]
#[tauri::command]
pub async fn es_mapping(state: State<'_, AppState>, id: String, index: String) -> AppResult<String> {
    state.manager.elastic_driver(&id)?.mapping(&index).await
}

/// 索引 pattern → Kibana data view id（產生 Discover 連結用）。
///
/// 只回 id，網址由前端的 kibanaUrl.ts 組：rison 編碼與 DSL → Discover state 的映射是
/// 純字串處理，放前端才好寫單元測試；後端只負責這段做不到的部分（跨網域打 Kibana API）。
#[cfg(feature = "elastic")]
#[tauri::command]
pub async fn es_data_view_id(
    state: State<'_, AppState>,
    id: String,
    index: String,
) -> AppResult<String> {
    state.manager.elastic_driver(&id)?.kibana_data_view_id(&index).await
}

/// 刪除索引（破壞性）。
#[cfg(feature = "elastic")]
#[tauri::command]
pub async fn es_delete_index(state: State<'_, AppState>, id: String, index: String) -> AppResult<()> {
    state.manager.elastic_driver(&id)?.delete_index(&index).await
}

// ===================== RabbitMQ（一等公民；rabbitmq feature）=====================

/// 叢集總覽（Management /api/overview）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_overview(state: State<'_, AppState>, id: String) -> AppResult<RabbitOverview> {
    state.manager.rabbitmq_driver(&id)?.overview().await
}

/// 佇列清單（Management）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_queues(state: State<'_, AppState>, id: String) -> AppResult<Vec<RabbitQueue>> {
    state.manager.rabbitmq_driver(&id)?.queues().await
}

/// 交換器清單（Management）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_exchanges(state: State<'_, AppState>, id: String) -> AppResult<Vec<RabbitExchange>> {
    state.manager.rabbitmq_driver(&id)?.exchanges().await
}

/// 單一佇列詳情（Management）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_queue_detail(state: State<'_, AppState>, id: String, queue: String) -> AppResult<RabbitQueue> {
    state.manager.rabbitmq_driver(&id)?.queue_detail(&queue).await
}

/// 非破壞性預覽訊息（basic.get + requeue）。stream 佇列不支援。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_peek(state: State<'_, AppState>, id: String, queue: String, count: u32, requeue: bool) -> AppResult<Vec<RabbitMessage>> {
    // basic.get 的 requeue=false 等於取出並永久刪除訊息；唯讀連線一律強制重新入列。
    // 前端已強制，這裡再擋一層（IPC 直接呼叫也有效）。
    let requeue = requeue || state.readonly_conns.lock().contains(&id);
    state.manager.rabbitmq_driver(&id)?.peek(&queue, count, requeue).await
}

/// 發布訊息（publisher confirm）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_publish(state: State<'_, AppState>, id: String, exchange: String, routing_key: String, payload: String, persistent: bool) -> AppResult<RabbitPublishResult> {
    ensure_conn_writable(&state, &id)?;
    state.manager.rabbitmq_driver(&id)?.publish(&exchange, &routing_key, &payload, persistent).await
}

/// 清空佇列（Management，破壞性）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_purge(state: State<'_, AppState>, id: String, queue: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.rabbitmq_driver(&id)?.purge(&queue).await
}

/// 刪除佇列（破壞性）。
#[cfg(feature = "rabbitmq")]
#[tauri::command]
pub async fn rabbitmq_delete_queue(state: State<'_, AppState>, id: String, queue: String) -> AppResult<()> {
    ensure_conn_writable(&state, &id)?;
    state.manager.rabbitmq_driver(&id)?.delete_queue(&queue).await
}
