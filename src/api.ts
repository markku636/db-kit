import { invoke, Channel } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  SshSessionsFile, SshSession, SshFolder, SshPlacement, SshTargetRef, SshConnInfo, SshHostKeyDecision,
  SshHostKeyPrompt, SshAuthPrompt, SshTermExit, SshConnClosed, SftpEntry, SftpOnConflict, SftpOpenInfo, SftpProgress, SftpText,
  SshKeyInspect, SshKeySource, SshStoredKey, SshKeyImportOutcome, SshKeyGenAlgorithm, SshCertInfo,
  SshHostImportKind, SshImportScan,
} from "./sshTypes";
import type { SshOpLogConfig, SshOpLogInfo, SshOpPage, SshOpQuery } from "./sshOpLog";
import type {
  DockerOverview, DockerDiskUsage, DockerPruneResult, DockerPruneTarget, DockerContainer, DockerContainerDetail,
  DockerContainerAction, DockerStats, DockerTop, DockerImage, DockerImageDetail, DockerPullProgress, DockerVolume,
  DockerNetwork, DockerStreamEnd,
} from "./dockerTypes";
import type {
  BinDiff, CmpFetched, CmpStat, CmpText, ContentPair, ContentResult, FcmpProgress, FolderDiff, FolderOpts, SideSpec,
  SyncOp, SyncReport,
} from "./compareTypes";
import type {
  RegistryInfo, RegistryManifest, HarborOverview, HarborProject, HarborRepository, HarborArtifactPage, HarborVulnReport,
} from "./registryTypes";
import type {
  K8sApiResource, K8sApplyResult, K8sEnvVar, K8sEvent, K8sForwardInfo, K8sKubeconfigInfo, K8sLogOptions, K8sNodeMetrics,
  K8sObject, K8sOverview, K8sPodMetrics, K8sResRef, K8sStreamEnd, K8sTable,
} from "./k8sTypes";
import type {
  RdSessionsFile, RdSession, RdFolder, RdPlacement, RdTargetRef, RdConnInfo, RdCertDecision, RdCertPrompt, LocalListing,
  RdAuthPrompt, RdAuthAnswer, RdConnClosed,
} from "./rdTypes";
import { mssqlNeedsCredentials } from "./mssqlAuth";
import { prefixedErrorForConn, pubSubErrorForConn } from "./pubSubFormat";

export type DbKind = "mysql" | "mariadb" | "postgres" | "mongo" | "redis" | "sqlite" | "mssql" | "oracle" | "kafka" | "elastic" | "rabbitmq" | "docker" | "registry" | "harbor" | "kubernetes" | "external";

/** 本機可用的 shell（後端掃 PATH / 常見安裝目錄 / 環境變數後回傳）。 */
export interface LocalShellInfo {
  id: string;
  label: string;
  path: string;
  /** powershell / cmd / git-bash / bash / zsh / fish / sh / other */
  kind: string;
}

export interface LocalShellList {
  default_id: string;
  shells: LocalShellInfo[];
}

export type SshAuthMethod = "password" | "key";

/**
 * 這份 App 的安裝方式（自動更新下載對應的安裝檔）：Windows 的 NSIS（目前使用者）/ MSI（Program Files）、
 * Linux 的 AppImage / .deb / .rpm、macOS 的 .app。
 */
export type UpdateInstallKind = "nsis" | "msi" | "portable" | "appimage" | "deb" | "rpm" | "macos";
/** 能自動安裝更新時怎麼裝；password = 安裝時系統會要求輸入系統管理員密碼（.deb / .rpm 沒有免密碼規則時）。 */
export interface UpdateSupport {
  kind: UpdateInstallKind;
  password: boolean;
}
/** 下載安裝檔的進度（total 0 = 不知道大小）。installing = 下載完、正在安裝（要密碼時系統這時會跳出輸入密碼的視窗）。 */
export interface UpdateProgress {
  downloaded: number;
  total: number;
  installing?: boolean;
}

/**
 * Windows 免安裝版的「使用者變數」（HKCU\Environment）現況。
 * `userEnvSupport()` 回 null = 這份不是 Windows 免安裝版，設定對話框整段不顯示（見 commands/winenv.rs）。
 */
export interface UserEnvSupport {
  /** 免安裝版的資料夾（執行檔所在目錄），也就是「加進 PATH」會加的那個路徑。 */
  app_dir: string;
  /** 資料夾裡有 dbk.exe。 */
  has_dbk: boolean;
  /** app_dir 已經在使用者 PATH 裡。 */
  on_user_path: boolean;
  /** app_dir 已經在系統 PATH 裡（管理員設的，App 不會去動）。 */
  on_machine_path: boolean;
}
/** 一筆使用者變數；expand = REG_EXPAND_SZ（值裡的 %VAR% 由系統展開）。 */
export interface UserEnvVar {
  name: string;
  value: string;
  expand: boolean;
}

export interface ConnectionConfig {
  id: string;
  name: string;
  kind: DbKind;
  host: string;
  port: number;
  username: string;
  password: string;
  database?: string | null;
  max_connections?: number;
  // SSH Tunnel（可選；SQLite 不適用）。密碼 / passphrase 存於 keychain，載入時為空字串。
  ssh_enabled?: boolean;
  ssh_host?: string;
  ssh_port?: number;
  ssh_username?: string;
  ssh_auth_method?: SshAuthMethod;
  ssh_password?: string;
  ssh_private_key_path?: string;
  ssh_passphrase?: string;
  // 外部 gateway 驅動（kind === "external"）
  options?: Record<string, string>;
  otp_secret?: string;
  // 所屬側欄群組（ConnGroup.id）；null / 未設 = 未分組。
  // 唯讀欄位：由後端讀出，改動只能透過 api.saveConnectionLayout（saveConnection 不會動它）。
  group_id?: string | null;
}

/// 側欄連線群組。id 穩定不變（重新命名不影響歸屬）。
export interface ConnGroup {
  id: string;
  name: string;
  /** 群組屬於哪個連線種類（側欄「種類 > 群組」）。舊版存檔沒有，載入後由 splitGroupsByKind 補上。 */
  kind?: DbKind;
}

/// 側欄排版中一筆連線的擺放位置。
export interface ConnPlacement {
  id: string;
  group_id: string | null;
}

export interface QueryResult {
  columns: string[];
  rows: (string | null)[][];
  rows_affected: number;
  /// 後端已達 row cap 截斷：實際符合列數 ≥ rows.length（顯示「已截斷」而非誤報總數）。
  truncated?: boolean;
}

export interface PoolStatus {
  size: number;
  idle: number;
  in_use: number;
}

export interface TableInfo {
  name: string;
  kind: string; // "table" | "view"
}

export interface ColumnInfo {
  name: string;
  data_type: string;
  nullable: boolean;
  key: string;
  default: string | null;
  extra: string;
  comment?: string;
}

export interface IndexInfo {
  name: string;
  columns: string[];
  unique: boolean;
  primary: boolean;
}

export interface RoutineInfo {
  name: string;
  routine_type: string; // "procedure" | "function" | "trigger"；SQL Server 的 TVF 為 "table_function"
  parent: string | null; // 觸發器所屬資料表
  signature: string | null; // PG 函式 / 程序引數型別簽章（重載消歧用）
  modified?: string | null; // 最後修改時間（MySQL）
  deterministic?: boolean | null; // 具決定性（MySQL 函式）
  comment?: string | null; // 註解（MySQL）
}

export interface ForeignKeyInfo {
  name: string;
  column: string;
  ref_table: string;
  ref_column: string;
}

export interface PagedData {
  columns: string[];
  rows: (string | null)[][];
  total_rows: number;
  /** 已達後端安全上限提前停止掃描：total_rows 只是已收集筆數，實際更多（Redis 網格 100k）。 */
  truncated?: boolean;
  page: number;
  page_size: number;
  primary_key: string[];
  // 每列主鍵的精確定位值（Mongo：_id 的 canonical extended JSON）；其他 driver 為空。
  row_ids?: string[];
}

export interface CellEdit {
  column: string;
  new_value: string | null;
  pk_columns: string[];
  pk_values: (string | null)[];
}

export type SortDir = "asc" | "desc";

export interface Filter {
  column: string;
  op: string; // "=", "!=", ">", ">=", "<", "<=", "like", "is_null", "is_not_null"
  value?: string | null;
}

export interface Sort {
  column: string;
  dir: SortDir;
}

export interface DataQuery {
  page: number;
  page_size: number;
  filters: Filter[];
  sorts: Sort[];
  match_any?: boolean; // false = AND（預設）、true = OR
  count?: boolean;     // 是否計算總列數；純翻頁時可設 false 沿用前次快取（缺省 true）
}

export type ExportFormat = "csv" | "tsv" | "json" | "sql" | "markdown" | "xlsx";

export interface ExportOptions {
  format: ExportFormat;
  include_header?: boolean;
  delimiter?: string | null;
  null_text?: string | null;
  sql_table?: string | null;
  /** SQL 匯出方言；未指定沿用 MySQL（向後相容）。 */
  sql_dialect?: string | null;
  all_rows?: boolean;
  bom?: boolean;
}

export interface ExportResult {
  path: string;
  rows: number;
  bytes: number;
  format: string;
}

// 多結果集匯出（「全部匯出」）的單組 payload：sql 為產生該結果集的原語句（分節標題 / JSON 附帶）。
export interface ResultSetPayload {
  sql?: string | null;
  columns: string[];
  rows: (string | null)[][];
}

export interface ImportOptions {
  delimiter?: string | null;
  has_header?: boolean;
  empty_as_null?: boolean;
  columns?: string[] | null;
  stop_on_error?: boolean;
  trim?: boolean; // 去除每格前後空白
}

export interface ImportResult {
  imported: number;
  failed: number;
  errors: string[];
}

// 匯入預覽：檔案的欄名 + 前幾列 + 總列數（供匯入前檢視 / 對應欄位）。
export interface ImportPreview {
  columns: string[];
  rows: string[][];
  total_rows: number;
}

// 資料傳輸（Data Transfer）：把來源表資料複製到目標表（可跨連線 / 跨庫）。
export interface TransferOptions {
  stop_on_error?: boolean;
  create_table?: boolean; // 目標表不存在時沿用來源 DDL 自動建立（限同種類）
}
export interface TransferResult {
  transferred: number;
  failed: number;
  columns: string[];          // 實際傳輸的欄位（來源 ∩ 目標）
  skipped_columns: string[];  // 來源有、目標無 → 略過
  created: boolean;           // 本次是否自動建立了目標表
  errors: string[];
}

// ---- 結構 / 資料比對（後端 compare/）：型別 1:1 鏡射 Rust DTO（snake_case）----
export interface TableSchema {
  name: string;
  kind: string; // "table" | "view"
  columns: ColumnInfo[];
  indexes: IndexInfo[];
  foreign_keys: ForeignKeyInfo[];
  ddl: string | null;
  ddl_synthesized: boolean; // PG / MSSQL 的表 DDL 由 catalog 合成，不含索引 / 外鍵
  warnings: string[];
}
export interface RoutineSchema { info: RoutineInfo; definition: string | null }
export interface DbSchema {
  kind: DbKind;
  database: string;
  captured_at_ms: number;
  label: string;
  tables: TableSchema[];
  views: TableSchema[];
  routines: RoutineSchema[];
  warnings: string[];
}
export interface CaptureOptions {
  include_ddl?: boolean;
  include_routines?: boolean;
  include_views?: boolean;
  tables?: string[] | null;
}
export interface DiffOptions {
  ignore_case?: boolean;
  ignore_comments?: boolean;
  ignore_defaults?: boolean;
  match_by_content?: boolean;
}
export type ColumnAttr = "data_type" | "nullable" | "default" | "extra" | "comment";
export interface ColumnChange { name: string; src: ColumnInfo; dst: ColumnInfo; attrs: ColumnAttr[] }
export interface IndexChange { name: string; src: IndexInfo; dst: IndexInfo; renamed: boolean }
export interface ForeignKeyDef { name: string; columns: string[]; ref_table: string; ref_columns: string[] }
export interface FkChange { name: string; src: ForeignKeyDef; dst: ForeignKeyDef; renamed: boolean }
export interface TableDiff {
  name: string;
  columns_added: ColumnInfo[];
  columns_removed: ColumnInfo[];
  columns_changed: ColumnChange[];
  indexes_added: IndexInfo[];
  indexes_removed: IndexInfo[];
  indexes_changed: IndexChange[];
  fks_added: ForeignKeyDef[];
  fks_removed: ForeignKeyDef[];
  fks_changed: FkChange[];
  ddl_differs: boolean;
}
export interface TextChange { name: string; routine_type: string | null; src: string | null; dst: string | null }
export interface DiffSummary {
  tables_added: number; tables_removed: number; tables_changed: number;
  views_added: number; views_removed: number; views_changed: number;
  routines_added: number; routines_removed: number; routines_changed: number;
  total: number;
}
export interface SchemaDiff {
  src_kind: DbKind;
  dst_kind: DbKind;
  src_db: string;
  dst_db: string;
  cross_engine: boolean;
  tables_added: string[];
  tables_removed: string[];
  tables_changed: TableDiff[];
  tables_identical: string[];
  views_added: string[];
  views_removed: string[];
  views_changed: TextChange[];
  routines_added: TextChange[];
  routines_removed: TextChange[];
  routines_changed: TextChange[];
  summary: DiffSummary;
}
// 前端把資料同步 DML 也包成同一種語句物件（insert / update / delete 為前端自加的種類）。
export type SyncKind =
  | "create_table" | "drop_table" | "add_column" | "alter_column" | "drop_column"
  | "create_index" | "drop_index" | "add_foreign_key" | "drop_foreign_key"
  | "create_view" | "drop_view" | "create_routine" | "drop_routine" | "comment" | "rename_column"
  | "insert" | "update" | "delete";
export interface SyncStatement { sql: string; kind: SyncKind; object: string; destructive: boolean; note: string | null }
export interface SyncScript {
  target_kind: DbKind;
  target_db: string;
  statements: SyncStatement[];
  destructive_count: number;
  skipped: string[];
}
export interface SyncOptions {
  include_drops?: boolean;
  include_indexes?: boolean;
  include_fks?: boolean;
  include_views?: boolean;
  include_routines?: boolean;
  /** 一刪一增、型別相同且配對唯一 → RENAME COLUMN（推測，預設關）。 */
  detect_renames?: boolean;
}
export interface SnapshotInfo { path: string; bytes: number; tables: number; views: number; routines: number; captured_at_ms: number }
export interface CompareProgress {
  run_id: string;
  phase: "capture" | "precheck" | "scan" | "apply" | string;
  table: string;
  table_index: number;
  table_count: number;
  src_rows: number;
  dst_rows: number;
  inserts: number;
  updates: number;
  deletes: number;
  applied: number;
  elapsed_ms: number;
}
export interface CompareTableRef { conn_id: string; database: string; table: string }
export interface CompareDbRef { conn_id: string; database: string }
export type DataRunMode = "report" | "sql" | "apply";
export type DataStrategy = "auto" | "merge_join" | "hash_diff";
export interface DataCompareOptions {
  mode?: DataRunMode;
  strategy?: DataStrategy;
  include_deletes?: boolean;
  sample_cap?: number;
  max_rows?: number;
  ignore_columns?: string[];
  ignore_trailing_spaces?: boolean;
  null_equals_empty?: boolean | null;
  batch_size?: number;
  stop_on_error?: boolean;
  allow_prod_target?: boolean;
}
export type TruncReason = "max_rows" | "pk_order_mismatch" | "duplicate_key" | "cancelled" | "sql_too_large";
export interface DataDiffSummary {
  inserts: number;
  updates: number;
  deletes: number;
  compared_rows: number;
  src_rows: number;
  dst_rows: number;
  strategy_used: string;
  truncated_reason: TruncReason | null;
  deletes_suppressed: boolean;
  cancelled: boolean;
  elapsed_ms: number;
  warnings: string[];
}
export interface UpdateSample { src: (string | null)[]; dst: (string | null)[]; changed: string[] }
export interface DiffSamples { inserts: (string | null)[][]; updates: UpdateSample[]; deletes: (string | null)[][] }
export interface DataApplyResult { applied: number; failed: number; batches: number; transactional: boolean; errors: string[] }
export interface DataDiffReport {
  src: string;
  dst: string;
  pk: string[];
  columns: string[];
  skipped_src_columns: string[];
  skipped_dst_columns: string[];
  summary: DataDiffSummary;
  samples: DiffSamples;
  sql: string | null;
  apply: DataApplyResult | null;
}
export type CompareTableStatus = "compared" | "skipped" | "failed";
export interface PrecheckResult {
  src_count: number; dst_count: number;
  src_min: string | null; src_max: string | null;
  dst_min: string | null; dst_max: string | null;
  likely_identical: boolean;
}
export interface TableDiffEntry {
  table: string;
  status: CompareTableStatus;
  reason: string | null;
  precheck: PrecheckResult | null;
  report: DataDiffReport | null;
}
export interface DbCompareOptions extends DataCompareOptions {
  tables?: string[] | null;
  precheck?: boolean;
  precheck_only?: boolean;
}
export interface DataDiffDbReport {
  tables: TableDiffEntry[];
  totals: DataDiffSummary;
  only_in_src: string[];
  only_in_dst: string[];
  cancelled: boolean;
}

export interface ColumnStats {
  total: number;
  non_null: number;
  distinct: number;
  min: string | null;
  max: string | null;
  // ---- Mongo 專用（SQL 種類為 0 / 空陣列；前端以 types.length 判斷是否為 Mongo 統計）----
  missing: number;
  null_count: number;
  types: [string, number][];
  top_values: [string, number][];
  distinct_capped: boolean;
  sampled: number;
}

// ---- MongoDB 專屬 DTO（監控 / 進階索引 / validation）----
export interface MongoIndexStat { name: string; ops: number; since: string; host: string }
export interface MongoIndexOptions {
  unique?: boolean;
  sparse?: boolean;
  hidden?: boolean;
  expire_after_secs?: number | null;
  partial_filter_json?: string | null;
}
export interface MongoValidation { validator_json: string; level: string; action: string }
export interface MongoOp {
  opid: string; op: string; ns: string; secs_running: number;
  client: string; desc: string; command_json: string;
  active: boolean; waiting_for_lock: boolean;
}
export interface MongoProfile { level: number; slow_ms: number }
export interface MongoSlowQuery {
  ts: string; op: string; ns: string; millis: number; plan_summary: string;
  keys_examined: number; docs_examined: number; nreturned: number; command_json: string;
}

// DDL 結構編輯（與後端 serde tag="op" 對齊）
export type AlterOp =
  | { op: "add_column"; name: string; data_type: string; nullable: boolean; default?: string | null }
  | { op: "drop_column"; name: string }
  | { op: "rename_column"; old: string; new: string }
  | { op: "modify_column"; name: string; data_type: string; nullable: boolean }
  | { op: "set_default"; name: string; default?: string | null };

// SQL 自動完成：整庫每張表的欄名（schema_columns 一次載回，供批次補全）。
export interface TableColumns { table: string; columns: string[] }

// 結構快取：落地磁碟的整庫快照，讓自動完成開檔即用、離線可用、看得到「上次更新」。
export interface CachedSchema {
  database: string;
  /** Unix epoch 毫秒；0 表示無時間資訊（UI 一律當成已過期）。 */
  updated_at_ms: number;
  tables: TableColumns[];
}
export interface SchemaCacheStat {
  conn_id: string;
  databases: number;
  tables: number;
  bytes: number;
  updated_at_ms: number;
}
export interface SchemaCacheSummary { dir: string; entries: SchemaCacheStat[] }

// 啟動鎖定（app-lock 閘門）。密碼與生物辨識互相獨立，任一為真即進入鎖定狀態。
export interface AppLockStatus {
  /** 已設定啟動密碼。 */
  password: boolean;
  /** 已啟用生物辨識解鎖。 */
  biometric: boolean;
  /** 閒置自動重新鎖定的分鐘數；0 = 關閉。 */
  auto_lock_minutes: number;
}
/** 生物辨識可用性。`reason` 是穩定的機器可讀字串，文案（含四語系譯文）由前端負責。 */
export interface BiometricStatus {
  available: boolean;
  kind: "windows_hello" | "touch_id" | "none";
  reason:
    | "available"
    | "no_device"
    | "not_enrolled"
    | "disabled_by_policy"
    | "device_busy"
    | "unsupported_platform";
}

// ER 圖模型
export interface ErColumn { name: string; data_type: string; pk: boolean; fk: boolean }
export interface ErTable { name: string; columns: ErColumn[] }
export interface ErRelation { from_table: string; from_column: string; to_table: string; to_column: string }
export interface ErModel { tables: ErTable[]; relations: ErRelation[] }

export interface RowInsert {
  columns: string[];
  values: (string | null)[];
}

export interface RowDelete {
  pk_columns: string[];
  pk_values: (string | null)[];
}

export interface KeyDetail {
  key: string;
  type_: string;
  ttl: number;
  entries: string[];
  fields: string[];
  scores: number[];
}

// Redis 鍵結構編輯（與後端 serde tag="action" 對齊）
export type KeyEdit =
  | { action: "list_set"; index: number; value: string }
  | { action: "list_push"; value: string; front: boolean }
  | { action: "list_remove"; value: string; count: number }
  | { action: "list_remove_at"; index: number }
  | { action: "set_add"; member: string }
  | { action: "set_remove"; member: string }
  | { action: "set_rename"; from: string; to: string }
  | { action: "zset_add"; member: string; score: number }
  | { action: "zset_remove"; member: string }
  | { action: "hash_set"; field: string; value: string }
  | { action: "hash_remove"; field: string }
  | { action: "rename"; new_key: string }
  | { action: "stream_add"; fields: [string, string][] }
  | { action: "stream_delete"; id: string };

// Redis 伺服器狀態（INFO 解析後的分區）；items 為 [欄位, 值] 二元陣列。
export interface ServerInfoSection {
  name: string;
  items: [string, string][];
}

// Redis 鍵名清單（供鍵樹建構）。truncated 表示達上限、可能仍有更多鍵。
export interface RedisKeys {
  keys: string[];
  truncated: boolean;
}

// 大型集合鍵的分頁讀取結果（hash/set/zset 游標式；list LRANGE 視窗）。
// cursor === 0 表示已掃描完成；total 為集合總長（-1 表未知）。
export interface KeyPage {
  type_: string;
  ttl: number;
  total: number;
  cursor: number;
  fields: string[];
  members: string[];
  scores: number[];
  value_bytes: number; // string：值總位元組數（STRLEN）；非 string 為 -1
  truncated: boolean;  // string：members[0] 僅為前段預覽（值過大且未要求完整載入）
  /** 本頁含非 UTF-8 的二進位內容，已以 \xHH 跳脫顯示；顯示字串不是原始位元組，不可拿來寫回。 */
  binary?: boolean;
  /** stream：下一頁從這個 ID 之後讀；null / 缺 = 已到底。 */
  next_id?: string | null;
  /** stream：消費者群組（只有第一頁帶）。 */
  groups?: StreamGroup[];
  /** 鍵佔用的記憶體位元組（MEMORY USAGE；只有第一頁帶，取不到為 -1）。 */
  memory_bytes?: number;
  /** 內部編碼（OBJECT ENCODING，如 listpack / hashtable；只有第一頁帶）。 */
  encoding?: string;
}

// Redis stream 的消費者群組（XINFO GROUPS）。
export interface StreamGroup {
  name: string;
  consumers: number;
  pending: number;          // 已投遞、尚未 XACK
  last_delivered_id: string;
  lag: number | null;       // 尚未投遞的項目數（Redis 7+；舊版 null）
}

// SLOWLOG 單筆。
export interface SlowLogEntry {
  id: number;
  time: number;        // Unix 秒
  duration_us: number; // 微秒
  command: string;
  client: string;
  client_name: string;
}

// CLIENT LIST 單筆。
export interface ClientInfo {
  id: string;
  addr: string;
  name: string;
  age: string;
  idle: string;
  db: string;
  cmd: string;
  flags: string;
}

// 大鍵掃描單筆。
export interface BigKey {
  key: string;
  type_: string;
  bytes: number; // -1 表伺服器未回 MEMORY USAGE
  ttl: number;
}

// Pub/Sub 推播訊息（後端事件 `redis-pubsub` 的 payload）。
export interface PubSubMessage {
  conn_id: string;
  channel: string;
  pattern: string | null;
  payload: string;
}

// 訂閱後端推播的 Pub/Sub 訊息（僅回呼符合 connId 的訊息）。回傳取消監聽函式。
export function onRedisPubSub(connId: string, cb: (m: PubSubMessage) => void): Promise<UnlistenFn> {
  return listen<PubSubMessage>("redis-pubsub", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}

// 訂閱 Pub/Sub 背景任務錯誤（payload 為 "{connId}: 訊息"）。只回呼屬於這條連線的錯誤。
export function onRedisPubSubError(connId: string, cb: (msg: string) => void): Promise<UnlistenFn> {
  return listen<string>("redis-pubsub-error", (e) => {
    const msg = pubSubErrorForConn(e.payload, connId);
    if (msg != null) cb(msg);
  });
}

// ---- Redis MONITOR（即時指令監視，仿 ARDM）----
export interface RedisMonitorLine {
  conn_id: string;
  line: string;
}

export function onRedisMonitor(connId: string, cb: (line: string) => void): Promise<UnlistenFn> {
  return listen<RedisMonitorLine>("redis-monitor", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload.line);
  });
}

export function onRedisMonitorError(connId: string, cb: (msg: string) => void): Promise<UnlistenFn> {
  return listen<string>("redis-monitor-error", (e) => {
    const msg = pubSubErrorForConn(e.payload, connId);
    if (msg != null) cb(msg);
  });
}

/** 背景監視任務結束（伺服器斷線 / 主動停止）：前端據此把「監視中」改回未啟動。 */
export function onRedisMonitorEnded(connId: string, cb: () => void): Promise<UnlistenFn> {
  return listen<string>("redis-monitor-ended", (e) => {
    if (e.payload === connId) cb();
  });
}

// ---- SSH 終端機 / SFTP 事件（DTO 見 sshTypes.ts）----
// 連線期間的 host key / 認證提問：conn_id 由前端在 sshConnect 前就產好，所以 invoke 還沒回來就能對上。
export function onSshHostKeyPrompt(connId: string, cb: (p: SshHostKeyPrompt) => void): Promise<UnlistenFn> {
  return listen<SshHostKeyPrompt>("ssh-hostkey-prompt", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
export function onSshAuthPrompt(connId: string, cb: (p: SshAuthPrompt) => void): Promise<UnlistenFn> {
  return listen<SshAuthPrompt>("ssh-auth-prompt", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
// 本機 shell 結束（exit / close）。輸出本身走 Channel，不走事件。
export function onLocalTermExit(termId: string, cb: (p: SshTermExit) => void): Promise<UnlistenFn> {
  return listen<SshTermExit>("local-term-exit", (e) => {
    if (e.payload.term_id === termId) cb(e.payload);
  });
}
// 終端 shell 結束（exit / 被踢）與整條連線關閉（keepalive 逾時、對方斷線）。輸出本身走 Channel，不走事件。
export function onSshTermExit(termId: string, cb: (p: SshTermExit) => void): Promise<UnlistenFn> {
  return listen<SshTermExit>("ssh-term-exit", (e) => {
    if (e.payload.term_id === termId) cb(e.payload);
  });
}
export function onSshConnClosed(connId: string, cb: (p: SshConnClosed) => void): Promise<UnlistenFn> {
  return listen<SshConnClosed>("ssh-conn-closed", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
// SFTP 傳輸進度：全域一個監聽，由呼叫端依 transfer_id 分派（同時可能有多個上下傳）。
export function onSftpProgress(cb: (p: SftpProgress) => void): Promise<UnlistenFn> {
  return listen<SftpProgress>("ssh-sftp-progress", (e) => cb(e.payload));
}
// 比對工作（掃描 / 內容比對 / 同步）的進度：只轉給同一個 jobId。
export function onFcmpProgress(jobId: string, cb: (p: FcmpProgress) => void): Promise<UnlistenFn> {
  return listen<FcmpProgress>("fcmp-progress", (e) => {
    if (e.payload.job_id === jobId) cb(e.payload);
  });
}

// ---- 遠端桌面（RDP / VNC）事件（DTO 見 rdTypes.ts）----
// 憑證 / 帳密提問：conn_id 同 SSH，由前端在 rdConnect 前就產好。經 SSH 主機連線時，SSH 那段的提問
// 仍走 onSshHostKeyPrompt / onSshAuthPrompt（conn_id 相同）。
export function onRdCertPrompt(connId: string, cb: (p: RdCertPrompt) => void): Promise<UnlistenFn> {
  return listen<RdCertPrompt>("rd-cert-prompt", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
export function onRdAuthPrompt(connId: string, cb: (p: RdAuthPrompt) => void): Promise<UnlistenFn> {
  return listen<RdAuthPrompt>("rd-auth-prompt", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
/** 後端鍵盤 hook 攔到的系統鍵（只有全螢幕、且 rdKeyboardGrab 指到這條連線時才會來）。 */
export function onRdGrabKey(connId: string, cb: (p: { conn_id: string; scancode: number; down: boolean }) => void): Promise<UnlistenFn> {
  return listen<{ conn_id: string; scancode: number; down: boolean }>("rd-grab-key", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
export function onRdConnClosed(connId: string, cb: (p: RdConnClosed) => void): Promise<UnlistenFn> {
  return listen<RdConnClosed>("rd-conn-closed", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}

// ---- AI 助手（本機 claude / codex CLI，或 Anthropic / OpenAI 相容 API）----

// 助手供應商：
// - claude / codex：走「訂閱登入的本機 CLI」，不需要 API key。
// - anthropic-api / openai-api：直接打相容端點，需要 Base URL（+ 金鑰，地端端點可免）。
export type AgentProvider = "claude" | "codex" | "anthropic-api" | "openai-api";

// 供應商偵測結果（決定是否顯示安裝 / 登入 / 設定提示）。provider 回聲後端實際採用的供應商。
// API 供應商沒有版本號：`installed` = 有 Base URL、`logged_in` = 有金鑰或是地端端點、`path` = Base URL。
export interface AgentStatus {
  provider: AgentProvider;
  installed: boolean;
  version: string | null;
  logged_in: boolean;
  path: string | null;
  /**
   * 資料庫工具的提供方式：API 供應商為 "builtin"（內建在 Rust 工具迴圈）；
   * CLI 供應商為找到的 `dbk` 執行檔路徑（走 `dbk mcp`），找不到為 null。
   */
  db_tools?: string | null;
  /** 這台機器上的官方安裝指令（CLI 供應商才有）；「在終端機安裝」跑的也是這一行。 */
  install_cmd?: string | null;
  /** 帳號資訊（CLI 供應商才有；偵測不到為 null / 未提供）。 */
  account?: AgentAccount | null;
}

// CLI 供應商目前綁定的訂閱帳號（`claude auth status` / `codex login status` 的結果）。
export interface AgentAccount {
  provider: AgentProvider;
  installed: boolean;
  logged_in: boolean;
  /** "subscription"（Claude 訂閱 / ChatGPT 登入）| "api_key"（CLI 以 API key 登入）| "env"（環境變數提供金鑰）| null */
  method: "subscription" | "api_key" | "env" | null;
  email: string | null;
  /** 方案顯示名，例如 "Claude Max"、"ChatGPT Plus"；不知道為 null */
  plan: string | null;
  org: string | null;
  /** 環境變數提供金鑰時為 false（登出也沒用，要使用者自己拿掉環境變數） */
  can_logout: boolean;
  /** 給人看的補充說明（已翻譯）；可為 null */
  note: string | null;
}

// 助手模式：advise = 純問答 / 產生腳本文字（唯讀）；agent = 可寫腳本檔到工作資料夾。
// generate：一次性 NL→查詢語句生成（零工具、單回合、無 session）。
// edit：編輯器內的一次性 SQL 改寫（同樣零工具 / 單回合，但額度放寬到 4096 token——
//       改寫要回傳整段語句，generate 的 1024 對長 SQL 不夠）。
// review：審查並執行的執行前審查（零工具 / 單回合、8192 token、API 供應商不落地對話歷史）。
/**
 * 助手模式。`dba` = DBA agent 審查：只給唯讀資料庫工具（可再由人設收窄）、回合有上限、temperature 0、
 * 不落地對話歷史；需要已連線的連線。
 */
export type AgentMode = "advise" | "agent" | "generate" | "edit" | "review" | "dba";

// 後端 `agent-stream` 事件 payload（依 kind 取用欄位）。
// 註：Claude 的 text 是 token 級增量、Codex 是整段一次到齊，前端一律「附加」即可。
export interface AgentEvent {
  req_id: string;
  kind: "system" | "text" | "tool" | "tool_result" | "result" | "error" | "done";
  text?: string | null;
  session_id?: string | null;
  model?: string | null;
  tool?: string | null;
  is_error?: boolean | null;
  duration_ms?: number | null;
  code?: number | null;
  // ---- 工具呼叫細節（kind = tool / tool_result）----
  // 讓使用者看得到助手實際跑了哪條 SQL、拿回幾列；tool_id 用來把「開始」與「結果」配對。
  tool_id?: string | null;
  tool_input?: string | null;
  tool_output_preview?: string | null;
  tool_rows?: number | null;
  tool_truncated?: boolean | null;
  tool_ms?: number | null;
}

// 訂閱某次問答的串流事件（僅回呼符合 reqId 者）。回傳取消監聽函式。
export function onAgentStream(reqId: string, cb: (e: AgentEvent) => void): Promise<UnlistenFn> {
  return listen<AgentEvent>("agent-stream", (e) => {
    if (e.payload.req_id === reqId) cb(e.payload);
  });
}

export interface BackupResult {
  path: string;
  bytes: number;
  method: string;
}

export type Cadence =
  | { type: "every_minutes"; minutes: number }
  | { type: "every_hours"; hours: number }
  | { type: "daily_at"; hour: number; minute: number };

export type BackupStatus = "ok" | "failed";

export interface BackupSchedule {
  id: string;
  connection_id: string;
  database: string;
  target_dir: string;
  cadence: Cadence;
  enabled: boolean;
  last_run?: string | null;
  next_run?: string | null;
  retention_count?: number | null;
  created_at?: string | null;
}

export interface BackupHistoryEntry {
  id: string;
  schedule_id?: string | null;
  connection_id: string;
  connection_name: string;
  database: string;
  kind: DbKind;
  path: string;
  bytes: number;
  method: string;
  status: BackupStatus;
  error?: string | null;
  started_at: string;
  finished_at: string;
}

export interface AppError {
  kind: string;
  message: string;
}

// DDL 語法驗證結果（與後端 ValidationReport 對齊）。
// ok：未發現語法錯誤（或略過時為 true）；validated：伺服器是否實際驗證；
// 略過時（MySQL 觸發器 / 無權限）validated=false，caveat 說明原因。
export interface ValidationReport {
  ok: boolean;
  validated: boolean;
  message: string | null;
  line: number | null;
  caveat: string | null;
}

// SQL Search（全資料庫物件搜尋）單筆命中。與後端 SearchHit 對齊。
export interface SearchHit {
  database: string;
  // table|view|column|index|procedure|function|trigger|foreign_key|collection|key
  object_type: string;
  object_name: string;
  parent?: string | null; // 所屬資料表 / 集合（column / index / trigger / fk）
  matched_in: string;     // name|definition|comment
  snippet?: string | null; // 定義 / 註解命中的前後文片段（供高亮）
  extra?: string | null;   // 資料型別 / 引數簽章 等補充
}

// SQL Search 選項。與後端 SearchOptions（serde）對齊。
export interface SearchOptions {
  term: string;
  databases?: string[] | null; // null / 省略 → 全部（排除系統庫）
  types?: string[] | null;     // null / 省略 → 全部型別
  match_names?: boolean;
  match_definitions?: boolean;
  match_comments?: boolean;
  case_sensitive?: boolean;
  whole_word?: boolean;  // 詞界比對（後端以單字邊界實作；qland 忽略、mssql 未支援）
  wildcards?: boolean;   // 萬用字元（* → 任意長度、? → 單一字元；後端轉錨定 LIKE，redis 原生 glob）
  limit?: number | null;
}

// ---- Kafka（一等公民）DTO ----

export interface KafkaBroker { id: number; host: string; port: number }
export interface KafkaClusterInfo {
  bootstrap: string;
  broker_count: number;
  brokers: KafkaBroker[];
  orig_broker_id: number;
  cluster_id: string | null;
  /** 控制器 broker id；-1 表未知。 */
  controller_id: number;
  /** 排除內部主題的主題數；內部主題另計。 */
  topic_count: number;
  internal_topic_count: number;
  partition_count: number;
  /** ISR < replicas 的分區數。 */
  under_replicated: number;
  /** leader == -1 的分區數。 */
  offline_partitions: number;
  librdkafka_version: string;
}
export interface KafkaTopic {
  name: string;
  partitions: number;
  replication: number;
  internal: boolean;
}

// Elasticsearch / OpenSearch DTO（欄位對齊後端 db/elastic/dto.rs 的 snake_case serde）。
export interface EsClusterHealth {
  cluster_name: string;
  status: string; // green / yellow / red
  flavor: string; // elasticsearch / opensearch
  version: string;
  number_of_nodes: number;
  number_of_data_nodes: number;
  active_primary_shards: number;
  active_shards: number;
  relocating_shards: number;
  unassigned_shards: number;
}
export interface EsIndexInfo {
  index: string;
  health: string;
  status: string;
  docs_count: number;
  docs_deleted: number;
  store_size: string;
  pri: number;
  rep: number;
}
export interface EsNodeInfo {
  name: string;
  version: string;
  roles: string;
  heap_percent: string;
  cpu: string;
}

// RabbitMQ DTO（欄位對齊後端 db/rabbitmq/dto.rs 的 snake_case serde）。
export interface RabbitOverview {
  rabbitmq_version: string;
  erlang_version: string;
  node: string;
  queue_total: number;
  connection_total: number;
  consumer_total: number;
  messages_ready: number;
  messages_unacked: number;
  publish_rate: number;
  deliver_rate: number;
}
export interface RabbitQueue {
  name: string;
  vhost: string;
  queue_type: string; // classic | quorum | stream
  state: string;
  messages: number;
  messages_ready: number;
  messages_unacked: number;
  consumers: number;
  durable: boolean;
  auto_delete: boolean;
  memory: number;
}
export interface RabbitExchange {
  name: string;
  exchange_type: string;
  durable: boolean;
  auto_delete: boolean;
}
export interface RabbitMessage {
  payload: string;
  properties: string; // JSON 字串
  routing_key: string;
  exchange: string;
  redelivered: boolean;
  message_count: number;
}
export interface RabbitPublishResult {
  confirmed: boolean;
}
export interface KafkaPartitionInfo {
  partition: number;
  leader: number;
  replicas: number[];
  isr: number[];
  low: number;
  high: number;
}
export interface KafkaHeader { key: string; value: string }
export interface KafkaMessage {
  conn_id: string;
  topic: string;
  partition: number;
  offset: number;
  timestamp: number; // epoch ms；-1 未知
  key: string | null;
  value: string | null;
  headers: KafkaHeader[];
  key_encoding: "string" | "json" | "avro" | "protobuf" | "binary";
  value_encoding: "string" | "json" | "avro" | "protobuf" | "binary";
  value_bytes: number;
  truncated: boolean;
  schema_id?: number | null;
}
// 消費起點（對齊後端 KafkaStart，serde tag = "type"）。
export type KafkaStartPosition =
  | { type: "beginning" }
  | { type: "end" }
  | { type: "offset"; offset: number }
  | { type: "timestamp"; ts: number };
export interface KafkaScanOptions {
  max_scan: number;
  max_wait_ms?: number | null;
}
export interface KafkaConsumeQuery {
  partition: number | null; // null = 全部分區
  start: KafkaStartPosition;
  limit: number;
  filter?: string | null;
  /** 反序列化覆寫："string" | "json" | "hex" | "avro"；null = 自動。 */
  key_deser?: string | null;
  value_deser?: string | null;
  /** 搜尋更多：掃描直到命中 limit 筆或掃到上限。null = 舊行為。 */
  scan?: KafkaScanOptions | null;
  /** JS 篩選運算式（與子字串 filter 為 AND）；需 kafka-js。null = 不用。 */
  js_filter?: string | null;
}
export interface KafkaConsumeResult {
  messages: KafkaMessage[];
  scanned: number;
  matched: number;
  reached_end: boolean;
  eval_errors: number;
  elapsed_ms: number;
}
/** kafka-scan-progress 事件 payload。 */
export interface KafkaScanProgress {
  conn_id: string;
  topic: string;
  scanned: number;
  matched: number;
}
export interface KafkaProduceRequest {
  topic: string;
  partition?: number | null;
  key?: string | null;
  value?: string | null;
  headers: KafkaHeader[];
  /** value 序列化："raw"（預設）| "avro"（以 SR schema 編碼）。 */
  value_format?: string | null;
  /** value_format="avro" 時的 subject（預設 "{topic}-value"）。 */
  value_subject?: string | null;
}
export interface KafkaProduceResult { partition: number; offset: number }
export interface KafkaBatchResult { sent: number; failed: number; first_error?: string | null }
export interface KafkaCsvProduceOptions {
  topic: string;
  delimiter?: string | null;
  has_header: boolean;
  key_column?: string | null;
  value_column?: string | null;
  partition?: number | null;
}
/** kafka-produce-progress 事件 payload。 */
export interface KafkaProduceProgress { conn_id: string; sent: number; failed: number; total: number }
export interface KafkaConfigEntry {
  name: string;
  value: string;
  source: string;
  is_default: boolean;
  is_sensitive: boolean;
}
export interface KafkaCreateTopicSpec {
  name: string;
  partitions: number;
  replication: number;
  config: KafkaHeader[]; // {key,value} 當設定 k/v
}
export interface KafkaDeleteRecordsResult {
  partition: number;
  /** 刪除後的新 low watermark；-1 表該分區失敗（見 error）。 */
  low_watermark: number;
  error?: string | null;
}
export interface KafkaConsumerGroup {
  group_id: string;
  state: string;
  protocol: string;
  members: number;
}
export interface KafkaGroupMember {
  member_id: string;
  client_id: string;
  host: string;
  assignments: string[]; // "topic:partition"
}
export interface KafkaGroupOffset {
  topic: string;
  partition: number;
  current: number;
  log_end: number;
  lag: number;
}
export interface KafkaGroupDetail {
  group_id: string;
  state: string;
  members: KafkaGroupMember[];
  offsets: KafkaGroupOffset[];
}
// 位移重設目標（對齊後端 KafkaResetTarget；比消費起點多一個 shift）。
export type KafkaResetTarget = KafkaStartPosition | { type: "shift"; by: number };
/** 預覽 / 套用共用的每分區位移計畫列。target=null = 略過（如 shift 遇無已提交位移）。 */
export interface KafkaOffsetPlanRow {
  partition: number;
  /** -1 = 無已提交位移。 */
  current: number;
  target: number | null;
  low: number;
  high: number;
}
export interface KafkaOffsetReset {
  group: string;
  topic: string;
  target: KafkaResetTarget;
  partitions?: number[] | null;
}
export interface KafkaHealthItem {
  severity: "high" | "medium" | "info";
  kind: "rf1" | "offline" | "urp" | "under_min_isr" | "group_lag";
  target: string;
  detail: string;
  value: number;
}
export interface KafkaHealthReport {
  scanned_at: number;
  items: KafkaHealthItem[];
  topics_total: number;
  partitions_total: number;
}
export interface KafkaMonitorConfig {
  enabled: boolean;
  interval_secs: number;
  topics: string[];
  groups: string[];
}
export interface KafkaHealthCounts { brokers: number; partitions: number; offline: number; urp: number }
export interface KafkaSample {
  ts: number;
  topic_end: Record<string, number>;
  group_lag: Record<string, number>;
  health: KafkaHealthCounts;
}
export interface KafkaMonitorStatus { running: boolean; config?: KafkaMonitorConfig | null }
export interface KafkaAlertRule {
  id: string;
  connection_id: string;
  enabled: boolean;
  scope: "topic" | "group" | "cluster";
  target: string;
  metric: "lag" | "produce_rate" | "offline" | "urp";
  op: "gt" | "lt";
  threshold: number;
  for_ticks: number;
}
export interface KafkaAlertEvent {
  id: string;
  rule_id: string;
  connection_id: string;
  fired_at: number;
  message: string;
  value: number;
}
export interface KafkaSchemaSubject { subject: string; versions: number[]; latest: number }
export interface KafkaCompatibility { level: string; inherited: boolean }
export interface KafkaCompatCheck { compatible: boolean; messages: string[] }
export interface KafkaConnectTask { id: number; state: string; worker_id: string; trace?: string | null }
export interface KafkaConnector {
  name: string;
  connector_type: string;
  state: string;
  worker_id: string;
  tasks: KafkaConnectTask[];
}
export interface KafkaConnectPlugin { class: string; kind: string; version: string }
export interface KafkaConnectValidation { error_count: number; errors: KafkaHeader[] }
export interface KafkaAclBinding {
  resource_type: string; // topic | group | cluster | transactional_id | any
  name: string;
  pattern_type: string; // literal | prefixed | any
  principal: string;
  host: string;
  operation: string;
  permission: string; // allow | deny | any
}
export interface KafkaSchema {
  subject: string;
  version: number;
  id: number;
  schema_type: string;
  schema: string;
}

// Docker log / exec 串流結束（輸出本身走 Channel；此事件只帶結束原因與 exec 結束碼）。
export function onDockerStreamEnd(streamId: string, cb: (p: DockerStreamEnd) => void): Promise<UnlistenFn> {
  return listen<DockerStreamEnd>("docker-stream-end", (e) => {
    if (e.payload.stream_id === streamId) cb(e.payload);
  });
}

// Kubernetes log / exec 串流結束（同 Docker：輸出走 Channel，此事件只帶結束原因與 exec 結束碼）。
export function onK8sStreamEnd(streamId: string, cb: (p: K8sStreamEnd) => void): Promise<UnlistenFn> {
  return listen<K8sStreamEnd>("k8s-stream-end", (e) => {
    if (e.payload.stream_id === streamId) cb(e.payload);
  });
}

// 訂閱 live-tail 訊息（僅回呼符合 connId 者）。回傳取消監聽函式。
export function onKafkaMessage(connId: string, cb: (m: KafkaMessage) => void): Promise<UnlistenFn> {
  return listen<KafkaMessage>("kafka-message", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
// 訂閱 Kafka 背景任務錯誤（payload 為 "{connId}: 訊息"）。只回呼屬於這條連線的錯誤。
export function onKafkaErrorForConn(connId: string, cb: (msg: string) => void): Promise<UnlistenFn> {
  return listen<string>("kafka-error", (e) => {
    const msg = prefixedErrorForConn(e.payload, connId);
    if (msg != null) cb(msg);
  });
}
// 訂閱掃描進度（僅回呼符合 connId 者）。回傳取消監聽函式。
export function onKafkaScanProgress(connId: string, cb: (p: KafkaScanProgress) => void): Promise<UnlistenFn> {
  return listen<KafkaScanProgress>("kafka-scan-progress", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
// 訂閱 CSV 發佈進度（僅回呼符合 connId 者）。回傳取消監聽函式。
export function onCompareProgress(runId: string, cb: (p: CompareProgress) => void): Promise<UnlistenFn> {
  // 結構 / 資料比對進度：事件為全域廣播，只回呼符合 runId 者（多個比對視窗各認各的）。
  return listen<CompareProgress>("compare-progress", (e) => {
    if (e.payload.run_id === runId) cb(e.payload);
  });
}

// ---- 審查並執行（src-tauri/src/review_run/）----

export type ReviewRollbackLevel = "not_needed" | "full" | "partial" | "none";
export type ReviewNoteLevel = "info" | "warn" | "error";

/** 探測說明；message 已由後端依目前語言產生。 */
export interface ReviewNote {
  code: string;
  level: ReviewNoteLevel;
  message: string;
}

export interface ReviewStatement {
  index: number;
  sql: string;
  /** read / update / delete / insert / replace / merge / truncate / create_table / drop_table / alter_table / … */
  op: string;
  write: boolean;
  destructive: boolean;
  has_where: boolean | null;
  /** predicate / whole_table / keys / key_range / schema / rename / none / unsupported */
  method: string;
  targets: string[];
  estimated_rows: number | null;
  estimate_exact: boolean;
  rollback: ReviewRollbackLevel;
  notes: ReviewNote[];
}

export interface ReviewBlocker {
  index: number;
  issue: string;
  message: string;
}

/** 執行 SQL 檔（sqlfile.rs）。 */
export interface SqlFileProgress { run_id: string; done: number; total: number; failed: number; line: number; elapsed_ms: number }
export interface SqlFileError { index: number; line: number; sql: string; message: string }
export interface SqlFileReport {
  total: number; executed: number; failed: number; skipped_meta: number;
  cancelled: boolean; stopped_on_error: boolean;
  errors: SqlFileError[]; errors_omitted: number; elapsed_ms: number;
}
export function onSqlFileProgress(runId: string, cb: (p: SqlFileProgress) => void): Promise<UnlistenFn> {
  return listen<SqlFileProgress>("sql-file-progress", (e) => {
    if (e.payload.run_id === runId) cb(e.payload);
  });
}

/** 寫入語句的影響列預覽（review_run/preview.rs）：不執行、不送 AI。 */
export interface DmlStatementPreview {
  index: number;
  sql: string;
  op: string;
  write: boolean;
  targets: string[];
  estimated_rows: number | null;
  estimate_exact: boolean;
  method: string;
  table: string | null;
  columns: string[];
  rows: (string | null)[][];
  truncated: boolean;
  detail: string | null;
  notes: ReviewNote[];
}
export interface DmlPreview { database: string; statements: DmlStatementPreview[]; blockers: ReviewBlocker[] }

export interface ReviewPrepared {
  prepared: {
    kind: DbKind;
    database: string;
    prod: boolean;
    max_capture_rows: number;
    statements: ReviewStatement[];
    blockers: ReviewBlocker[];
    needs_ack: boolean;
    has_writes: boolean;
  };
  /** 送給 AI 的審查提示（後端組，與 `dbk run --review-cmd` 同一份）。 */
  prompt: string;
  /** 各 DBA 審查者（會審時多位）：人設的系統提示 + agent 參數。user 提示共用 `prompt`。 */
  reviews: PersonaReview[];
}

export interface PersonaReview {
  persona: string;
  title: string;
  system: string;
  max_turns: number;
  /** 這次允許的唯讀資料庫工具；null = 不給工具（人設關閉）。 */
  db_tools: string[] | null;
}

export type ReviewRunMode = "backup" | "execute";

export interface ReviewRunOptions {
  max_capture_rows?: number;
  allow_incomplete?: boolean;
  confirm_prod?: boolean;
}

export interface ReviewRunProgress {
  run_id: string;
  phase: "prepare" | "capture_before" | "execute" | "capture_after" | "write" | "done";
  index: number;
  total: number;
  detail: string;
}

export interface ReviewDiffSummary {
  table: string;
  inserted: number;
  deleted: number;
  updated: number;
  unchanged: number;
  keyless: boolean;
  incomplete: boolean;
}

export interface ReviewStatementRecord {
  index: number;
  sql: string;
  op: string;
  write: boolean;
  destructive: boolean;
  targets: string[];
  method: string;
  estimated_rows: number | null;
  rollback: ReviewRollbackLevel;
  notes: ReviewNote[];
  status: "not_run" | "ok" | "failed";
  rows_affected: number | null;
  elapsed_ms: number | null;
  error: string | null;
  files: string[];
  diff: ReviewDiffSummary[];
  ddl_statements: number;
  rollback_statements: number;
  rollback_disabled: number;
  rollback_exact: boolean;
}

export interface ReviewRunOutcome {
  /** 本次輸出子目錄（絕對路徑）。 */
  dir: string;
  manifest: {
    run_id: string;
    mode: ReviewRunMode;
    status: "backup_only" | "completed" | "failed" | "cancelled" | "stopped";
    stop_reason: string | null;
    connection: string;
    kind: DbKind;
    database: string;
    prod: boolean;
    started_at: string;
    finished_at: string;
    max_capture_rows: number;
    verdict: "go" | "caution" | "stop" | null;
    statements: ReviewStatementRecord[];
    files: string[];
  };
  rollback_preview: string;
  diff_preview: string;
}

export function onReviewRunProgress(runId: string, cb: (p: ReviewRunProgress) => void): Promise<UnlistenFn> {
  return listen<ReviewRunProgress>("review-run-progress", (e) => {
    if (e.payload.run_id === runId) cb(e.payload);
  });
}
export function onKafkaProduceProgress(connId: string, cb: (p: KafkaProduceProgress) => void): Promise<UnlistenFn> {
  return listen<KafkaProduceProgress>("kafka-produce-progress", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload);
  });
}
// 訂閱背景取樣的新樣本（僅回呼符合 connId 者）。回傳取消監聽函式。
export function onKafkaMetrics(connId: string, cb: (s: KafkaSample) => void): Promise<UnlistenFn> {
  return listen<{ conn_id: string; sample: KafkaSample }>("kafka-metrics", (e) => {
    if (e.payload.conn_id === connId) cb(e.payload.sample);
  });
}
// 訂閱告警觸發（全域；payload 為事件）。回傳取消監聽函式。
export function onKafkaAlert(cb: (e: KafkaAlertEvent) => void): Promise<UnlistenFn> {
  return listen<KafkaAlertEvent>("kafka-alert", (e) => cb(e.payload));
}

// 連線類型分類（新增連線對話框的分組選擇器用；種類將達 12+，靠分類維持可掃視性）。
export type KindCategory = "relational" | "document" | "kv" | "queue" | "search" | "container" | "other";

// 分類顯示順序與標籤（繁中字串即 i18n key，渲染時過 t()）。
export const KIND_CATEGORIES: { id: KindCategory; label: string }[] = [
  { id: "relational", label: "關聯式" },
  { id: "document", label: "文件" },
  { id: "kv", label: "鍵值" },
  { id: "queue", label: "訊息佇列" },
  { id: "search", label: "搜尋引擎" },
  { id: "container", label: "容器與映像" },
  { id: "other", label: "其他" },
];

// 連線類型的顯示資料（色標呼應規劃文件）
// category 為必填：新增 kind 時 TS 會強制選一個分類（KindPicker 依此分組）。
// noDatabase：無「資料庫」概念的類型（kafka 等），ConnectionDialog 據此隱藏 database 欄。
export const KIND_META: Record<DbKind, { label: string; color: string; defaultPort: number; category: KindCategory; fileBased?: boolean; external?: boolean; noDatabase?: boolean }> = {
  mysql: { label: "MySQL", color: "#3b82f6", defaultPort: 3306, category: "relational" },
  // MariaDB：後端共用 MySQL driver（線協定相容），前端獨立類型（teal 不與 mysql 藍撞色）。
  mariadb: { label: "MariaDB", color: "#14b8a6", defaultPort: 3306, category: "relational" },
  postgres: { label: "PostgreSQL", color: "#6366f1", defaultPort: 5432, category: "relational" },
  mongo: { label: "MongoDB", color: "#22c55e", defaultPort: 27017, category: "document" },
  redis: { label: "Redis", color: "#ef4444", defaultPort: 6379, category: "kv" },
  sqlite: { label: "SQLite", color: "#f59e0b", defaultPort: 0, category: "relational", fileBased: true },
  mssql: { label: "SQL Server", color: "#0ea5e9", defaultPort: 1433, category: "relational" },
  // Oracle：orange-500（品牌紅 #f80000 與 Redis 紅撞色，取最近的空缺色相）。
  oracle: { label: "Oracle", color: "#f97316", defaultPort: 1521, category: "relational" },
  // Kafka：cyan-700（與 sky-500 mssql / violet external 區隔）。
  kafka: { label: "Kafka", color: "#0891b2", defaultPort: 9092, category: "queue", noDatabase: true },
  // Elasticsearch / OpenSearch（單一類型，flavor 連線時自動偵測）：yellow-500 呼應 Elastic 品牌黃。
  elastic: { label: "Elasticsearch", color: "#eab308", defaultPort: 9200, category: "search", noDatabase: true },
  // RabbitMQ：pink-500（現有色相唯一空缺；品牌橘與 oracle #f97316 撞色不用）。
  rabbitmq: { label: "RabbitMQ", color: "#ec4899", defaultPort: 5672, category: "queue", noDatabase: true },
  // 容器與映像：Docker 用品牌藍（圖示與 MySQL 不同，靠圖示區分）；Registry 中性 slate；Harbor lime（品牌綠系、避開 mongo green）。
  // defaultPort：Docker 本機走 socket / pipe 用不到埠，TCP 才用（TLS 時對話框改 2376）。
  docker: { label: "Docker", color: "#2496ed", defaultPort: 2375, category: "container", noDatabase: true },
  // Registry / Harbor 的埠一律寫在網址裡（對話框不顯示埠欄），defaultPort 0 = 由網址決定。
  registry: { label: "Registry", color: "#64748b", defaultPort: 0, category: "container", noDatabase: true },
  harbor: { label: "Harbor", color: "#65a30d", defaultPort: 0, category: "container", noDatabase: true },
  // Kubernetes：品牌藍 #326ce5（與 Docker #2496ed 同色系但更深，圖示也不同）。埠寫在 API server 網址裡（kubeconfig 模式用不到）。
  kubernetes: { label: "Kubernetes", color: "#326ce5", defaultPort: 0, category: "container", noDatabase: true },
  external: { label: "External", color: "#8b5cf6", defaultPort: 0, category: "other", external: true },
};

/**
 * 顯示用的「主機:埠」。埠為 0（Registry / Harbor 的埠寫在網址裡、Docker 走本機 socket）時只顯示主機；
 * 本機 Docker 的 host 留空＝預設 socket / pipe，顯示 local。
 */
export function hostLabel(c: Pick<ConnectionConfig, "kind" | "host" | "port">): string {
  const h = c.host.trim();
  if (c.kind === "docker" && h === "") return "local";
  if (c.kind === "kubernetes" && h === "") return "kubeconfig";
  return c.port ? `${h}:${c.port}` : h;
}

/** 容器類（Docker / Registry / Harbor / Kubernetes）：沒有 SQL / 資料格，UI 走各自的專屬面板。 */
export function isContainerKind(kind: DbKind | null | undefined): boolean {
  return kind === "docker" || kind === "registry" || kind === "harbor" || kind === "kubernetes";
}

// parse_connection_url 的回傳：連線字串解析結果（欄位皆可缺；options 為 per-kind 映射後的鍵值）。
export interface ParsedUrl {
  kind: DbKind | null;
  host: string | null;
  port: number | null;
  username: string | null;
  password: string | null;
  database: string | null;
  options: Record<string, string>;
}

/**
 * 加密匯出連線的範圍與機密政策（「進階匯出」對話框 → 後端 `conn_export::ExportScope`）。
 * 欄位皆可省略；省略＝全部（資料庫連線 + SSH 主機 + 遠端桌面）+ 全部機密。
 *
 * 注意：PROD 連線（`options.prod === "1"`）不受這裡的勾選影響 —— 後端一律抹掉它的
 * 帳號與所有機密。匯出檔是可攜的密文，正式環境帳密不該進去。
 */
export interface ConnExportScope {
  /** 只匯出這些資料庫連線 id；省略＝全部，空陣列＝一筆都不要。 */
  ids?: string[];
  /** 只匯出這些 SSH 主機 id；省略＝全部，空陣列＝一台都不要。 */
  ssh_ids?: string[];
  /** 只匯出這些遠端桌面 id；省略＝全部，空陣列＝一台都不要。 */
  rd_ids?: string[];
  include_password?: boolean;
  /** SSH 密碼與私鑰 passphrase（資料庫連線的 SSH 通道與 SSH 主機都算）。 */
  include_ssh?: boolean;
  include_otp?: boolean;
  /** 遠端桌面密碼。 */
  include_rd?: boolean;
  /** 側欄群組 / 資料夾歸屬；false＝匯入端視為未分組。 */
  include_groups?: boolean;
}

/**
 * 匯出結果：`count` = 資料庫連線數、`ssh` / `rd` = SSH 主機與遠端桌面數；
 * `redacted` = 其中因 PROD 規則被抹掉帳密的筆數；`groups` = 一併帶出的群組 / 資料夾數。
 */
export interface ConnExportSummary {
  count: number;
  redacted: number;
  groups: number;
  ssh: number;
  rd: number;
}

/**
 * 匯入結果：`count` = 資料庫連線數、`ssh` / `rd` = SSH 主機與遠端桌面數；
 * `groups_added` = 本機新增的群組 / 資料夾數（同 id / 同名的會合併、不算新增）；
 * `prod_without_credentials` = 匯入後仍沒有帳號的 PROD 連線數（連線前得先補帳密）。
 */
export interface ConnImportSummary {
  count: number;
  groups_added: number;
  prod_without_credentials: number;
  ssh: number;
  rd: number;
}

/** 連線前需要哪些登入資訊：`both` 帳號 + 密碼、`password` 只要密碼（Elastic API key）、`none` 不需要。 */
export type AuthRequirement = "none" | "password" | "both";

/**
 * 依類型判斷此連線需不需要帳密才連得上。與 ConnectionDialog 的 usesAuth / usesUsername 同一套規則：
 * Kafka 只有 SASL 協定要、Elastic 依認證方式、sqlite 沒有帳密、mongo / redis 認證可選、
 * external 走 gateway；其餘關聯式資料庫與 RabbitMQ 一律要帳號 + 密碼。
 */
export function authRequirement(config: ConnectionConfig): AuthRequirement {
  switch (config.kind) {
    case "mysql":
    case "mariadb":
    case "postgres":
    case "oracle":
    case "rabbitmq":
      return "both";
    case "mssql":
      // Windows 驗證留空帳號＝用目前登入的 Windows 帳號（SSPI），不需要提示補帳密。
      return mssqlNeedsCredentials(config.options, config.username) ? "both" : "none";
    case "elastic": {
      const mode = config.options?.es_auth ?? (config.username ? "basic" : "none");
      return mode === "apikey" ? "password" : mode === "basic" ? "both" : "none";
    }
    case "kafka":
      return (config.options?.kafka_security_protocol ?? "").startsWith("SASL") ? "both" : "none";
    default:
      return "none";
  }
}

/**
 * 連線前檢查帳密是否齊備。回 true ＝ 缺帳號或缺密碼，應先提示使用者補填再連。
 *
 * 密碼存在 keychain、前端拿到的 `config.password` 平常是空字串，所以要問後端有沒有；
 * 剛在表單輸入、尚未落地的密碼（`config.password` 非空）直接算有。
 * 典型觸發情境：PROD 匯出檔一律不含帳密，匯入後直接連只會得到難懂的 access denied。
 */
export async function missingCredentials(config: ConnectionConfig): Promise<boolean> {
  const req = authRequirement(config);
  if (req === "none") return false;
  if (req === "both" && !config.username) return true;
  if (config.password) return false;
  return !(await api.hasStoredPassword(config.id));
}

/**
 * 此連線是否標記為正式環境（`options.prod`）。
 * 標記只影響 UI 防呆（查詢前確認、側欄標記），不改變任何連線 / 查詢行為。
 */
export function isProdConn(config: ConnectionConfig): boolean {
  return config.options?.prod === "1";
}

/**
 * 此連線是否採「每次連線手動輸入 OTP」（外部 gateway 的 `options.otp_prompt`）。
 * 為真時前端必須先跳窗要 6 碼驗證碼，再帶 otpCode 呼叫 connect / testConnection——
 * 驗證碼一次性、不入 keychain，故不能像密碼那樣由後端 hydrate 補回。
 */
export function needsOtpPrompt(config: ConnectionConfig): boolean {
  return config.kind === "external" && config.options?.otp_prompt === "1";
}

// ---- 壓力測試（SQL 家族）DTO ----
// 對標 SQLQueryStress（迭代 × 執行緒 × 參數替換 × 例外歸類）與 pgbench / HammerDB（持續時間 + 暖機 + 百分位）。
// 欄位名與 Rust 端 stress.rs 一一對應（serde 保留 snake_case），改名要兩邊一起改。

/** 負載形態：固定迭代數，或跑滿一段時間（可讓執行緒逐步爬升）。 */
export type StressMode =
  | { kind: "iterations"; per_thread: number }
  | { kind: "duration"; secs: number; ramp_secs: number };

export interface StressPlan {
  /** 語句池：至少 1 條。具名參數展開後會有多條，各 worker 輪替取用（見 stress.ts::expandParamPool）。 */
  statements: string[];
  threads: number;
  mode: StressMode;
  /** 每執行緒的暖機迭代數，不計入統計（避免把連線建立 / 計畫編譯的成本算進延遲）。 */
  warmup_iterations: number;
  delay_ms: number;
  /** 每次查詢的取列上限；0 = 完整取回（最貼近真實負載，但要小心記憶體）。 */
  row_cap: number;
  /** 單次迭代逾時；0 = 不逾時。避免一條卡死的查詢拖垮整輪統計。 */
  query_timeout_ms: number;
  /** 放行寫入語句（高破壞語句仍一律拒絕，見後端守門）。 */
  allow_writes: boolean;
}

/** 錯誤分組：訊息已指紋化（數字 / 引號內容換成佔位符），同類錯誤歸為一組。 */
export interface StressErrorGroup {
  message: string;
  count: number;
}

/** 每秒一個取樣點。三個值都是「該秒區間內」的值，不是累計值。 */
export interface StressSample {
  /** 自壓測開始的相對毫秒。 */
  t_ms: number;
  rps: number;
  p95_ms: number;
  errors: number;
}

/** 進行中的即時進度（事件 `stress-progress`，約每 500ms 一筆）。 */
export interface StressProgress {
  run_id: string;
  elapsed_ms: number;
  completed: number;
  errors: number;
  rps: number;
  avg_ms: number;
  p95_ms: number;
  in_flight: number;
}

export interface StressReport {
  elapsed_ms: number;
  completed: number;
  errors: number;
  rows_total: number;
  rps: number;
  avg_ms: number;
  min_ms: number;
  max_ms: number;
  stddev_ms: number;
  p50_ms: number;
  p90_ms: number;
  p95_ms: number;
  p99_ms: number;
  error_groups: StressErrorGroup[];
  series: StressSample[];
  threads: number;
  mode: string;
  warmup_iterations: number;
  /** 使用者按了停止：報表仍有效，但只涵蓋已完成的部分。 */
  cancelled: boolean;
}

// 後端 command 包裝
export const api = {
  testConnection: (config: ConnectionConfig, otpCode?: string) =>
    invoke<void>("test_connection", { config, otpCode }),
  connect: (config: ConnectionConfig, otpCode?: string) => invoke<void>("connect", { config, otpCode }),
  disconnect: (id: string) => invoke<void>("disconnect", { id }),
  // 清除外部 gateway 等驅動的查詢快取（供「重新整理」強制重抓）。
  clearCache: (id: string) => invoke<void>("clear_cache", { id }),
  // 此 external 連線是否已有可複用的登入 session（本次 app 執行內）。
  // 供 OTP 關卡判斷還要不要跳窗——見 otpGate.askOtpCode。
  externalSessionAlive: (config: ConnectionConfig) => invoke<boolean>("external_session_alive", { config }),
  // 介面語言同步給後端：Rust 錯誤訊息與 dbk CLI 共用 app_settings.json 的 lang。
  // 後端 command 尚未上線時會 reject —— 呼叫端（i18n.setLang）已 catch，不擋 UI 切換。
  setLang: (lang: string) => invoke<void>("set_lang", { lang }),
  // 啟動鎖定（app-lock 閘門）：Argon2 雜湊存後端 app_settings.json，明文不落地、不入 keychain。
  // 密碼與生物辨識互相獨立，一次查詢就拿到兩者狀態 + 閒置自動鎖定設定。
  appLockStatus: () => invoke<AppLockStatus>("app_lock_status"),
  verifyStartupPassword: (password: string) =>
    invoke<boolean>("verify_startup_password", { password }),
  // current 為 null 表首次設定；已有密碼時須傳目前密碼驗證。
  setStartupPassword: (current: string | null, next: string) =>
    invoke<void>("set_startup_password", { current, next }),
  clearStartupPassword: (current: string) =>
    invoke<void>("clear_startup_password", { current }),
  // 生物辨識（Windows Hello / Touch ID）。status 不跳提示，verify 才會。
  biometricStatus: () => invoke<BiometricStatus>("biometric_status"),
  biometricVerify: () => invoke<boolean>("biometric_verify"),
  // 開啟必須當場驗證通過；關閉時驗不過可改帶啟動密碼（感測器壞掉時的退路）。
  setBiometricUnlock: (enabled: boolean, password: string | null) =>
    invoke<void>("set_biometric_unlock", { enabled, password }),
  setAutoLockMinutes: (minutes: number) => invoke<void>("set_auto_lock_minutes", { minutes }),
  // 加密匯出連線（passphrase 派生金鑰 + AES-256-GCM）。scope 省略＝全部連線 + 全部機密；
  // PROD 連線的帳號密碼一律不會被帶出（後端 conn_export 硬規則，勾了也無效）。
  exportConnectionsEncrypted: (path: string, passphrase: string, scope?: ConnExportScope) =>
    invoke<ConnExportSummary>("export_connections_encrypted", { path, passphrase, scope: scope ?? null }),
  // 匯入連線 + 群組（v1 純陣列與 v2 含群組的檔都吃）；群組合併規則見後端 store::import_in。
  importConnectionsEncrypted: (path: string, passphrase: string) =>
    invoke<ConnImportSummary>("import_connections_encrypted", { path, passphrase }),
  // keychain 是否已有此連線的資料庫密碼（連線前帳密檢查；不回傳密碼本身）。
  hasStoredPassword: (id: string) => invoke<boolean>("has_stored_password", { id }),
  // 明確清除 keychain 中的資料庫 / SSH 密碼（表單留空＝不變更，沒有其他方式可清空）。
  clearConnectionPassword: (id: string) => invoke<void>("clear_connection_password", { id }),
  // 唯讀模式同步到後端：Mongo DDL / query 等寫入通道也要擋。
  setConnReadonly: (id: string, ro: boolean) => invoke<void>("set_conn_readonly", { id, ro }),
  mongoRenameCollection: (id: string, database: string, from: string, to: string) =>
    invoke<void>("mongo_rename_collection", { id, database, from, to }),
  // 解析連線字串（mysql:// postgres:// mongodb+srv:// rediss:// sqlserver:// / ADO.NET 等）→ 填表用。
  // kind 為對話框當下選的類型，當作解析提示：有些格式本身不帶類型資訊
  // （Oracle EZConnect `host:1521/svc`、裸 `host:port`、sqlite 檔案路徑），沒提示只能報錯。
  parseConnectionUrl: (url: string, kind?: DbKind) =>
    invoke<ParsedUrl>("parse_connection_url", { url, kind }),
  // 連線設定持久化（密碼存 keychain，磁碟不含密碼）
  listSavedConnections: () =>
    invoke<ConnectionConfig[]>("list_saved_connections"),
  listConnectionGroups: () => invoke<ConnGroup[]>("list_connection_groups"),
  // 套用側欄排版：整份群組清單 + 連線順序與歸屬，後端單次原子寫入。
  saveConnectionLayout: (groups: ConnGroup[], order: ConnPlacement[]) =>
    invoke<void>("save_connection_layout", { groups, order }),
  saveConnection: (config: ConnectionConfig) =>
    invoke<void>("save_connection", { config }),
  removeSavedConnection: (id: string) =>
    invoke<void>("remove_saved_connection", { id }),
  listDatabases: (id: string) => invoke<string[]>("list_databases", { id }),
  listTables: (id: string, database: string) =>
    invoke<TableInfo[]>("list_tables", { id, database }),
  tableColumns: (id: string, database: string, table: string) =>
    invoke<ColumnInfo[]>("table_columns", { id, database, table }),
  schemaColumns: (id: string, database: string) =>
    invoke<TableColumns[]>("schema_columns", { id, database }),
  // ---- 結構快取 ----
  // 讀已落地的快照。純讀檔不連線，所以未連線時也能立刻給出自動完成。
  getSchemaCache: (id: string, database: string) =>
    invoke<CachedSchema | null>("get_schema_cache", { id, database }),
  // 重抓整庫結構並（政策允許時）落地。正式環境連線不寫磁碟，但仍照常回傳本次快照。
  refreshSchemaCache: (id: string, database: string) =>
    invoke<CachedSchema>("refresh_schema_cache", { id, database }),
  // 清快取：帶 id 清單一連線，不帶則清全部。
  clearSchemaCache: (id?: string) => invoke<void>("clear_schema_cache", { id: id ?? null }),
  schemaCacheStats: () => invoke<SchemaCacheSummary>("schema_cache_stats"),
  tableData: (id: string, database: string, table: string, query: DataQuery) =>
    invoke<PagedData>("table_data", { id, database, table, query }),
  runQuery: (id: string, sql: string, maxRows?: number) =>
    invoke<QueryResult>("run_query", { id, sql, maxRows: maxRows ?? null }),
  // 多結果集查詢：單語句 EXEC/CALL 多結果集、或 external gateway 整批多 SELECT。
  // 後端保證至少 1 元素；未覆寫的驅動回單元素陣列，與 runQuery 等價。
  runQueryMulti: (id: string, sql: string, maxRows?: number) =>
    invoke<QueryResult[]>("run_query_multi", { id, sql, maxRows: maxRows ?? null }),
  // 取消該連線上執行中的查詢（伺服器端真取消：MySQL KILL QUERY / PG pg_cancel_backend）。
  // 回傳送出取消訊號的查詢數（0 = 已經跑完）；不支援的驅動 reject（kind=unsupported）。
  cancelQuery: (id: string) => invoke<number>("cancel_query", { id }),
  // 後端重新執行查詢直接寫檔（不受互動 row cap 限制、rows 不經 IPC）：截斷結果的完整匯出用。
  exportQuery: (id: string, sql: string, options: ExportOptions, outPath: string) =>
    invoke<ExportResult>("export_query", { id, sql, options, outPath }),
  // 查詢防護（row cap / 逾時）全域設定；啟動與設定變更時呼叫，持久化在 localStorage。
  setQueryGuard: (maxRows: number, timeoutMs: number) =>
    invoke<void>("set_query_guard", { maxRows, timeoutMs }),
  saveTextFile: (path: string, content: string) =>
    invoke<void>("save_text_file", { path, content }),
  saveBase64File: (path: string, data: string) =>
    invoke<void>("save_base64_file", { path, data }),
  readTextFile: (path: string) => invoke<string>("read_text_file", { path }),
  updateCell: (id: string, database: string, table: string, edit: CellEdit) =>
    invoke<number>("update_cell", { id, database, table, edit }),
  // 批次更新：關聯式驅動在單一交易內完成，失敗全數回滾（atomic=true）。
  updateCells: (id: string, database: string, table: string, edits: CellEdit[]) =>
    invoke<{ applied: number; atomic: boolean }>("update_cells", { id, database, table, edits }),
  insertRow: (id: string, database: string, table: string, row: RowInsert) =>
    invoke<number>("insert_row", { id, database, table, row }),
  deleteRow: (id: string, database: string, table: string, del: RowDelete) =>
    invoke<number>("delete_row", { id, database, table, del }),
  poolStatus: (id: string) => invoke<PoolStatus>("pool_status", { id }),
  pingConnection: (id: string) => invoke<number>("ping_connection", { id }),
  columnStats: (id: string, database: string, table: string, column: string) =>
    invoke<ColumnStats>("column_stats", { id, database, table, column }),
  tableInfo: (id: string, database: string, table: string) =>
    invoke<[string, string][]>("table_info", { id, database, table }),
  listForeignKeys: (id: string, database: string, table: string) =>
    invoke<ForeignKeyInfo[]>("list_foreign_keys", { id, database, table }),
  createCollection: (id: string, database: string, name: string) =>
    invoke<void>("create_collection", { id, database, name }),
  createDatabase: (id: string, name: string) => invoke<void>("create_database", { id, name }),
  dropCollection: (id: string, database: string, name: string) =>
    invoke<void>("drop_collection", { id, database, name }),
  dropDatabase: (id: string, name: string) => invoke<void>("drop_database", { id, name }),
  listRoutines: (id: string, database: string) =>
    invoke<RoutineInfo[]>("list_routines", { id, database }),
  routineDefinition: (id: string, database: string, name: string, routineType: string) =>
    invoke<string>("routine_definition", { id, database, name, routineType }),
  searchObjects: (id: string, options: SearchOptions) =>
    invoke<SearchHit[]>("search_objects", { id, options }),
  execDdl: (id: string, sql: string) => invoke<void>("exec_ddl", { id, sql }),
  // DDL 語法驗證（不持久化）：PG/SQLite 交易回滾、MySQL 暫存名稱試建。database 供 MySQL 試建用 schema。
  validateDdl: (id: string, database: string, sql: string) =>
    invoke<ValidationReport>("validate_ddl", { id, database, sql }),
  keyDetail: (id: string, database: string, key: string) =>
    invoke<KeyDetail | null>("key_detail", { id, database, key }),
  keyEdit: (id: string, database: string, key: string, edit: KeyEdit) =>
    invoke<number>("key_edit", { id, database, key, edit }),
  exportTable: (id: string, database: string, table: string, query: DataQuery, options: ExportOptions, outPath: string) =>
    invoke<ExportResult>("export_table", { id, database, table, query, options, outPath }),
  // 匯出已備妥的查詢結果（欄 + 列）到檔案；走後端同一套 render，支援 xlsx 等二進位格式。
  exportRows: (columns: string[], rows: (string | null)[][], options: ExportOptions, outPath: string) =>
    invoke<ExportResult>("export_rows", { columns, rows, options, outPath }),
  // 一次匯出多個結果集（多語句批次的「全部匯出」）：xlsx 單檔多工作表、
  // markdown / json / sql 單檔分節、csv / tsv 編號多檔（{base}-1..-N）。
  exportRowsMulti: (sets: ResultSetPayload[], options: ExportOptions, outPath: string) =>
    invoke<ExportResult>("export_rows_multi", { sets, options, outPath }),
  importCsv: (id: string, database: string, table: string, path: string, options: ImportOptions) =>
    invoke<ImportResult>("import_csv", { id, database, table, path, options }),
  // 匯入預覽（讀檔解析欄名 + 前幾列，不寫入）。
  importPreview: (path: string, options: ImportOptions) =>
    invoke<ImportPreview>("import_preview", { path, options }),
  // Excel (.xlsx/.xls) 匯入：取第一張工作表，與 CSV 匯入共用後端寫入邏輯。
  importExcel: (id: string, database: string, table: string, path: string, options: ImportOptions) =>
    invoke<ImportResult>("import_excel", { id, database, table, path, options }),
  schemaDump: (id: string, database: string) => invoke<string>("schema_dump", { id, database }),
  // 資料傳輸：把來源表資料複製到目標表（同名欄位交集；目標表需先存在）。
  transferTable: (
    srcId: string, srcDb: string, srcTable: string,
    dstId: string, dstDb: string, dstTable: string,
    options: TransferOptions,
  ) => invoke<TransferResult>("transfer_table", { srcId, srcDb, srcTable, dstId, dstDb, dstTable, options }),
  // ---- 結構 / 資料比對 ----
  // 擷取整庫結構；runId 有給時以 compare-progress 事件回報逐表進度（phase = capture）。
  captureSchema: (runId: string | null, id: string, database: string, label: string | null, options?: CaptureOptions) =>
    invoke<DbSchema>("capture_schema", { runId, id, database, label, options }),
  diffSchema: (src: DbSchema, dst: DbSchema, options?: DiffOptions) =>
    invoke<SchemaDiff>("diff_schema", { src, dst, options }),
  // 差異在後端重算（純函式）；tables 可限定只產生這些表的語句（單表 drill-in）。
  generateSchemaSync: (src: DbSchema, dst: DbSchema, diffOptions?: DiffOptions, syncOptions?: SyncOptions, tables?: string[]) =>
    invoke<SyncScript>("generate_schema_sync", { src, dst, diffOptions, syncOptions, tables }),
  saveSchemaSnapshot: (path: string, schema: DbSchema) =>
    invoke<SnapshotInfo>("save_schema_snapshot", { path, schema }),
  writeTextFile: (path: string, content: string) => invoke<void>("write_text_file", { path, content }),
  // 從匯出的 JSON 匯入鍵（仿 ARDM）：回傳成功 / 略過筆數。
  redisImportKeys: (id: string, database: string, payload: string) =>
    invoke<{ imported: number; skipped: number }>("redis_import_keys", { id, database, payload }),
  // keyspace 抽樣分析（仿 RedisInsight 的 Analysis）。
  redisKeyspaceSummary: (id: string, database: string, sample: number) =>
    invoke<{
      sampled: number; total_keys: number; total_bytes: number;
      types: [string, number, number][]; memory_unavailable: boolean;
    }>("redis_keyspace_summary", { id, database, sample }),
  loadSchemaSnapshot: (path: string) => invoke<DbSchema>("load_schema_snapshot", { path }),
  // 資料列比對：options.mode = report | sql | apply；進度走 onCompareProgress、取消走 compareDataCancel。
  compareDataTable: (runId: string, src: CompareTableRef, dst: CompareTableRef, options?: DataCompareOptions) =>
    invoke<DataDiffReport>("compare_data_table", { runId, src, dst, options }),
  compareDataDatabase: (runId: string, src: CompareDbRef, dst: CompareDbRef, options: DbCompareOptions) =>
    invoke<DataDiffDbReport>("compare_data_database", { runId, src, dst, options }),
  compareDataCancel: (runId: string) => invoke<void>("compare_data_cancel", { runId }),
  // 審查並執行：prepare 只送唯讀查詢；start 的進度走 onReviewRunProgress、取消走 reviewRunCancel。
  runSqlFile: (runId: string, id: string, database: string, path: string, options: { continue_on_error: boolean }) =>
    invoke<SqlFileReport>("run_sql_file", { runId, id, database, path, options }),
  runSqlFileCancel: (runId: string) => invoke<void>("run_sql_file_cancel", { runId }),
  mssqlShowplan: (id: string, sql: string) => invoke<string>("mssql_showplan", { id, sql }),
  previewDml: (id: string, database: string, script: string) =>
    invoke<DmlPreview>("preview_dml", { id, database, script }),
  reviewRunPrepare: (id: string, connLabel: string, database: string, script: string, maxCaptureRows?: number, sampleRows?: number, personas?: string[]) =>
    invoke<ReviewPrepared>("review_run_prepare", { id, connLabel, database, script, maxCaptureRows, sampleRows, personas: personas ?? null }),
  reviewRunStart: (args: {
    runId: string; id: string; connLabel: string; database: string; script: string; outDir: string;
    mode: ReviewRunMode; options?: ReviewRunOptions; review?: string | null;
  }) => invoke<ReviewRunOutcome>("review_run_start", args),
  reviewRunCancel: (runId: string) => invoke<void>("review_run_cancel", { runId }),
  reviewRunReveal: (path: string) => invoke<void>("review_run_reveal", { path }),
  explainQuery: (id: string, sql: string) =>
    invoke<QueryResult>("explain_query", { id, sql }),
  alterTable: (id: string, database: string, table: string, op: AlterOp) =>
    invoke<void>("alter_table", { id, database, table, op }),
  erModel: (id: string, database: string) =>
    invoke<ErModel>("er_model", { id, database }),
  tableDdl: (id: string, database: string, table: string) =>
    invoke<string>("table_ddl", { id, database, table }),
  tableIndexes: (id: string, database: string, table: string) =>
    invoke<IndexInfo[]>("table_indexes", { id, database, table }),
  dropIndex: (id: string, database: string, table: string, index: string) =>
    invoke<void>("drop_index", { id, database, table, index }),
  createIndex: (id: string, database: string, table: string, name: string, columns: string[], unique: boolean) =>
    invoke<void>("create_index", { id, database, table, name, columns, unique }),
  serverInfo: (id: string) =>
    invoke<ServerInfoSection[]>("server_info", { id }),
  redisKeys: (id: string, database: string, pattern: string, limit: number) =>
    invoke<RedisKeys>("redis_keys", { id, database, pattern, limit }),
  // 依型別過濾鍵清單（SCAN TYPE，仿 ARDM）。
  redisKeysTyped: (id: string, database: string, pattern: string, typeFilter: string, limit: number) =>
    invoke<RedisKeys>("redis_keys_typed", { id, database, pattern, typeFilter, limit }),
  // 大型集合鍵成員分頁（cursor 起點、count 每頁筆數、filter 成員/欄位過濾）。
  redisKeyPage: (id: string, database: string, key: string, cursor: number, count: number, filter: string, full = false, afterId: string | null = null) =>
    invoke<KeyPage>("redis_key_page", { id, database, key, cursor, count, filter, full, afterId }),
  // 文件型（Mongo）：整份文件 JSON 檢視 / 取代。docId 為該列 _id 的 canonical extended JSON。
  documentGet: (id: string, database: string, table: string, docId: string) =>
    invoke<string>("document_get", { id, database, table, docId }),
  documentReplace: (id: string, database: string, table: string, docId: string, docJson: string) =>
    invoke<number>("document_replace", { id, database, table, docId, docJson }),
  // ---- MongoDB 專屬：監控 / 進階索引 / validation ----
  mongoIndexStats: (id: string, database: string, collection: string) =>
    invoke<MongoIndexStat[]>("mongo_index_stats", { id, database, collection }),
  mongoCreateIndex: (id: string, database: string, collection: string, name: string, keys: [string, string][], options: MongoIndexOptions) =>
    invoke<void>("mongo_create_index", { id, database, collection, name, keys, options }),
  mongoGetValidation: (id: string, database: string, collection: string) =>
    invoke<MongoValidation>("mongo_get_validation", { id, database, collection }),
  mongoSetValidation: (id: string, database: string, collection: string, validatorJson: string, level: string, action: string) =>
    invoke<void>("mongo_set_validation", { id, database, collection, validatorJson, level, action }),
  mongoDbStats: (id: string, database: string) =>
    invoke<[string, string][]>("mongo_db_stats", { id, database }),
  mongoCurrentOps: (id: string) => invoke<MongoOp[]>("mongo_current_ops", { id }),
  mongoKillOp: (id: string, opid: string) => invoke<void>("mongo_kill_op", { id, opid }),
  mongoProfileGet: (id: string, database: string) =>
    invoke<MongoProfile>("mongo_profile_get", { id, database }),
  mongoProfileSet: (id: string, database: string, level: number, slowMs: number) =>
    invoke<MongoProfile>("mongo_profile_set", { id, database, level, slowMs }),
  mongoSlowQueries: (id: string, database: string, limit: number) =>
    invoke<MongoSlowQuery[]>("mongo_slow_queries", { id, database, limit }),
  redisSlowlog: (id: string, count: number) =>
    invoke<SlowLogEntry[]>("redis_slowlog", { id, count }),
  redisClients: (id: string) => invoke<ClientInfo[]>("redis_clients", { id }),
  redisClientKill: (id: string, clientId: string) =>
    invoke<void>("redis_client_kill", { id, clientId }),
  redisBigKeys: (id: string, database: string, sample: number, top: number) =>
    invoke<BigKey[]>("redis_big_keys", { id, database, sample, top }),
  // 只分析某個命名空間前綴下的鍵（ARDM 的 folder memory analysis）。
  redisFolderBigKeys: (id: string, database: string, prefix: string, sample: number, top: number) =>
    invoke<BigKey[]>("redis_folder_big_keys", { id, database, prefix, sample, top }),
  // 複製鍵到新名稱（DUMP + RESTORE，保留型別 / 值 / TTL）。
  redisCloneKey: (id: string, database: string, source: string, target: string) =>
    invoke<void>("redis_clone_key", { id, database, source, target }),
  redisMonitorStart: (id: string) => invoke<void>("redis_monitor_start", { id }),
  redisMonitorStop: (id: string) => invoke<void>("redis_monitor_stop", { id }),
  // 批次刪除鍵（DEL）：鍵樹「刪除整個命名空間」用，回傳實際刪除數。
  redisDeleteKeys: (id: string, database: string, keys: string[]) =>
    invoke<number>("redis_delete_keys", { id, database, keys }),
  // 批次設定 TTL（後端管線化）；secs<0 表示移除到期時間。
  redisSetTtl: (id: string, database: string, keys: string[], secs: number) =>
    invoke<number>("redis_set_ttl", { id, database, keys, secs }),
  redisPublish: (id: string, channel: string, message: string) =>
    invoke<number>("redis_publish", { id, channel, message }),
  redisSubscribe: (id: string, channels: string[], patterns: string[]) =>
    invoke<void>("redis_subscribe", { id, channels, patterns }),
  redisUnsubscribe: (id: string) => invoke<void>("redis_unsubscribe", { id }),
  backupDetectCli: (kind: DbKind) =>
    invoke<boolean>("backup_detect_cli", { kind }),
  backupRun: (config: ConnectionConfig, database: string, outPath: string) =>
    invoke<BackupResult>("backup_run", { config, database, outPath }),
  backupRestore: (config: ConnectionConfig, database: string, inPath: string) =>
    invoke<void>("backup_restore", { config, database, inPath }),
  // 排程備份 + 歷史
  listSchedules: () => invoke<BackupSchedule[]>("list_schedules"),
  saveSchedule: (schedule: BackupSchedule) =>
    invoke<BackupSchedule>("save_schedule", { schedule }),
  removeSchedule: (scheduleId: string) =>
    invoke<void>("remove_schedule", { scheduleId }),
  toggleSchedule: (scheduleId: string, enabled: boolean) =>
    invoke<BackupSchedule>("toggle_schedule", { scheduleId, enabled }),
  runScheduleNow: (scheduleId: string) =>
    invoke<BackupHistoryEntry>("run_schedule_now", { scheduleId }),
  listBackupHistory: () =>
    invoke<BackupHistoryEntry[]>("list_backup_history"),
  restoreFromHistory: (entryId: string) =>
    invoke<void>("restore_from_history", { entryId }),
  clearHistory: () => invoke<void>("clear_history"),

  // ---- Kafka（一等公民）----
  kafkaTopics: (id: string) => invoke<KafkaTopic[]>("kafka_topics", { id }),
  kafkaClusterInfo: (id: string) => invoke<KafkaClusterInfo>("kafka_cluster_info", { id }),
  kafkaTopicPartitions: (id: string, topic: string) =>
    invoke<KafkaPartitionInfo[]>("kafka_topic_partitions", { id, topic }),
  kafkaConsume: (id: string, topic: string, query: KafkaConsumeQuery) =>
    invoke<KafkaConsumeResult>("kafka_consume", { id, topic, query }),
  /** 取消 Kafka 長跑工作（kind 如 "scan" / "csv"）。 */
  kafkaJobCancel: (id: string, kind: string) =>
    invoke<void>("kafka_job_cancel", { id, kind }),
  kafkaTailStart: (id: string, topic: string, partition: number | null, start: KafkaStartPosition, jsFilter?: string | null) =>
    invoke<void>("kafka_tail_start", { id, topic, partition, start, jsFilter: jsFilter ?? null }),
  kafkaTailStop: (id: string) => invoke<void>("kafka_tail_stop", { id }),
  kafkaProduce: (id: string, req: KafkaProduceRequest) =>
    invoke<KafkaProduceResult>("kafka_produce", { id, req }),
  kafkaProduceBatch: (id: string, reqs: KafkaProduceRequest[]) =>
    invoke<KafkaBatchResult>("kafka_produce_batch", { id, reqs }),
  kafkaProduceCsv: (id: string, path: string, options: KafkaCsvProduceOptions) =>
    invoke<KafkaBatchResult>("kafka_produce_csv", { id, path, options }),
  kafkaConsumerGroups: (id: string) => invoke<KafkaConsumerGroup[]>("kafka_consumer_groups", { id }),
  kafkaGroupDetail: (id: string, group: string) =>
    invoke<KafkaGroupDetail>("kafka_group_detail", { id, group }),
  /** 刪除消費者群組（須 Empty；已提交位移一併刪除）。 */
  kafkaDeleteGroup: (id: string, group: string) =>
    invoke<void>("kafka_delete_group", { id, group }),
  /** 預覽位移重設（不檢查群組狀態、不 commit）。 */
  kafkaPreviewResetOffsets: (id: string, reset: KafkaOffsetReset) =>
    invoke<KafkaOffsetPlanRow[]>("kafka_preview_reset", { id, reset }),
  kafkaResetOffsets: (id: string, reset: KafkaOffsetReset) =>
    invoke<KafkaOffsetPlanRow[]>("kafka_reset_offsets", { id, reset }),
  kafkaCreateTopic: (id: string, spec: KafkaCreateTopicSpec) =>
    invoke<void>("kafka_create_topic", { id, spec }),
  kafkaDeleteTopic: (id: string, topic: string) =>
    invoke<void>("kafka_delete_topic", { id, topic }),
  kafkaTopicConfig: (id: string, topic: string) =>
    invoke<KafkaConfigEntry[]>("kafka_topic_config", { id, topic }),
  kafkaBrokerConfig: (id: string, brokerId: number) =>
    invoke<KafkaConfigEntry[]>("kafka_broker_config", { id, brokerId }),
  /** value = null 表示還原該鍵為預設。 */
  kafkaSetTopicConfig: (id: string, topic: string, key: string, value: string | null) =>
    invoke<void>("kafka_set_topic_config", { id, topic, key, value }),
  /** newTotal 為新「總數」（Kafka 分區只能增不能減）。 */
  kafkaAddPartitions: (id: string, topic: string, newTotal: number) =>
    invoke<void>("kafka_add_partitions", { id, topic, newTotal }),
  /** 刪除訊息：partitions=null 全分區；before=null 清到 high watermark（全清）。 */
  kafkaDeleteRecords: (id: string, topic: string, partitions: number[] | null, before: number | null) =>
    invoke<KafkaDeleteRecordsResult[]>("kafka_delete_records", { id, topic, partitions, before }),
  kafkaHealthScan: (id: string) => invoke<KafkaHealthReport>("kafka_health_scan", { id }),
  kafkaMonitorStart: (id: string, config: KafkaMonitorConfig) => invoke<void>("kafka_monitor_start", { id, config }),
  kafkaMonitorStop: (id: string) => invoke<void>("kafka_monitor_stop", { id }),
  kafkaMonitorStatus: (id: string) => invoke<KafkaMonitorStatus>("kafka_monitor_status", { id }),
  kafkaMetricsHistory: (id: string) => invoke<KafkaSample[]>("kafka_metrics_history", { id }),
  kafkaAlertRulesList: (connectionId: string) => invoke<KafkaAlertRule[]>("kafka_alert_rules_list", { connectionId }),
  kafkaAlertRuleSave: (rule: KafkaAlertRule) => invoke<void>("kafka_alert_rule_save", { rule }),
  kafkaAlertRuleRemove: (ruleId: string) => invoke<void>("kafka_alert_rule_remove", { ruleId }),
  kafkaAlertHistory: () => invoke<KafkaAlertEvent[]>("kafka_alert_history"),
  kafkaAlertHistoryClear: (connectionId?: string) => invoke<void>("kafka_alert_history_clear", { connId: connectionId }),
  kafkaAlertTest: (message: string) => invoke<void>("kafka_alert_test", { message }),
  kafkaSchemaSubjects: (id: string) => invoke<KafkaSchemaSubject[]>("kafka_schema_subjects", { id }),
  kafkaSchema: (id: string, subject: string, version: number) =>
    invoke<KafkaSchema>("kafka_schema", { id, subject, version }),
  kafkaSchemaRegister: (id: string, subject: string, schema: string, schemaType: string) =>
    invoke<number>("kafka_schema_register", { id, subject, schema, schemaType }),
  kafkaSchemaCompatCheck: (id: string, subject: string, schema: string, schemaType: string) =>
    invoke<KafkaCompatCheck>("kafka_schema_compat_check", { id, subject, schema, schemaType }),
  kafkaSchemaCompatGet: (id: string, subject: string | null) =>
    invoke<KafkaCompatibility>("kafka_schema_compat_get", { id, subject }),
  kafkaSchemaCompatSet: (id: string, subject: string | null, level: string) =>
    invoke<void>("kafka_schema_compat_set", { id, subject, level }),
  kafkaSchemaDeleteSubject: (id: string, subject: string) =>
    invoke<number[]>("kafka_schema_delete_subject", { id, subject }),
  kafkaSchemaDeleteVersion: (id: string, subject: string, version: number) =>
    invoke<number>("kafka_schema_delete_version", { id, subject, version }),
  kafkaConnectList: (id: string) => invoke<KafkaConnector[]>("kafka_connect_list", { id }),
  kafkaConnectConfig: (id: string, name: string) => invoke<Record<string, unknown>>("kafka_connect_config", { id, name }),
  kafkaConnectPause: (id: string, name: string) => invoke<void>("kafka_connect_pause", { id, name }),
  kafkaConnectResume: (id: string, name: string) => invoke<void>("kafka_connect_resume", { id, name }),
  kafkaConnectRestart: (id: string, name: string, includeTasks: boolean, onlyFailed: boolean) =>
    invoke<void>("kafka_connect_restart", { id, name, includeTasks, onlyFailed }),
  kafkaConnectRestartTask: (id: string, name: string, task: number) =>
    invoke<void>("kafka_connect_restart_task", { id, name, task }),
  kafkaConnectDelete: (id: string, name: string) => invoke<void>("kafka_connect_delete", { id, name }),
  kafkaConnectPutConfig: (id: string, name: string, config: Record<string, unknown>) =>
    invoke<void>("kafka_connect_put_config", { id, name, config }),
  kafkaConnectPlugins: (id: string) => invoke<KafkaConnectPlugin[]>("kafka_connect_plugins", { id }),
  kafkaConnectValidate: (id: string, cls: string, config: Record<string, unknown>) =>
    invoke<KafkaConnectValidation>("kafka_connect_validate", { id, class: cls, config }),
  kafkaAclsList: (id: string, filter: KafkaAclBinding) => invoke<KafkaAclBinding[]>("kafka_acls_list", { id, filter }),
  kafkaAclsCreate: (id: string, bindings: KafkaAclBinding[]) => invoke<KafkaAclBinding[]>("kafka_acls_create", { id, bindings }),
  kafkaAclsDelete: (id: string, filter: KafkaAclBinding) => invoke<KafkaAclBinding[]>("kafka_acls_delete", { id, filter }),

  // Elasticsearch / OpenSearch：叢集健康、index / 節點清單、mapping、刪 index（唯讀瀏覽 + DSL 查詢）。
  esClusterHealth: (id: string) => invoke<EsClusterHealth>("es_cluster_health", { id }),
  esIndices: (id: string) => invoke<EsIndexInfo[]>("es_indices", { id }),
  esNodes: (id: string) => invoke<EsNodeInfo[]>("es_nodes", { id }),
  esMapping: (id: string, index: string) => invoke<string>("es_mapping", { id, index }),
  // 索引 pattern → Kibana data view id（產生 Discover 連結用；網址在 kibanaUrl.ts 組）。
  esDataViewId: (id: string, index: string) => invoke<string>("es_data_view_id", { id, index }),
  esDeleteIndex: (id: string, index: string) => invoke<void>("es_delete_index", { id, index }),

  // RabbitMQ：總覽、佇列 / exchange 清單、佇列詳情、訊息 peek、發布、清空、刪除佇列。
  rabbitmqOverview: (id: string) => invoke<RabbitOverview>("rabbitmq_overview", { id }),
  rabbitmqQueues: (id: string) => invoke<RabbitQueue[]>("rabbitmq_queues", { id }),
  rabbitmqExchanges: (id: string) => invoke<RabbitExchange[]>("rabbitmq_exchanges", { id }),
  rabbitmqQueueDetail: (id: string, queue: string) => invoke<RabbitQueue>("rabbitmq_queue_detail", { id, queue }),
  /** peek：basic.get N 則，requeue=true 會重新入列（標記 redelivered）。 */
  rabbitmqPeek: (id: string, queue: string, count: number, requeue: boolean) =>
    invoke<RabbitMessage[]>("rabbitmq_peek", { id, queue, count, requeue }),
  rabbitmqPublish: (id: string, exchange: string, routingKey: string, payload: string, persistent: boolean) =>
    invoke<RabbitPublishResult>("rabbitmq_publish", { id, exchange, routingKey, payload, persistent }),
  rabbitmqPurge: (id: string, queue: string) => invoke<void>("rabbitmq_purge", { id, queue }),
  rabbitmqDeleteQueue: (id: string, queue: string) => invoke<void>("rabbitmq_delete_queue", { id, queue }),

  // Docker：引擎總覽 / 磁碟用量 / 清理、容器 / 映像 / volume / network 的清單與操作。
  dockerOverview: (id: string) => invoke<DockerOverview>("docker_overview", { id }),
  dockerDiskUsage: (id: string) => invoke<DockerDiskUsage>("docker_disk_usage", { id }),
  /** all：images 連同未使用的具名映像、volumes 連同具名 volume、build 連同全部快取。 */
  dockerPrune: (id: string, target: DockerPruneTarget, all: boolean) =>
    invoke<DockerPruneResult>("docker_prune", { id, target, all }),
  dockerContainers: (id: string, all: boolean) => invoke<DockerContainer[]>("docker_containers", { id, all }),
  dockerContainerInspect: (id: string, container: string) =>
    invoke<DockerContainerDetail>("docker_container_inspect", { id, container }),
  dockerContainerAction: (id: string, container: string, action: DockerContainerAction) =>
    invoke<void>("docker_container_action", { id, container, action }),
  dockerContainerRemove: (id: string, container: string, force: boolean, volumes: boolean) =>
    invoke<void>("docker_container_remove", { id, container, force, volumes }),
  dockerContainerRename: (id: string, container: string, name: string) =>
    invoke<void>("docker_container_rename", { id, container, name }),
  dockerContainerStats: (id: string, container: string) => invoke<DockerStats>("docker_container_stats", { id, container }),
  dockerContainerTop: (id: string, container: string) => invoke<DockerTop>("docker_container_top", { id, container }),
  // log / exec 串流：輸出走 Channel（raw bytes → ArrayBuffer），結束看 onDockerStreamEnd；回傳 stream id。
  dockerLogsOpen: (id: string, container: string, tail: number, timestamps: boolean, follow: boolean, onOutput: Channel<ArrayBuffer>) =>
    invoke<string>("docker_logs_open", { id, container, tail, timestamps, follow, onOutput }),
  /** cmd 空陣列 → 後端自動挑 bash / ash / sh。 */
  dockerExecOpen: (id: string, container: string, cmd: string[], user: string, cols: number, rows: number, onOutput: Channel<ArrayBuffer>) =>
    invoke<string>("docker_exec_open", { id, container, cmd, user, cols, rows, onOutput }),
  dockerExecWrite: (streamId: string, dataB64: string) => invoke<void>("docker_exec_write", { streamId, dataB64 }),
  dockerExecResize: (streamId: string, cols: number, rows: number) => invoke<void>("docker_exec_resize", { streamId, cols, rows }),
  dockerStreamClose: (streamId: string) => invoke<void>("docker_stream_close", { streamId }),
  dockerImages: (id: string) => invoke<DockerImage[]>("docker_images", { id }),
  dockerImageInspect: (id: string, image: string) => invoke<DockerImageDetail>("docker_image_inspect", { id, image }),
  dockerImageRemove: (id: string, image: string, force: boolean) => invoke<string[]>("docker_image_remove", { id, image, force }),
  dockerImageTag: (id: string, source: string, repo: string, tag: string) =>
    invoke<void>("docker_image_tag", { id, source, repo, tag }),
  /**
   * 拉取完成才 resolve；進度逐筆送到 onProgress。帳密空白 = 匿名。
   * credConn：密碼留空時改用這個已存連線（Registry / Harbor）存在 keychain 的密碼（不經前端）。
   */
  dockerImagePull: (id: string, image: string, tag: string, username: string, password: string, onProgress: Channel<DockerPullProgress>, credConn: string | null = null) =>
    invoke<void>("docker_image_pull", { id, image, tag, username, password, onProgress, credConn }),
  dockerVolumes: (id: string) => invoke<DockerVolume[]>("docker_volumes", { id }),
  dockerVolumeRemove: (id: string, name: string, force: boolean) => invoke<void>("docker_volume_remove", { id, name, force }),
  dockerNetworks: (id: string) => invoke<DockerNetwork[]>("docker_networks", { id }),
  dockerNetworkInspect: (id: string, network: string) => invoke<DockerNetwork>("docker_network_inspect", { id, network }),
  dockerNetworkRemove: (id: string, network: string) => invoke<void>("docker_network_remove", { id, network }),

  // Registry v2：端點資訊、manifest（含 config）、刪除（需 registry 開啟刪除）。
  registryInfo: (id: string) => invoke<RegistryInfo>("registry_info", { id }),
  registryManifest: (id: string, repo: string, reference: string) =>
    invoke<RegistryManifest>("registry_manifest", { id, repo, reference }),
  registryDelete: (id: string, repo: string, reference: string) => invoke<void>("registry_delete", { id, repo, reference }),

  // Harbor：總覽、專案、repository、artifact（分頁）、掃描 / 弱點、刪除。repo 為去掉專案前綴的名稱。
  harborOverview: (id: string) => invoke<HarborOverview>("harbor_overview", { id }),
  harborProject: (id: string, project: string) => invoke<HarborProject>("harbor_project", { id, project }),
  harborRepositories: (id: string, project: string) => invoke<HarborRepository[]>("harbor_repositories", { id, project }),
  harborArtifacts: (id: string, project: string, repo: string, page: number, pageSize: number) =>
    invoke<HarborArtifactPage>("harbor_artifacts", { id, project, repo, page, pageSize }),
  harborScan: (id: string, project: string, repo: string, digest: string) => invoke<void>("harbor_scan", { id, project, repo, digest }),
  harborVulnerabilities: (id: string, project: string, repo: string, digest: string) =>
    invoke<HarborVulnReport>("harbor_vulnerabilities", { id, project, repo, digest }),
  harborDeleteArtifact: (id: string, project: string, repo: string, digest: string) =>
    invoke<void>("harbor_delete_artifact", { id, project, repo, digest }),
  harborDeleteTag: (id: string, project: string, repo: string, digest: string, tag: string) =>
    invoke<void>("harbor_delete_tag", { id, project, repo, digest, tag }),
  harborDeleteRepository: (id: string, project: string, repo: string) =>
    invoke<void>("harbor_delete_repository", { id, project, repo }),

  // Kubernetes：kubeconfig（不需連線）、叢集總覽、資源（原始 JSON / 表格 / YAML）、事件 / 指標、log / exec 串流、port-forward。
  // ns 傳 null = 全部 namespace（或 cluster 範圍資源）。
  k8sKubeconfigContexts: (path: string | null) => invoke<K8sKubeconfigInfo>("k8s_kubeconfig_contexts", { path }),
  k8sDefaultKubeconfig: () => invoke<string[]>("k8s_default_kubeconfig"),
  k8sOverview: (id: string) => invoke<K8sOverview>("k8s_overview", { id }),
  k8sNamespaces: (id: string) => invoke<string[]>("k8s_namespaces", { id }),
  k8sDiscovery: (id: string, refresh = false) => invoke<K8sApiResource[]>("k8s_discovery", { id, refresh }),
  k8sEvents: (id: string, ns: string | null, kind: string | null, name: string | null, warningsOnly = false) =>
    invoke<K8sEvent[]>("k8s_events", { id, ns, kind, name, warningsOnly }),
  /** null = 叢集沒裝 metrics-server。 */
  k8sPodMetrics: (id: string, ns: string | null, name: string | null) =>
    invoke<K8sPodMetrics[] | null>("k8s_pod_metrics", { id, ns, name }),
  k8sNodeMetrics: (id: string) => invoke<K8sNodeMetrics[] | null>("k8s_node_metrics", { id }),
  k8sTable: (id: string, res: K8sResRef, ns: string | null, selector: string | null = null) =>
    invoke<K8sTable>("k8s_table", { id, res, ns, selector }),
  k8sList: (id: string, res: K8sResRef, ns: string | null, labelSelector: string | null = null, fieldSelector: string | null = null) =>
    invoke<K8sObject[]>("k8s_list", { id, res, ns, labelSelector, fieldSelector }),
  k8sGet: (id: string, res: K8sResRef, ns: string | null, name: string) => invoke<K8sObject>("k8s_get", { id, res, ns, name }),
  k8sGetYaml: (id: string, res: K8sResRef, ns: string | null, name: string) => invoke<string>("k8s_get_yaml", { id, res, ns, name }),
  k8sReplaceYaml: (id: string, res: K8sResRef, ns: string | null, name: string, yaml: string, dryRun: boolean) =>
    invoke<K8sObject>("k8s_replace_yaml", { id, res, ns, name, yaml, dryRun }),
  k8sApplyYaml: (id: string, yaml: string, ns: string | null, dryRun: boolean, force: boolean) =>
    invoke<K8sApplyResult[]>("k8s_apply_yaml", { id, yaml, ns, dryRun, force }),
  k8sDelete: (id: string, res: K8sResRef, ns: string | null, name: string, force = false) =>
    invoke<void>("k8s_delete", { id, res, ns, name, force }),
  k8sScale: (id: string, res: K8sResRef, ns: string, name: string, replicas: number) =>
    invoke<void>("k8s_scale", { id, res, ns, name, replicas }),
  k8sRestart: (id: string, res: K8sResRef, ns: string, name: string) => invoke<void>("k8s_restart", { id, res, ns, name }),
  k8sCronjobSuspend: (id: string, ns: string, name: string, suspend: boolean) =>
    invoke<void>("k8s_cronjob_suspend", { id, ns, name, suspend }),
  k8sCronjobTrigger: (id: string, ns: string, name: string) => invoke<string>("k8s_cronjob_trigger", { id, ns, name }),
  k8sNodeCordon: (id: string, name: string, cordon: boolean) => invoke<void>("k8s_node_cordon", { id, name, cordon }),
  k8sSecretData: (id: string, ns: string, name: string) => invoke<Record<string, string>>("k8s_secret_data", { id, ns, name }),
  k8sPodEnv: (id: string, ns: string, pod: string) => invoke<K8sEnvVar[]>("k8s_pod_env", { id, ns, pod }),
  /** 轉發目標實際落在哪個 Pod / 埠。 */
  k8sResolveTarget: (id: string, ns: string, target: string, port: number) =>
    invoke<[string, number]>("k8s_resolve_target", { id, ns, target, port }),
  k8sLogsOpen: (id: string, ns: string, pod: string, opts: K8sLogOptions, onOutput: Channel<ArrayBuffer>) =>
    invoke<string>("k8s_logs_open", { id, ns, pod, opts, onOutput }),
  /** cmd 空陣列 → 後端自動挑 bash / ash / sh。 */
  k8sExecOpen: (id: string, ns: string, pod: string, container: string, cmd: string[], cols: number, rows: number, onOutput: Channel<ArrayBuffer>) =>
    invoke<string>("k8s_exec_open", { id, ns, pod, container, cmd, cols, rows, onOutput }),
  k8sExecWrite: (streamId: string, dataB64: string) => invoke<void>("k8s_exec_write", { streamId, dataB64 }),
  k8sExecResize: (streamId: string, cols: number, rows: number) => invoke<void>("k8s_exec_resize", { streamId, cols, rows }),
  k8sStreamClose: (streamId: string) => invoke<void>("k8s_stream_close", { streamId }),
  /** localPort 0 = 由系統挑。 */
  k8sForwardOpen: (id: string, ns: string, target: string, remotePort: number, localPort: number) =>
    invoke<K8sForwardInfo>("k8s_forward_open", { id, ns, target, remotePort, localPort }),
  k8sForwardList: (id: string | null) => invoke<K8sForwardInfo[]>("k8s_forward_list", { id }),
  k8sForwardClose: (forwardId: string) => invoke<void>("k8s_forward_close", { forwardId }),

  // 壓力測試：後端另建一個 max_connections = threads 的專屬連線池（不佔用互動池），
  // 跑完即釋放。故傳的是 ConnectionConfig 而非連線 id（同 backupRun / testConnection 的路徑）。
  // 進行中的即時進度走 `stress-progress` 事件；runId 由前端產生，供事件對號與取消。
  stressRun: (runId: string, config: ConnectionConfig, plan: StressPlan) =>
    invoke<StressReport>("stress_run", { runId, config, plan }),
  stressCancel: (runId: string) => invoke<void>("stress_cancel", { runId }),

  // AI 助手：偵測供應商 / 送出問答（串流走 onAgentStream）/ 取消。provider 省略時後端預設 claude。
  // baseUrl 只有 API 供應商會用到；systemPrompt 是人設 + 選中的技能（四種供應商都吃）。
  agentDetect: (provider?: AgentProvider | null, baseUrl?: string | null) =>
    invoke<AgentStatus>("agent_detect", { provider: provider ?? null, baseUrl: baseUrl ?? null }),
  // 開一個看得見的終端機視窗跑官方安裝指令 / 登入；指令由後端決定，這裡只選動作。只開窗，不等它跑完。
  agentSetupTerminal: (provider: AgentProvider, action: "install" | "login") =>
    invoke<void>("agent_setup_terminal", { provider, action }),
  // 讀 CLI 目前綁定的帳號（約 1–3 秒，後端跑 `claude auth status` / `codex login status`）。
  agentAccount: (provider: AgentProvider) => invoke<AgentAccount>("agent_account", { provider }),
  // 登出 CLI（非互動、不開終端機），回傳更新後的帳號。注意：整台電腦共用同一份憑證。
  agentLogout: (provider: AgentProvider) => invoke<AgentAccount>("agent_logout", { provider }),
  // connectionId / database：附帶目前連線，讓助手能用唯讀資料庫工具自己查（見 dbtools）。
  // 不給就沒有資料庫工具，其餘行為完全不變；generate / edit 模式後端一律忽略。
  agentSend: (args: {
    reqId: string;
    prompt: string;
    sessionId?: string | null;
    model?: string | null;
    mode?: AgentMode | null;
    provider?: AgentProvider | null;
    baseUrl?: string | null;
    systemPrompt?: string | null;
    connectionId?: string | null;
    database?: string | null;
    /** DBA agent 模式的回合上限（人設的 maxTurns）。 */
    maxTurns?: number | null;
    /** 允許的唯讀資料庫工具（DBA 人設 / 隱私設定）；null = 全部。 */
    dbTools?: string[] | null;
  }) =>
    invoke<void>("agent_send", {
      reqId: args.reqId,
      prompt: args.prompt,
      sessionId: args.sessionId ?? null,
      model: args.model ?? null,
      mode: args.mode ?? null,
      provider: args.provider ?? null,
      baseUrl: args.baseUrl ?? null,
      systemPrompt: args.systemPrompt ?? null,
      connectionId: args.connectionId ?? null,
      database: args.database ?? null,
      maxTurns: args.maxTurns ?? null,
      dbTools: args.dbTools ?? null,
    }),
  agentCancel: (reqId: string) => invoke<void>("agent_cancel", { reqId }),

  // ---- AI 資源庫（人設 / 技能 / 提示範本）：分層、覆蓋與 lint 都在後端，這裡只拿快照 ----
  aiLibraryLoad: () => invoke<import("./aiLibrary").LibrarySnapshot>("ai_library_load"),
  aiLibrarySave: (req: import("./aiLibrary").LibSaveRequest) =>
    invoke<import("./aiLibrary").LibrarySnapshot>("ai_library_save", { req }),
  aiLibraryCopy: (kind: import("./aiLibrary").LibKind, name: string, newName: string, layer: string) =>
    invoke<import("./aiLibrary").LibrarySnapshot>("ai_library_copy", { kind, name, newName, layer }),
  aiLibraryDelete: (kind: import("./aiLibrary").LibKind, name: string, layer: string, lang?: string | null) =>
    invoke<import("./aiLibrary").LibrarySnapshot>("ai_library_delete", { kind, name, layer, lang: lang ?? null }),
  aiLibrarySettingsSet: (settingsValue: import("./aiLibrary").AiLibrarySettings) =>
    invoke<import("./aiLibrary").LibrarySnapshot>("ai_library_settings_set", { settingsValue }),
  aiLibraryReveal: (path?: string | null) => invoke<void>("ai_library_reveal", { path: path ?? null }),
  aiLibrarySyncPlan: () => invoke<import("./aiLibrary").SyncPlan>("ai_library_sync_plan"),
  aiLibrarySyncApply: () => invoke<import("./aiLibrary").SyncReport>("ai_library_sync_apply"),

  // ---- MCP 設定：把 dbk 接到 Claude Code / Codex / Cursor / VS Code…（核心在 mcp_setup.rs，與 `dbk mcp config|install` 共用）----
  mcpSetupInfo: () => invoke<import("./mcpSetup").McpSetupInfo>("mcp_setup_info"),
  mcpSetupPreview: (req: import("./mcpSetup").McpSetupReq) =>
    invoke<import("./mcpSetup").McpPreview>("mcp_setup_preview", { req }),
  mcpSetupInstall: (req: import("./mcpSetup").McpSetupReq) =>
    invoke<import("./mcpSetup").McpInstallOutcome>("mcp_setup_install", { req }),
  mcpSetupUninstall: (req: import("./mcpSetup").McpSetupReq) => invoke<boolean>("mcp_setup_uninstall", { req }),
  // 背景 HTTP 伺服器（`dbk mcp --http`）：權杖只走環境變數；App 結束時自動關掉。
  mcpHttpStatus: () => invoke<import("./mcpSetup").McpHttpStatus>("mcp_http_status"),
  mcpHttpStart: (server: import("./mcpSetup").McpServerArgs, port?: number | null) =>
    invoke<import("./mcpSetup").McpHttpStatus>("mcp_http_start", { server, port: port ?? null }),
  mcpHttpStop: () => invoke<import("./mcpSetup").McpHttpStatus>("mcp_http_stop"),
  mcpHttpRotateToken: () => invoke<import("./mcpSetup").McpHttpStatus>("mcp_http_rotate_token"),

  // API 金鑰：只進 OS keychain，前端永遠拿不到明文（只能問「有沒有」）。
  // kind 是供應商 id（"anthropic-api" / "openai-api"）；key 傳空字串 = 刪除。
  llmKeySet: (kind: AgentProvider, key: string) => invoke<void>("llm_key_set", { kind, key }),
  llmKeyStatus: (kind: AgentProvider) => invoke<boolean>("llm_key_status", { kind }),
  // 取模型清單（同時當「測試連線」）。抓不到回空陣列，UI 退回手填。
  llmListModels: (kind: AgentProvider, baseUrl?: string | null) =>
    invoke<string[]>("llm_list_models", { kind, baseUrl: baseUrl ?? null }),
  // HTTP 供應商的對話歷史（落地於設定目錄）：清空對話 / 開新對話時一併刪掉，
  // 免得使用者以為畫面清乾淨了、磁碟上卻還留著夾帶查詢結果的歷史。
  agentSessionDelete: (sessionId: string) => invoke<void>("agent_session_delete", { sessionId }),
  agentSessionsClear: () => invoke<void>("agent_sessions_clear"),
  // 助手工作資料夾：供聊天輸入框的 `@file:` 補全與內容帶入（邊界同 read_file 工具）。
  agentWorkspaceFiles: (pattern?: string | null) =>
    invoke<string[]>("agent_workspace_files", { pattern: pattern ?? null }),
  agentWorkspaceRead: (path: string) => invoke<string>("agent_workspace_read", { path }),
  openAgentWorkspace: () => invoke<void>("open_agent_workspace"),
  openExternal: (url: string) => invoke<void>("open_external", { url }),

  // ---- 系統剪貼簿（後端讀寫；webview 的 navigator.clipboard 在 Linux / macOS 不可靠，見 clipboard.ts）----
  clipboardReadText: () => invoke<string>("clipboard_read_text"),
  clipboardWriteText: (text: string) => invoke<void>("clipboard_write_text", { text }),

  // ---- 自動更新（後端從 GitHub Release 下載安裝檔、驗 SHA-256、安裝後重新開啟 App）----
  // null = 這份 App 不支援自動安裝（macOS / 開發版 / 免安裝版）：改開 Release 頁面。
  updateSupport: () => invoke<UpdateSupport | null>("update_support"),
  updateInstall: (version: string, onProgress: Channel<UpdateProgress>) =>
    invoke<void>("update_install", { version, onProgress }),
  /** 下載中取消更新（更新對話框的「稍後」/ 關閉鈕）；後端停止下載且不會安裝或關閉 App。 */
  updateCancel: () => invoke<void>("update_cancel"),

  // ---- Windows 免安裝版的使用者變數（寫 HKCU\Environment，見 commands/winenv.rs）----
  // null = 不是 Windows 免安裝版（安裝版的 PATH 歸安裝程式管，macOS / Linux 沒有等價物）。
  userEnvSupport: () => invoke<UserEnvSupport | null>("user_env_support"),
  userEnvList: () => invoke<UserEnvVar[]>("user_env_list"),
  userEnvSet: (name: string, value: string) => invoke<void>("user_env_set", { name, value }),
  userEnvRemove: (name: string) => invoke<void>("user_env_remove", { name }),
  // 加進 / 移出使用者 PATH 的是執行檔所在目錄（後端自己決定，不吃前端給的路徑）。
  userEnvPath: (enable: boolean) => invoke<UserEnvSupport>("user_env_path", { enable }),

  // ---- SSH 終端機 / SFTP（DTO 見 sshTypes.ts；命令 / 事件契約見計畫）----
  // 主機清單：永不含密碼。存檔時密碼 / 密語另帶，非空才寫 keychain、空 = 保留原值（同 saveConnection 語意）。
  sshSessionsList: () => invoke<SshSessionsFile>("ssh_sessions_list"),
  sshSessionSave: (session: SshSession, password?: string | null, passphrase?: string | null) =>
    invoke<void>("ssh_session_save", { session, password: password ?? null, passphrase: passphrase ?? null }),
  sshSessionRemove: (id: string) => invoke<void>("ssh_session_remove", { id }),
  sshSessionsLayoutSave: (folders: SshFolder[], order: SshPlacement[]) =>
    invoke<void>("ssh_sessions_layout_save", { folders, order }),
  sshHasStoredPassword: (id: string) => invoke<boolean>("ssh_has_stored_password", { id }),
  // 本機終端機：輸出走 Channel（raw bytes → ArrayBuffer），與 SSH 終端同一套形狀。
  localTermShells: () => invoke<LocalShellList>("local_term_shells"),
  localTermOpen: (cols: number, rows: number, shell: string | undefined, onOutput: Channel<ArrayBuffer>) =>
    invoke<string>("local_term_open", { cols, rows, shell: shell ?? null, onOutput }),
  localTermWrite: (termId: string, dataB64: string) => invoke<void>("local_term_write", { termId, dataB64 }),
  localTermSendLine: (termId: string, line: string) => invoke<void>("local_term_send_line", { termId, line }),
  localTermResize: (termId: string, cols: number, rows: number) => invoke<void>("local_term_resize", { termId, cols, rows }),
  localTermClose: (termId: string) => invoke<void>("local_term_close", { termId }),
  // 連線：connId 由前端產（crypto.randomUUID），這樣 host key / 認證提問事件在 invoke 回來前就能過濾。
  // 會等到認證完成（含使用者回答提問）才 resolve；期間可用 sshDisconnect 取消。
  sshConnect: (connId: string, target: SshTargetRef) => invoke<SshConnInfo>("ssh_connect", { connId, target }),
  sshTest: (connId: string, target: SshTargetRef) => invoke<void>("ssh_test", { connId, target }),
  sshDisconnect: (connId: string) => invoke<void>("ssh_disconnect", { connId }),
  // 終端：輸出走 Channel（raw bytes → ArrayBuffer），每終端一條、有序、不廣播。
  sshTermOpen: (connId: string, cols: number, rows: number, onOutput: Channel<ArrayBuffer>) =>
    invoke<string>("ssh_term_open", { connId, cols, rows, onOutput }),
  sshTermWrite: (termId: string, dataB64: string) => invoke<void>("ssh_term_write", { termId, dataB64 }),
  // 送一整行（後端補 \r）：命令列輸入條與 AI「送到終端機」專用，獨立命令便於稽核。
  sshTermSendLine: (termId: string, line: string) => invoke<void>("ssh_term_send_line", { termId, line }),
  sshTermResize: (termId: string, cols: number, rows: number) => invoke<void>("ssh_term_resize", { termId, cols, rows }),
  sshTermClose: (termId: string) => invoke<void>("ssh_term_close", { termId }),
  sshHostkeyAnswer: (promptId: string, decision: SshHostKeyDecision) =>
    invoke<void>("ssh_hostkey_answer", { promptId, decision }),
  // answers = null 代表使用者取消（連線會以 SshCancelled 失敗）。
  sshAuthAnswer: (promptId: string, answers: string[] | null) => invoke<void>("ssh_auth_answer", { promptId, answers }),
  // SFTP：從同一條連線開 subsystem，不再問密碼；回 home 讓面板有起始路徑。
  sshSftpOpen: (connId: string) => invoke<SftpOpenInfo>("ssh_sftp_open", { connId }),
  sshSftpClose: (sftpId: string) => invoke<void>("ssh_sftp_close", { sftpId }),
  sshSftpList: (sftpId: string, path: string) => invoke<SftpEntry[]>("ssh_sftp_list", { sftpId, path }),
  sshSftpStat: (sftpId: string, path: string) => invoke<SftpEntry>("ssh_sftp_stat", { sftpId, path }),
  sshSftpMkdir: (sftpId: string, path: string) => invoke<void>("ssh_sftp_mkdir", { sftpId, path }),
  sshSftpRename: (sftpId: string, from: string, to: string) => invoke<void>("ssh_sftp_rename", { sftpId, from, to }),
  sshSftpRemove: (sftpId: string, path: string, recursive: boolean) =>
    invoke<void>("ssh_sftp_remove", { sftpId, path, recursive }),
  sshSftpReadText: (sftpId: string, path: string, maxBytes: number) =>
    invoke<SftpText>("ssh_sftp_read_text", { sftpId, path, maxBytes }),
  // Xftp「編輯」存檔：直接覆寫原檔（保留權限 / 擁有者）；createNew = 新增檔案（已存在即失敗）。回傳寫完後的屬性。
  sshSftpWriteText: (sftpId: string, path: string, content: string, createNew: boolean) =>
    invoke<SftpEntry>("ssh_sftp_write_text", { sftpId, path, content, createNew }),
  // chmod：只改權限位元（0o7777 以內），回傳變更後的屬性。
  sshSftpChmod: (sftpId: string, path: string, mode: number) => invoke<SftpEntry>("ssh_sftp_chmod", { sftpId, path, mode }),
  // 上下傳立即回 transfer_id，進度走 onSftpProgress；取消後不留 .part，其他失敗留著給下次續傳。
  // resume = 重試失敗的傳輸（斷點續傳：已傳完的略過、傳到一半的接著傳）。
  sshSftpDownload: (sftpId: string, remote: string, local: string, overwrite: boolean, resume = false) =>
    invoke<string>("ssh_sftp_download", { sftpId, remote, local, overwrite, resume }),
  sshSftpUpload: (sftpId: string, local: string, remote: string, overwrite: boolean, resume = false) =>
    invoke<string>("ssh_sftp_upload", { sftpId, local, remote, overwrite, resume }),
  // 多選批次（檔案 / 資料夾混合）：一個 transfer、依序傳、進度合併；onConflict 決定目的地已有同名時
  // 整批不開始 / 覆蓋 / 略過 / 續傳。完成事件的 message 是略過項目的摘要。
  sshSftpDownloadMany: (sftpId: string, remotes: string[], localDir: string, onConflict: SftpOnConflict) =>
    invoke<string>("ssh_sftp_download_many", { sftpId, remotes, localDir, onConflict }),
  sshSftpUploadMany: (sftpId: string, locals: string[], remoteDir: string, onConflict: SftpOnConflict) =>
    invoke<string>("ssh_sftp_upload_many", { sftpId, locals, remoteDir, onConflict }),
  // 下載前的同名檢查：names 裡哪些在 localDir 已經有了（與實際下載同一套 Windows 檔名轉換）。
  sshSftpLocalConflicts: (localDir: string, names: string[]) =>
    invoke<string[]>("ssh_sftp_local_conflicts", { localDir, names }),
  sshSftpCancel: (transferId: string) => invoke<void>("ssh_sftp_cancel", { transferId }),
  // SFTP 獨立視窗：一個終端機分頁一個，已經開著就叫到最前面（回 false）。分頁關閉時由主視窗收掉。
  sshSftpWindowOpen: (tabKey: string, title: string) => invoke<boolean>("ssh_sftp_window_open", { tabKey, title }),
  sshSftpWindowClose: (tabKey: string) => invoke<void>("ssh_sftp_window_close", { tabKey }),
  // ---- 檔案 / 資料夾 / 二進位比對（後端 commands/filecmp.rs；型別見 compareTypes.ts）----
  // 長工作帶前端產生的 jobId：進度走 onFcmpProgress，fcmpCancel(jobId) 取消（reject 的 code 是 ERR_COMPARE_CANCELLED）。
  fcmpScan: (jobId: string, left: SideSpec, right: SideSpec, opts: FolderOpts) =>
    invoke<FolderDiff>("fcmp_scan", { jobId, left, right, opts }),
  fcmpContentCheck: (jobId: string, scope: string, left: SideSpec, right: SideSpec, pairs: ContentPair[]) =>
    invoke<ContentResult[]>("fcmp_content_check", { jobId, scope, left, right, pairs }),
  fcmpSync: (jobId: string, scope: string, left: SideSpec, right: SideSpec, excludes: string[], ops: SyncOp[]) =>
    invoke<SyncReport>("fcmp_sync", { jobId, scope, left, right, excludes, ops }),
  fcmpCancel: (jobId: string) => invoke<void>("fcmp_cancel", { jobId }),
  fcmpBinaryDiff: (jobId: string, a: string, b: string) => invoke<BinDiff>("fcmp_binary_diff", { jobId, a, b }),
  // 回傳原始 bytes（ArrayBuffer），十六進位視圖分頁讀取用。
  fcmpReadBytes: (path: string, offset: number, len: number) =>
    invoke<ArrayBuffer>("fcmp_read_bytes", { path, offset, len }).then((b) => new Uint8Array(b)),
  cmpLocalStat: (path: string) => invoke<CmpStat>("cmp_local_stat", { path }),
  cmpLocalReadText: (path: string, maxBytes = 0) => invoke<CmpText>("cmp_local_read_text", { path, maxBytes }),
  // expectedMtime 給了而檔案已被別人改過 → reject（code ERR_COMPARE_CONFLICT）；不帶就直接覆蓋。
  cmpLocalWriteText: (path: string, content: string, expectedMtime: number | null) =>
    invoke<CmpStat>("cmp_local_write_text", { path, content, expectedMtime }),
  // 遠端檔 → 這個比對分頁的暫存資料夾（scope = 分頁鍵），回傳本機副本路徑與遠端當下的屬性。
  cmpFetch: (jobId: string, scope: string, sftpId: string, remote: string) =>
    invoke<CmpFetched>("cmp_fetch", { jobId, scope, sftpId, remote }),
  cmpPut: (jobId: string, sftpId: string, local: string, remote: string, expectedMtime: number | null, expectedSize: number | null) =>
    invoke<CmpStat>("cmp_put", { jobId, sftpId, local, remote, expectedMtime, expectedSize }),
  cmpRelease: (scope: string) => invoke<void>("cmp_release", { scope }),
  // 使用者金鑰（Xshell 的「使用者金鑰管理員」）：檢視任何格式的私鑰（含 keystore:<id>）、金鑰庫 CRUD、產生、匯出。
  sshKeyInspect: (source: SshKeySource, passphrase: string | null, certificatePath: string | null) =>
    invoke<SshKeyInspect>("ssh_key_inspect", { source, passphrase, certificatePath }),
  sshKeysList: () => invoke<SshStoredKey[]>("ssh_keys_list"),
  sshKeyImport: (source: SshKeySource, passphrase: string | null, newPassphrase: string | null, name: string | null) =>
    invoke<SshKeyImportOutcome>("ssh_key_import", { source, passphrase, newPassphrase, name }),
  sshKeyGenerate: (algorithm: SshKeyGenAlgorithm, comment: string, passphrase: string | null, name: string | null) =>
    invoke<SshStoredKey>("ssh_key_generate", { algorithm, comment, passphrase, name }),
  sshKeyRename: (id: string, name: string) => invoke<void>("ssh_key_rename", { id, name }),
  sshKeyRemove: (id: string) => invoke<void>("ssh_key_remove", { id }),
  sshKeyPublic: (id: string) => invoke<string>("ssh_key_public", { id }),
  sshKeyExport: (id: string, dest: string) => invoke<void>("ssh_key_export", { id, dest }),
  sshKeyAttachCert: (id: string, source: SshKeySource) => invoke<SshCertInfo>("ssh_key_attach_cert", { id, source }),
  // 匯入主機：只讀出候選主機（~/.ssh/config 或 .xsh 資料夾），勾選後走一般的 sshSessionSave。
  sshImportScan: (kind: SshHostImportKind, path: string | null) => invoke<SshImportScan>("ssh_import_scan", { kind, path }),
  // 終端機工作階段記錄：truncate = 開始記錄（清空重寫），否則追加。
  sshSessionLogWrite: (path: string, text: string, truncate: boolean) => invoke<void>("ssh_session_log_write", { path, text, truncate }),
  // SSH 操作紀錄（指令 / 檔案動作 / 連線）。檔案動作與連線由後端自己記，前端只送指令。
  sshOplogCommand: (entry: { conn_id: string; detail: string; ts?: number; cwd?: string | null; source?: string }) =>
    invoke<void>("ssh_oplog_command", { entry }),
  sshOplogQuery: (query: SshOpQuery) => invoke<SshOpPage>("ssh_oplog_query", { query }),
  sshOplogConfig: () => invoke<SshOpLogInfo>("ssh_oplog_config"),
  sshOplogConfigSet: (config: SshOpLogConfig) => invoke<SshOpLogInfo>("ssh_oplog_config_set", { config }),
  sshOplogClear: () => invoke<void>("ssh_oplog_clear"),
  sshOplogReveal: () => invoke<void>("ssh_oplog_reveal"),
  sshImportDefaultPath: (kind: SshHostImportKind) => invoke<string | null>("ssh_import_default_path", { kind }),

  // ---- 遠端桌面（RDP / VNC；DTO 見 rdTypes.ts）----
  // 主機清單：永不含密碼。存檔時密碼另帶，非空才寫 keychain、空 = 保留原值。
  rdSessionsList: () => invoke<RdSessionsFile>("rd_sessions_list"),
  rdSessionSave: (session: RdSession, password?: string | null) =>
    invoke<void>("rd_session_save", { session, password: password ?? null }),
  rdSessionRemove: (id: string) => invoke<void>("rd_session_remove", { id }),
  rdSessionsLayoutSave: (folders: RdFolder[], order: RdPlacement[]) =>
    invoke<void>("rd_sessions_layout_save", { folders, order }),
  rdHasStoredPassword: (id: string) => invoke<boolean>("rd_has_stored_password", { id }),
  /** RustDesk「輸入作業系統密碼」：這台主機有沒有存、存 / 清除（null = 清除）、打過去（不給 = 用存的）。 */
  rdHasOsPassword: (id: string) => invoke<boolean>("rd_has_os_password", { id }),
  rdOsPasswordSet: (id: string, password: string | null) => invoke<void>("rd_os_password_set", { id, password }),
  rdInputOsPassword: (connId: string, password?: string) =>
    invoke<void>("rd_input_os_password", { connId, password: password ?? null }),
  /**
   * RustDesk 檔案傳輸：另開一條傳檔連線（`connId` 由前端產生，登入提示的事件對得上；之後檔案面板拿它 `sshSftpOpen`）。
   * `via` = 同一台的畫面連線，借它登入成功的密碼。回傳對方的家目錄。
   */
  rdFilesConnect: (connId: string, target: RdTargetRef, via?: string) =>
    invoke<string>("rd_files_connect", { connId, target, via: via ?? null }),
  rdFilesDisconnect: (connId: string) => invoke<void>("rd_files_disconnect", { connId }),
  /** 列本機資料夾（檔案傳輸的左窗格）。沒給 = 家目錄；Windows 上空字串 = 磁碟機清單。 */
  localListDir: (path?: string | null) => invoke<LocalListing>("local_list_dir", { path: path ?? null }),
  // .rdp 檔原始位元組（mstsc 存成 UTF-16LE；解碼 / 解析在 rdpFile.ts）。
  rdReadRdpFile: (path: string) => invoke<number[]>("rd_read_rdp_file", { path }),
  // 連線：等到認證完成（含使用者回答提問）才 resolve；輸出走 onOutput（VNC = RFB 位元組、RDP = rdFrames 的 record）。
  // width / height = 分頁可用像素（RDP 初始解析度），scale = devicePixelRatio × 100。
  rdConnect: (connId: string, target: RdTargetRef, width: number, height: number, scale: number, onOutput: Channel<ArrayBuffer>) =>
    invoke<RdConnInfo>("rd_connect", { connId, target, width, height, scale, onOutput }),
  rdDisconnect: (connId: string) => invoke<void>("rd_disconnect", { connId }),
  rdCertAnswer: (promptId: string, decision: RdCertDecision) => invoke<void>("rd_cert_answer", { promptId, decision }),
  // answer = null 代表取消（連線以 RdCancelled 失敗）。
  rdAuthAnswer: (promptId: string, answer: RdAuthAnswer | null) => invoke<void>("rd_auth_answer", { promptId, answer }),
  // 前端 → 後端的高頻資料走 raw body（不經 JSON / base64），conn id 放 header。
  rdWrite: (connId: string, bytes: Uint8Array) => invoke<void>("rd_write", bytes, { headers: { "x-rd-conn": connId } }),
  rdInput: (connId: string, bytes: Uint8Array) => invoke<void>("rd_input", bytes, { headers: { "x-rd-conn": connId } }),
  rdFrameAck: (connId: string, seq: number) => invoke<void>("rd_frame_ack", { connId, seq }),
  rdResize: (connId: string, width: number, height: number, scale: number) =>
    invoke<void>("rd_resize", { connId, width, height, scale }),
  rdRefresh: (connId: string) => invoke<void>("rd_refresh", { connId }),
  rdSendKeys: (connId: string, combo: string) => invoke<void>("rd_send_keys", { connId, combo }),
  // 本機剪貼簿文字交給遠端（RDP；VNC 由 noVNC 自己同步）。
  rdClipboardSet: (connId: string, text: string) => invoke<void>("rd_clipboard_set", { connId, text }),
  // 本機系統剪貼簿（後端讀寫：webview 的 navigator.clipboard.readText 會跳權限詢問、搶走遠端畫面的焦點）。
  rdClipboardRead: () => invoke<string | null>("rd_clipboard_read"),
  // 本機剪貼簿的變更序號（Windows；其他平台 null）：沒變就不必讀。
  rdClipboardSeq: () => invoke<number | null>("rd_clipboard_seq"),
  // 切換本機的 CapsLock（RustDesk 虛擬鍵盤跟作業系統連動）；只有 Windows 切得了，其他平台回 false。
  rdToggleCapsLock: () => invoke<boolean>("rd_toggle_caps_lock"),
  rdClipboardWrite: (text: string) => invoke<void>("rd_clipboard_write", { text }),
  // 錄影：MediaRecorder 每秒一段（raw body），後端依序寫進錄影資料夾的檔案；結束回傳路徑（沒錄到東西 → null）。
  rdRecordStart: (name: string) => invoke<{ id: string; path: string }>("rd_record_start", { name }),
  rdRecordWrite: (id: string, bytes: Uint8Array) => invoke<void>("rd_record_write", bytes, { headers: { "x-rec-id": id } }),
  rdRecordStop: (id: string) => invoke<string | null>("rd_record_stop", { id }),
  /** 在檔案總管開啟錄影 / 截圖資料夾（只收這兩個資料夾裡的檔案）。 */
  rdRecordReveal: (path: string) => invoke<void>("rd_record_reveal", { path }),
  // 截圖：PNG 當 raw body，後端存進截圖資料夾（主機名稱只用來取檔名；header 只收 ASCII 所以先編碼）。回傳路徑。
  rdScreenshotSave: (name: string, png: Uint8Array) =>
    invoke<string>("rd_screenshot_save", png, { headers: { "x-shot-name": encodeURIComponent(name) } }),
  // 視窗層級全螢幕（WebView2 的 HTML Fullscreen API 只填滿 webview）。
  rdSetFullscreen: (on: boolean) => invoke<void>("rd_set_fullscreen", { on }),
  // 全螢幕時攔 Win / Alt+Tab / Alt+F4 / Ctrl+Esc 轉給這條連線（null = 停止）；攔到的鍵走 onRdGrabKey。
  rdKeyboardGrab: (connId: string | null) => invoke<void>("rd_keyboard_grab", { connId }),
};

// ---------------------------------------------------------------------------
// 預存程序整合測試（sp-test）：核心在 src-tauri/src/sptest，與 dbk sp-test 共用。
// ---------------------------------------------------------------------------

export interface SpTestEngineRef { conn_id: string; database: string }
export type SpTestMode = "assert" | "record" | "golden" | "diff";
export interface SpTestFileEntry { name: string; path: string; text: string; errors: string[] }
export interface SpTestProgress {
  run_id: string; file: string; scenario: string; case?: string; step?: string;
  phase: string; engine?: string; verdict?: string; index: number; total: number;
}
export interface SpTestDifference { kind: string; where: string; expected?: string; actual?: string; note?: string }
export interface SpTestStepReport { label: string; kind: string; outcomes: Record<string, unknown>; differences: SpTestDifference[] }
export type SpTestVerdict =
  | "pass" | "fail" | "error" | "seed_error" | "skipped" | "mismatch" | "error_on_one_side" | "both_error" | "perf_fail";
export interface SpTestScenarioReport {
  id: string; case?: string; verdict: SpTestVerdict; mode_used: string; elapsed_ms: number;
  skipped?: string; error?: string; steps: SpTestStepReport[];
}
export interface SpTestFileReport { file: string; mode: string; targets: string[]; started_at: string; scenarios: SpTestScenarioReport[] }

export const spTest = {
  loadDir: (dir: string) => invoke<SpTestFileEntry[]>("sp_test_load_dir", { dir }),
  saveFile: (path: string, text: string) => invoke<string[]>("sp_test_save_file", { path, text }),
  validate: (text: string) => invoke<string[]>("sp_test_validate", { text }),
  inspect: (id: string, database: string, routine: string) => invoke<unknown>("sp_test_inspect", { id, database, routine }),
  /** 測試檔骨架（同 `dbk sp-test init`）：前置資料、參數、每個錯誤分支一個 skip 情境。 */
  scaffold: (id: string, database: string, routine: string) => invoke<string>("sp_test_scaffold", { id, database, routine }),
  testgenPrompt: (id: string, database: string, routine: string, lang: string | null) =>
    invoke<string>("sp_test_testgen_prompt", { id, database, routine, lang }),
  run: (args: {
    runId: string; targets: SpTestEngineRef[]; files: { name: string; text: string }[]; mode: SpTestMode;
    goldenDir?: string | null; only?: string[] | null; tags?: string[] | null; rowCap?: number | null;
  }) => invoke<SpTestFileReport[]>("sp_test_run", args),
  cancel: (runId: string) => invoke<void>("sp_test_cancel", { runId }),
  export: (dir: string, reports: SpTestFileReport[]) => invoke<[string, string]>("sp_test_export", { dir, reports }),
};
export function onSpTestProgress(runId: string, cb: (p: SpTestProgress) => void): Promise<UnlistenFn> {
  return listen<SpTestProgress>("sp-test-progress", (e) => {
    if (e.payload.run_id === runId) cb(e.payload);
  });
}
