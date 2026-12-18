import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { api, hostLabel, isContainerKind, onKafkaAlert, isProdConn, missingCredentials, ConnectionConfig, ConnGroup, DbKind, KIND_META, PoolStatus, QueryResult, TableInfo, RoutineInfo, type AppLockStatus, type ExportFormat, type SearchHit, type ErRelation, type LocalShellInfo, type LocalShellList } from "./api";
import { useStore, type SelectedNode } from "./store";
import { useConnFileSync } from "./useConnFileSync";
import { useVirtualRows } from "./useVirtualRows";
import { formatRemaining } from "./connReadonly";
import { useTheme } from "./theme";
import { LANGUAGES, t, useLang, useT, type Lang } from "./i18n";
import { APP_NAME } from "./brand";
import { EDITOR_THEMES, getEditorThemeDef, type EditorThemeId } from "./editorThemes";
import { createPortal } from "react-dom";
import TableView, { CellInspector } from "./TableView";
import { parseEditTarget } from "./queryEditTarget";
import InfoPanel from "./InfoPanel";
import AssistantPanel from "./AssistantPanel";
import AiSettingsDialog from "./AiSettingsDialog";
import type { SqlSubmit, SqlEditorHandle } from "./SqlEditor";
import { invalidateSchemaCache, useSqlSchemaState } from "./useSqlSchema";
import { SchemaCacheBadge } from "./SchemaCacheBadge";
import { SchemaCacheSettings } from "./SchemaCacheSettings";
import { useAssistant } from "./assistant";
import type { PaletteItem } from "./CommandPalette";
import lazyOverlay from "./ui/lazyOverlay";
import { useColWidths, ColResizer } from "./ui/useColWidths";
import { buildDiscoverUrl, countRawClauses } from "./kibanaUrl";
import { loadConnColors, persistConnColors, setConnColor, CONN_COLOR_PALETTE } from "./connColors";
import {
  COLLAPSED_KEY, connPlacements, groupsOfKind, mergeKindLayout, splitGroupsByKind, toPlacements,
} from "./connGroups";
import { loadSet, moveItem, saveSet, type Placement } from "./sidebarGroups";
import GroupedSection, { HeaderButton, moveTargets, type ItemDnd } from "./sidebar/GroupedSection";
import { kindIcon } from "./kindIcons";
import { containerDbNode, containerObjIcon, containerObjTitle, k8sKindIcon } from "./containerTree";
import { k8sFolderMenu, k8sItemMenu, k8sNamespaceMenu, type K8sMenuNode } from "./k8sMenus";
import { useK8sUi } from "./k8sActions";
import K8sDialogs from "./K8sDialogs";
import { CLUSTER_DB as K8S_CLUSTER_DB, CLUSTER_TREE_KINDS as K8S_CLUSTER_TREE_KINDS, FOLDER_LABEL as K8S_FOLDER_LABEL, TREE_KINDS as K8S_TREE_KINDS, splitTreeName } from "./k8sModel";
import { dockerItemMenu, harborItemMenu, registryItemMenu } from "./dockerMenus";
import { useConnPrefill, useDockerPullRequest } from "./connPrefill";
import type {
  RegistryInfoPanel as RegistryInfoPanelT, HarborOverviewPanel as HarborOverviewPanelT, HarborProjectPanel as HarborProjectPanelT,
} from "./RegistryPanels";
import { SquareTerminal, GitCompareArrows, FileDiff as FileDiffIcon, FolderTree as FolderTreeIcon, Binary as BinaryIcon } from "lucide-react";
import type { CompareMode, CompareTab } from "./compareTabs";
import { useResizable, Splitter } from "./ui/resizable";
import { tabOrder, type SshTab } from "./sshTabs";
import { isFtpHost, type SshSession } from "./sshTypes";
import { useSshSessions, sessionLabel } from "./sshSessions";
import { useSshOpLog } from "./sshOpLogStore";
import type { ParsedSsh } from "./sshConnString";
import { useSshTerminals, termRegistry } from "./sshTerminals";
import { setSftpWindowsLocked } from "./sftpWindowBridge";
import { inTerminal, isAppReserved } from "./ui/keyScope";
import SshHostTree from "./SshHostTree";
import RdHostTree from "./RdHostTree";
import type { RdProtocol, RdSession } from "./rdTypes";
import type { RdTab } from "./rdTabs";
import { rdSessionLabel, useRdSessions } from "./rdSessions";
import { RD_META, rdIsLive, sendRdCommand, useRdStatus } from "./rdStatus";
import type { ParsedRd } from "./rdConnString";
import { decodeRdpFileBytes, parseRdpFile } from "./rdpFile";
import SshPrefsSettings from "./SshPrefsSettings";
import { TenonSettings, TenonDirectory } from "./TenonIntegration";
import { friendlyDbError } from "./dbErrors";
import { checkForUpdate, isNewer, autoCheckEnabled, setAutoCheckEnabled, isDismissed, useUpdateDialog, type UpdateInfo } from "./updateCheck";
import { loadPins, persistPins, togglePin, isPinned, removePinsForConn, type PinnedTable } from "./pins";
import { sqlStoreKey } from "./queryDrafts";
import { toast, uiChoose, uiConfirm, uiPrompt, UiHost, copyToClipboard, pickSaveFile, pickOpenFile } from "./ui";
import { askOtpCode } from "./otpGate";
import { isMongoWriteDsl } from "./mongoDsl";
import {
  QUERY_HISTORY_KEY, loadQueryHistory, pushQueryHistory,
  resultToTsv, resultToJson, resultToCsv, resultToMarkdown, fmtElapsed, fmtRelativeTime, type QueryHistoryEntry, splitSqlStatements, splitSqlStatementsWithRanges, splitTsqlBatches, splitForGuard, scopeTsqlBatches, statementAtOffset, tsqlStatementAtOffset, isDangerousStatement, isWriteStatement, isExplainWithWrite, sqlExportDialect, hasLeadingDbSwitch, isDangerousRedisCommand, isReadOnlyRedisCommand,
  rectToTsv, rectToMarkdown, rangeStats,
  quoteIdent, qualifiedName, selectTopSql, isMysqlFamily, supportsRoutines, supportsQueryEditorKind, supportsSchemaCompare,
  buildDropTable, buildDropView, buildDropRoutine, buildTruncateTable, buildRenameTable, buildDuplicateTable, isSystemDatabase,
  buildTableMaintenance, buildInsertAllRows, tableSizesSql,
  buildDeleteAllRows, buildInsertValues, buildGrantTemplate,
  formatSql, minifySql, transformKeywordCase, buildUseDatabase, hasExecutableSql,
  extractNamedParams, substituteNamedParams, paramLabel, isInternalKafkaTopic, suggestQueryName, buildCellUpdate, snippetBodyForKind,
} from "./sql";
import type { SavedQuery } from "./sql";
import { snapshotFileName } from "./compareModel";
import Select from "./ui/Select";
import { buildExplainJsonSql, explainStatements, parseExplainPlan, parseMssqlShowplan, parseSqlitePlan, planSummary, type PlanNode } from "./explain";
import { lintSql, MAX_SQL_CHARS as LINT_MAX_CHARS, type LintFinding, type LintSeverity } from "./sqlLint";
import { effectiveRedisDb } from "./redisUiFormat";
import { loadRedisDbNames, REDIS_DB_NAMES_KEY, redisDbLabel, serializeRedisDbNames, setRedisDbName, type RedisDbNames } from "./redisDbNames";
import { buildReviewPrompt, buildTunePrompt, collectSchemaContext } from "./aiReview";
import {
  buildCommentPrompt, buildConvertPrompt, buildExplainPlanPrompt, buildExplainPrompt,
  buildFixPrompt, buildInlineEditPrompt, buildOptimizePrompt, buildTestDataPrompt, MAX_TESTDATA_ROWS,
  resolveAiTarget, type AiActionId, type AiTarget,
} from "./aiActions";
import { aiActionItems, type AiActionAvailability } from "./AiActionMenu";
import { statementTables } from "./sqlContextComplete";
import type { MongoQueryEditorHandle } from "./MongoQueryEditor";
import type { ElasticQueryEditorHandle } from "./ElasticQueryEditor";
import { buildSqlNlPrompt, buildEsNlPrompt } from "./nlPrompt";
import { parseMongoExplain, withVerbosity, type MongoExplainModel } from "./mongoExplain";
import logoMark from "./assets/db-kit-hero.png";
import LockScreen from "./LockScreen";
import { AppLockSettings } from "./AppLockSettings";
import { WinEnvSettings } from "./WinEnvSettings";
import { useAutoLock } from "./autoLock";
import Icon from "./ui/Icon";
import {
  Button, EmptyState, MenuPanel, Modal, Field, IconButton, ModalViewControls, SearchableSelect, useModalView,
  setCodeFontSize, CODE_FONT_DEFAULT, CODE_FONT_MIN, CODE_FONT_MAX,
} from "./ui/index";
import { useUiFont, UI_FONT_STEPS } from "./uiFont";
import {
  Plug, Network, DatabaseBackup, Upload, Download, Sparkles, Keyboard, Moon,
  Database, ChevronRight, Table2, Eye, FunctionSquare, Cog, FileCode2,
  Search, Loader2, Pencil, Trash2, X, Play, Clock, ArrowUp, ArrowDown,
  Wand2, FlaskConical, Plus, MousePointerClick, Zap, History, FolderOpen, Save, Star,
  GitBranch, FileText, Blocks, FilePlus2, MoreHorizontal, Info, Lock, Square, Palette,
  ScanSearch, Copy, ChevronDown, Globe, Layers, Radio, Inbox, ExternalLink, Gauge,
  Type, AArrowDown, AArrowUp, ShieldCheck, Library, Unplug, PlugZap,
  type LucideIcon,
} from "lucide-react";
import { isMcpKind, useMcpDialog } from "./mcpSetup";
import { useShellAuto } from "./shellAuto";
import { supportsReviewRun } from "./reviewRun";
import { bootAiLibrary } from "./aiLibraryBoot";
import { reviewersFor } from "./dbaReview";
import type { DbaPrepared } from "./DbaReviewPane";

const DbaReviewPane = lazyOverlay(() => import("./DbaReviewPane"));
const SchemaReviewDialog = lazyOverlay(() => import("./SchemaReviewDialog"));

// ---- Lazy 載入（code splitting）：對話框 / 工具面板全部條件掛載，開啟時才抓 chunk，
//      首包只留 App shell + TableView + InfoPanel/AssistantPanel。CodeMirror 全家桶
//      隨 SqlEditor / MongoQueryEditor 的 chunk 延後載入（manualChunks 見 vite.config.ts）。----
const ConnectionDialog = lazyOverlay(() => import("./ConnectionDialog"));
const AiLibraryDialog = lazyOverlay(() => import("./AiLibraryDialog"));
const McpSetupDialog = lazyOverlay<{ embedded?: boolean; active?: boolean; presetConn?: string | null }>(() => import("./McpSetupDialog"));
const ExportConnectionsDialog = lazyOverlay(() => import("./ExportConnectionsDialog"));
const BackupDialog = lazyOverlay(() => import("./BackupDialog"));
const ErDiagram = lazyOverlay(() => import("./ErDiagram"));
const RedisStatus = lazyOverlay(() => import("./RedisStatus"));
const RedisConsole = lazyOverlay(() => import("./RedisConsole"));
const RedisMonitorPanel = lazyOverlay(() => import("./RedisMonitorPanel"));
const RedisOpsPanel = lazyOverlay(() => import("./RedisOpsPanel"));
const PubSubPanel = lazyOverlay(() => import("./PubSubPanel"));
const MongoOpsPanel = lazyOverlay(() => import("./MongoOpsPanel"));
const KafkaConsumerGroups = lazyOverlay(() => import("./KafkaConsumerGroups"));
const KafkaClusterOverview = lazyOverlay(() => import("./KafkaClusterOverview"));
const KafkaMonitorPanel = lazyOverlay(() => import("./KafkaMonitorPanel"));
const KafkaConnectPanel = lazyOverlay(() => import("./KafkaConnectPanel"));
const KafkaAclPanel = lazyOverlay(() => import("./KafkaAclPanel"));
const KafkaSchemaViewer = lazyOverlay(() => import("./KafkaSchemaViewer"));
const KafkaCreateTopicDialog = lazyOverlay(() => import("./KafkaCreateTopicDialog"));
const KafkaProduceDialog = lazyOverlay(() => import("./KafkaProduceDialog"));
const KafkaCsvProduceDialog = lazyOverlay(() => import("./KafkaCsvProduceDialog"));
const EsClusterOverview = lazyOverlay(() => import("./EsClusterOverview"));
const EsMappingViewer = lazyOverlay(() => import("./EsMappingViewer"));
const RabbitMqOverview = lazyOverlay(() => import("./RabbitMqOverview"));
const RabbitMqPublishDialog = lazyOverlay(() => import("./RabbitMqPublishDialog"));
const DockerOverview = lazyOverlay(() => import("./DockerOverview"));
const DockerPullDialog = lazyOverlay(() => import("./DockerPullDialog"));
// 具名匯出的面板：型別另外取（type-only import 不會把 chunk 拉進首包）。
const RegistryInfoPanel = lazyOverlay<ComponentProps<typeof RegistryInfoPanelT>>(() => import("./RegistryPanels").then((m) => ({ default: m.RegistryInfoPanel })));
const HarborOverviewPanel = lazyOverlay<ComponentProps<typeof HarborOverviewPanelT>>(() => import("./RegistryPanels").then((m) => ({ default: m.HarborOverviewPanel })));
const HarborProjectPanel = lazyOverlay<ComponentProps<typeof HarborProjectPanelT>>(() => import("./RegistryPanels").then((m) => ({ default: m.HarborProjectPanel })));
const NewKeyDialog = lazyOverlay(() => import("./NewKeyDialog"));
const CreateTableDialog = lazyOverlay(() => import("./CreateTableDialog"));
const ConnectionProperties = lazyOverlay(() => import("./ConnectionProperties"));
const TableProperties = lazyOverlay(() => import("./TableProperties"));
const RoutinesDialog = lazyOverlay(() => import("./RoutinesDialog"));
const SavedQueriesDialog = lazyOverlay(() => import("./SavedQueriesDialog"));
const ReviewRunDialog = lazyOverlay(() => import("./ReviewRunDialog"));
const DmlPreviewDialog = lazyOverlay(() => import("./DmlPreviewDialog"));
const SqlFileDialog = lazyOverlay(() => import("./SqlFileDialog"));
const ConnImportDialog = lazyOverlay(() => import("./ConnImportDialog"));
const SpTestDialog = lazyOverlay(() => import("./SpTestDialog"));
/** 預存程序整合測試支援的引擎（核心 sptest::session 有實作的）。 */
const SP_TEST_KINDS = new Set<string>(["mssql", "postgres", "mysql", "mariadb"]);
const CreateViewDialog = lazyOverlay(() => import("./CreateViewDialog"));
const ViewDesigner = lazyOverlay(() => import("./ViewDesigner"));
const ProcessListDialog = lazyOverlay(() => import("./ProcessListDialog"));
const ServerQueryDialog = lazyOverlay(() => import("./ServerQueryDialog"));
const UserManager = lazyOverlay(() => import("./UserManager"));
const DatabaseProperties = lazyOverlay(() => import("./DatabaseProperties"));
const CompareDialog = lazyOverlay(() => import("./CompareDialog"));
const SearchObjectsDialog = lazyOverlay(() => import("./SearchObjectsDialog"));
const AdvancedSearchDialog = lazyOverlay(() => import("./AdvancedSearchDialog"));
const ExportDialog = lazyOverlay(() => import("./ExportDialog"));
const ImportDialog = lazyOverlay(() => import("./ImportDialog"));
const DataDictionary = lazyOverlay(() => import("./DataDictionary"));
const DataGenerator = lazyOverlay(() => import("./DataGenerator"));
const QueryBuilder = lazyOverlay(() => import("./QueryBuilder"));
const StressDialog = lazyOverlay(() => import("./StressDialog"));
const TransferDialog = lazyOverlay(() => import("./TransferDialog"));
const DbTransferDialog = lazyOverlay(() => import("./DbTransferDialog"));
const CommandPalette = lazyOverlay(() => import("./CommandPalette"));
const AboutDialog = lazyOverlay(() => import("./AboutDialog"));
const UpdateDialog = lazyOverlay(() => import("./UpdateDialog"));
const DbDataDictionary = lazyOverlay(() => import("./DbDataDictionary"));
const TableCompareDialog = lazyOverlay(() => import("./TableCompareDialog"));
const DataCompareDialog = lazyOverlay(() => import("./DataCompareDialog"));
const ExplainPlan = lazyOverlay(() => import("./ExplainPlan"));
const MongoExplainPlan = lazyOverlay(() => import("./MongoExplainPlan"));
// 需要 ref 轉發的編輯器：直接 React.lazy（lazy 對 forwardRef 透明），使用處手動包 Suspense。
const SqlEditor = lazy(() => import("./SqlEditor"));
const MongoQueryEditor = lazy(() => import("./MongoQueryEditor"));
const ElasticQueryEditor = lazy(() => import("./ElasticQueryEditor"));
const NlQueryBar = lazy(() => import("./NlQueryBar"));
// SSH 終端機分頁：常駐掛載（切分頁只切 display），所以不能走 lazyOverlay，用 React.lazy + 一次 Suspense。
const SshTerminalPane = lazy(() => import("./SshTerminalPane"));
// 本機終端機同 SSH：常駐掛載，切分頁只切 display，xterm buffer / shell 留著。
const LocalTerminalPane = lazy(() => import("./LocalTerminalPane"));
const FtpPane = lazy(() => import("./FtpPane"));
const ComparePane = lazy(() => import("./ComparePane"));
const CMP_TAB_ICON: Record<CompareMode, typeof FileDiffIcon> = { text: FileDiffIcon, folder: FolderTreeIcon, binary: BinaryIcon };
const SshSessionDialog = lazyOverlay(() => import("./SshSessionDialog"));
// 遠端桌面分頁同 SSH：常駐掛載，用 React.lazy（第一次開分頁才下載 RDP / VNC 畫面元件）。
const RdPane = lazy(() => import("./RdPane"));
const RdSessionDialog = lazyOverlay(() => import("./RdSessionDialog"));
const SshImportDialog = lazyOverlay(() => import("./SshImportDialog"));
const SshOpLogDialog = lazyOverlay(() => import("./SshOpLogDialog"));
// AI 動作（解釋 / 最佳化 / 修正 / 加註解 / 轉方言 / 測試資料）：差異預覽與選單都只在用到時載入。
const AiDiffDialog = lazyOverlay(() => import("./AiDiffDialog"));
const AiActionMenu = lazyOverlay(() => import("./AiActionMenu"));
const AiInlineInput = lazyOverlay(() => import("./AiInlineInput"));

// ---- 依選取的樹節點，組「新查詢分頁」的起始 SQL（對標 DataGrip / Navicat：在物件上開查詢即帶範圍）----
//  - 資料表 / 檢視：USE db;（mysql / external）或 SET search_path（postgres）＋ 一條可執行的「前 100 筆」SELECT（依方言 LIMIT / TOP / FETCH FIRST）；
//    sqlite 無多庫概念 → 僅 SELECT；mongo → find JSON；redis → 無此語意（回 undefined，開空白分頁）。
//  - 資料庫：僅 USE / search_path 前綴，游標留在空白處等使用者輸入。
//  - 連線 / 未選取：回 undefined（開乾淨空白分頁，僅切到該連線）。
function buildScopedSql(node: SelectedNode | null): string | undefined {
  if (!node || node.type === "connection") return undefined;
  const use = buildUseDatabase(node.kind, node.db); // sqlite / mongo / redis → null
  if (node.type === "database") return use ? `${use};\n\n` : undefined;
  // 資料表 / 檢視節點：
  if (node.kind === "mongo") {
    return JSON.stringify({ db: node.db, collection: node.table, filter: {} }, null, 2);
  }
  if (node.kind === "elastic") {
    return JSON.stringify({ index: node.table, query: { match_all: {} }, size: 200 }, null, 2);
  }
  if (node.kind === "redis" || node.kind === "kafka" || isContainerKind(node.kind)) return undefined;
  const select = selectTopSql(node.kind, qualifiedName(node.kind, node.db, node.table));
  return use ? `${use};\n\n${select}` : select;
}

// 依目前選取的樹節點開「新查詢分頁」：永遠開新分頁（不覆蓋現有編輯器內容），並切到該節點的連線。
// 工具列「新查詢」鈕與 Ctrl+N 共用此入口。
function openNodeScopedQueryTab() {
  const node = useStore.getState().selectedNode;
  useStore.getState().newQueryTab(buildScopedSql(node), node?.connId);
}

// useResizable / Splitter 搬到 ui/resizable.tsx（SSH 終端機的 SFTP 分割面板也要用），行為不變。
export default function App() {
  const t = useT();
  // null = 關閉；{ initial } = 開啟（initial 為 null 表新增、為連線表示編輯）
  // initialKind / groupId：從側欄某種類區塊（或它的群組右鍵選單）新增——直接選好類型，存檔後放進該群組。
  const [dialog, setDialog] = useState<{ initial: ConnectionConfig | null; prefill?: Partial<ConnectionConfig>; initialKind?: DbKind; groupId?: string | null } | null>(null);
  // 其他地方（Docker 容器右鍵 / 容器分頁）請求開一個預填好的新增連線對話框。
  const connPrefill = useConnPrefill((s) => s.prefill);
  useEffect(() => {
    if (!connPrefill) return;
    setDialog({ initial: null, prefill: connPrefill });
    useConnPrefill.getState().clear();
  }, [connPrefill]);
  // SSH 主機對話框：initial null = 新增（folderId 為預設資料夾）、否則編輯。
  // prefill = 新增連線對話框轉交過來的 ssh:// / sftp:// 字串。
  const [sshDialog, setSshDialog] = useState<{ initial: SshSession | null; folderId: string | null; prefill?: ParsedSsh | null } | null>(null);
  // 匯入 SSH 主機（~/.ssh/config、.xsh）：側欄 SSH 區塊沒有主機時不顯示，從新增 SSH 主機對話框進來。
  const [sshImportOpen, setSshImportOpen] = useState(false);
  // SSH 操作紀錄：終端機狀態列、側欄主機右鍵、設定都開得到，開關放在 useSshOpLog。
  const sshOpLogOpen = useSshOpLog((s) => s.open);
  const sshFolders = useSshSessions((s) => s.folders);
  // 遠端桌面主機對話框：同 sshDialog；protocol = 新增時預選的協定（KindPicker 點的卡片），prefill = 連線字串 / .rdp 檔。
  const [rdDialog, setRdDialog] = useState<{ initial: RdSession | null; folderId: string | null; protocol?: RdProtocol; prefill?: ParsedRd | null } | null>(null);
  const rdFolders = useRdSessions((s) => s.folders);
  const [backupOpen, setBackupOpen] = useState(false);
  const [erOpen, setErOpen] = useState(false);
  // 進階物件搜尋（全螢幕 Modal）：null = 關閉。放 App 級以便工具列 / 側欄 / 快捷鍵共用。
  const [advSearch, setAdvSearch] = useState<{ connId: string; kind: DbKind } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const updateDialogOpen = useUpdateDialog((s) => s.info !== null);
  const mcpOpen = useMcpDialog((s) => s.open);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 進階匯出連線（逐筆選連線 + 逐類選機密）。每次開啟都是全新狀態：路徑不記憶，
  // 必須現選 —— 見 ExportConnectionsDialog 檔頭。
  const [exportConnsOpen, setExportConnsOpen] = useState(false);
  const [connImportOpen, setConnImportOpen] = useState(false);
  // 啟動鎖定閘門：checking（查詢中）→ locked（需驗證）/ open（已解鎖或未設鎖）。
  const [lockState, setLockState] = useState<"checking" | "locked" | "open">("checking");
  // 鎖定設定（密碼 / 生物辨識 / 閒置分鐘數）。鎖定畫面要據此決定顯示哪幾種解法。
  const [lockStatus, setLockStatus] = useState<AppLockStatus | null>(null);
  // 閒置或手動觸發的「重新鎖定」。和冷啟動的 lockState 分開，因為兩者掛載語意相反：
  // 冷啟動是**還沒掛**主介面（早退），重新鎖定則是**疊在已掛載的主介面之上**——
  // 若比照冷啟動卸載整棵樹，查詢結果、開著的分頁、未存的 SQL 會一併蒸發。
  const [relocked, setRelocked] = useState(false);
  // 開場動畫狀態：show → leaving（淡出）→ done（卸載）。每次啟動只播一次；
  // prefers-reduced-motion 使用者直接跳過（原本只停動畫仍要乾等計時，形同懲罰）。
  const [splash, setSplash] = useState<"show" | "leaving" | "done">(() => {
    try {
      if (sessionStorage.getItem("dbkit:splashed")) return "done";
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "done";
      return "show";
    } catch { return "show"; }
  });
  const onSplashDone = () => {
    try { sessionStorage.setItem("dbkit:splashed", "1"); } catch {}
    setSplash("done");
  };
  const { connections, connGroups, connectedIds, activeId } = useStore();
  // 本機可用的 shell（後端掃 PATH / 常見安裝目錄 / 環境變數）：側欄「本機連線」列出可選。
  const [localShells, setLocalShells] = useState<LocalShellList | null>(null);
  useEffect(() => {
    let alive = true;
    api.localTermShells()
      .then((list) => { if (alive) setLocalShells(list); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const openLocalShell = useCallback((shell?: LocalShellInfo) => {
    useStore.getState().openLocalTab(
      shell
        ? { title: shell.label, shell: shell.id }
        : { title: t("本機終端機") },
    );
  }, [t]);
  const savedMgr = useStore((s) => s.savedMgr);
  const reviewRun = useStore((s) => s.reviewRun);
  const spTest = useStore((s) => s.spTest);
  const activeConn = connections.find((c) => c.id === activeId) ?? null;
  // 左側連線樹寬度：可拖曳分隔線調整，記憶於 localStorage。
  const sidebar = useResizable({
    storageKey: "dbkit:sidebarWidth",
    initial: 256, // 對應原本 w-64
    min: 180,
    max: () => Math.min(640, window.innerWidth * 0.6),
    axis: "x",
  });
  // ER 圖僅關聯式（MySQL 系 / PostgreSQL / SQLite / MSSQL / Oracle）支援外鍵關係；Mongo / Redis 不適用。
  const canEr =
    !!activeConn &&
    connectedIds.has(activeConn.id) &&
    (isMysqlFamily(activeConn.kind) || activeConn.kind === "postgres" || activeConn.kind === "sqlite" || activeConn.kind === "mssql" || activeConn.kind === "oracle");
  // 進階搜尋：連線已連上即可用（外部 / MSSQL 等由對話框內部依 kind gate 選項）。
  const canAdvSearch = !!activeConn && connectedIds.has(activeConn.id);

  // React 首屏（開場動畫或主介面）接手後，移除 index.html 的靜態骨架屏。
  useEffect(() => {
    const el = document.getElementById("boot-splash");
    if (el) requestAnimationFrame(() => el.remove());
  }, []);

  // AI 資源庫（人設 / 技能 / 提示範本）：啟動時載入後端快照，視窗取得焦點時重讀（團隊資料夾 git pull 後即生效）。
  useEffect(() => bootAiLibrary(), []);

  // 查詢防護（row cap / 逾時）：啟動時把 localStorage 設定同步到後端（後端內建預設 1000 / 關閉）。
  useEffect(() => {
    const g = loadQueryGuard();
    api.setQueryGuard(g.maxRows, g.timeoutMs).catch(() => {});
  }, []);

  // Kafka 告警：全域訂閱，面板未開也彈 toast（OS 通知另由後端送）。
  useEffect(() => {
    let un: (() => void) | undefined;
    onKafkaAlert((e) => toast.info(`Kafka 告警：${e.message}`)).then((u) => { un = u; });
    return () => un?.();
  }, []);

  // 全域快捷鍵 Ctrl/Cmd+Shift+G：開啟進階物件搜尋（有 modal 開啟時讓路；需已選取並連線）。
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "g" || e.key === "G")) {
        if (document.body.dataset.modalCount) return;
        if (inTerminal(e)) return; // 終端機內的 Ctrl+Shift+G 留給 shell

        if (!activeConn || !connectedIds.has(activeConn.id)) return;
        e.preventDefault();
        setAdvSearch({ connId: activeConn.id, kind: activeConn.kind });
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [activeConn, connectedIds]);

  // 啟動時並行發出鎖定狀態查詢與連線清單載入（清單本就不含密碼，僅暫存 promise；
  // 解鎖後才寫入 store，鎖定語意不變，省掉一段串行 IPC）。
  const savedConnsRef = useRef<Promise<ConnectionConfig[]> | null>(null);
  // 啟動時把 localStorage 還原出來的唯讀旗標補送給後端：否则重開 app 後，
  // 畫面是唯讀但後端守門是空的，Mongo DDL / query 寫入仍會成功。
  useEffect(() => {
    for (const [id, ro] of Object.entries(useStore.getState().readonlyConns)) {
      if (ro) void api.setConnReadonly(id, true).catch(() => {});
    }
  }, []);
  useEffect(() => {
    // 不要在這裡把失敗轉成空陣列：解鎖後會把 [] 寫進 store，看起來像連線全不見了。
    savedConnsRef.current = api.listSavedConnections();
    api
      .appLockStatus()
      .then((s) => {
        setLockStatus(s);
        // 密碼與生物辨識互相獨立，任一啟用就要擋。
        setLockState(s.password || s.biometric ? "locked" : "open");
      })
      .catch(() => setLockState("open"));
  }, []);

  // 設定對話框關閉後重讀一次：剛在裡面開 / 關了鎖，閒置自動鎖定的分鐘數要立刻跟上，
  // 不必等下次重開 app。
  useEffect(() => {
    if (settingsOpen || lockState !== "open") return;
    api.appLockStatus().then(setLockStatus).catch(() => {});
  }, [settingsOpen, lockState]);

  // 閒置自動重新鎖定。只在「已解鎖 + 有設鎖 + 有設分鐘數」時掛載；
  // 覆蓋層是疊上去而非卸載主介面，所以查詢結果與未存的 SQL 都會原封不動留著。
  useAutoLock(
    lockState === "open" && !relocked && (lockStatus?.password || lockStatus?.biometric)
      ? (lockStatus?.auto_lock_minutes ?? 0)
      : 0,
    () => setRelocked(true),
  );
  // SFTP 獨立視窗不在這個畫面裡，鎖定遮罩蓋不到：通知它們自己蓋上。
  useEffect(() => { setSftpWindowsLocked(relocked); }, [relocked]);

  // 解鎖後才把連線清單寫入 store（僅清單，不自動連線；密碼留在 keychain）。
  useEffect(() => {
    if (lockState !== "open") return;
    (savedConnsRef.current ?? api.listSavedConnections())
      .then((saved) =>
        useStore
          .getState()
          .setConnections(saved.map((c) => ({ ...c, password: c.password ?? "" })))
      )
      .catch((e: any) => toast.error(t("讀取連線清單失敗：{msg}，已保留畫面上原有的連線。", { msg: e?.message ?? String(e) })));
    // 側欄群組與連線同源（connections.json），但分開取：舊版設定檔沒有群組，
    // 這裡失敗只代表「沒有群組」，不該連帶讓連線清單載不出來。
    api.listConnectionGroups()
      .then((gs) => useStore.getState().setConnGroups(gs))
      .catch(() => {});
    // SSH 主機清單另一份檔（ssh_sessions.json），同樣解鎖後才載、失敗不影響資料庫連線。
    void useSshSessions.getState().load();
    // 遠端桌面主機（remote_desktops.json）同理。
    void useRdSessions.getState().load();
  }, [lockState]);

  // 切回視窗時重讀連線清單：`dbk conn add` / `conn remove`（常是 AI 代理人下的）不必重開 App 就看得到。
  useConnFileSync(lockState === "open");

  // 啟動時套用目前變體的整套 --c-* CSS 變數（與 index.html 防閃爍腳本的 .light 類別互補）。
  useEffect(() => {
    useTheme.getState().setThemeId(useTheme.getState().themeId);
  }, []);

  // F1 切換快捷鍵說明。說明面板自己也是 Modal（會設定 modalCount），
  // 所以「再按一次 F1 關閉」必须優先於「有對話框就不要疊新面板」的守門。
  const helpOpenRef = useRef(helpOpen);
  helpOpenRef.current = helpOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "F1") return;
      e.preventDefault();
      if (helpOpenRef.current) { setHelpOpen(false); return; }
      if (document.body.dataset.modalCount) return;
      setHelpOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 開場動畫：每次啟動固定 1.5s（不分首次），並扣掉 bundle 載入已流逝的時間
  //（骨架屏 + splash 的總感知時間不疊加）；按任意鍵可直接跳過（點擊由 SplashScreen onSkip 處理）。
  useEffect(() => {
    if (splash !== "show") return;
    const full = 1500;
    const timer = setTimeout(() => setSplash("leaving"), Math.max(300, full - performance.now()));
    const skip = () => setSplash("leaving");
    window.addEventListener("keydown", skip);
    return () => { clearTimeout(timer); window.removeEventListener("keydown", skip); };
  }, [splash]);

  // 加密匯出連線：範圍（哪些連線）、機密類別、passphrase、輸出路徑全部在 ExportConnectionsDialog
  // 內決定 —— 這裡只做「有沒有東西可匯出」的前置檢查。
  const exportConnections = () => {
    const empty = useStore.getState().connections.length === 0
      && useSshSessions.getState().sessions.length === 0
      && useRdSessions.getState().sessions.length === 0;
    if (empty) { toast.info(t("沒有可匯出的連線")); return; }
    setExportConnsOpen(true);
  };
  // 從加密檔匯入連線：輸入 passphrase 解密，機密寫回 keychain、設定 upsert，再重載連線清單。
  const importConnections = async () => {
    // 兩種來源：db-kit 自己的加密匯出檔，或其他工具（DBeaver / DataGrip / .ncx）的連線設定。
    const from = await uiChoose(t("要從哪裡匯入連線？"), {
      title: t("匯入連線"),
      confirmText: t("db-kit 加密匯出檔"),
      altText: t("其他工具（DBeaver / DataGrip / .ncx）"),
    });
    if (from === null) return;
    if (from === "alt") { setConnImportOpen(true); return; }
    const path = await pickOpenFile([{ name: t("db-kit 加密連線"), extensions: ["dbkitenc"] }]);
    if (!path) return;
    const passphrase = await uiPrompt(t("輸入匯入檔的加密密碼（passphrase）"), { title: t("解密匯入連線"), confirmText: t("匯入") });
    if (!passphrase) return;
    try {
      const res = await api.importConnectionsEncrypted(path, passphrase);
      const saved = await api.listSavedConnections();
      useStore.getState().setConnections(saved.map((c) => ({ ...c, password: c.password ?? "" } as ConnectionConfig)));
      // 群組跟連線一起進來，側欄分區要一起刷新（否則新群組的連線會先落在「未分組」直到重啟）。
      // 不放進 fire-and-forget：群組沒刷新時，新匯入的連線會顯示在「未分組」直到重啟。
      const groups = await api.listConnectionGroups();
      useStore.getState().setConnGroups(groups);
      // SSH 主機 / 遠端桌面（連同資料夾）也在同一份檔裡：兩個側欄區塊一起重載。
      if (res.ssh > 0) void useSshSessions.getState().load();
      if (res.rd > 0) void useRdSessions.getState().load();
      const total = res.count + res.ssh + res.rd;
      if (total === 0) { toast.info(t("檔案內沒有連線")); return; }
      let msg = t("已匯入 {n} 個連線", { n: total });
      if (res.groups_added > 0) msg += t("，新增 {g} 個群組", { g: res.groups_added });
      if (res.prod_without_credentials > 0) {
        msg += t("；{p} 個 PROD 連線尚無帳密，連線前請先輸入帳號及密碼", { p: res.prod_without_credentials });
      }
      toast.success(msg);
    } catch (e: any) {
      toast.error(t("匯入失敗：{msg}", { msg: e?.message ?? t("passphrase 錯誤或檔案損毀") }));
    }
  };

  // 冷啟動閘門：未解鎖前只顯示開場動畫 + 鎖定畫面，不掛載主介面（避免鎖定時仍抓連線資料）。
  if (lockState !== "open") {
    return (
      <div className="h-full bg-app">
        {splash !== "done" && (
          <SplashScreen leaving={splash === "leaving"} onDone={onSplashDone} onSkip={() => setSplash("leaving")} />
        )}
        {/* 開場動畫播完才掛鎖定畫面：鎖定畫面（z-400）會蓋住開場動畫（z-200），同時掛載
            等於把 banner 藏掉；而且它一掛載就會自動跳 OS 生物辨識提示，那顆 modal 一彈出
            就沒人在看背景了。順序改成 banner → 鎖定 → 主介面，解鎖後直接進場不再等待。 */}
        {lockState === "locked" && lockStatus && splash === "done" && (
          <LockScreen status={lockStatus} onUnlock={() => setLockState("open")} />
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {splash !== "done" && (
        <SplashScreen leaving={splash === "leaving"} onDone={onSplashDone} onSkip={() => setSplash("leaving")} />
      )}
      {/* 重新鎖定：疊在主介面之上（不卸載），解鎖後查詢結果與未存的編輯內容都還在。 */}
      {relocked && lockStatus && (
        <LockScreen status={lockStatus} onUnlock={() => setRelocked(false)} />
      )}
      <Toolbar
        onNewConnection={() => setDialog({ initial: null })}
        onBackup={() => activeConn && setBackupOpen(true)}
        canBackup={!!activeConn}
        onEr={() => canEr && setErOpen(true)}
        canEr={canEr}
        onAdvSearch={() => activeConn && canAdvSearch && setAdvSearch({ connId: activeConn.id, kind: activeConn.kind })}
        canAdvSearch={canAdvSearch}
        onHelp={() => setHelpOpen(true)}
        onAbout={() => setAboutOpen(true)}
        onSettings={() => setSettingsOpen(true)}
        onExportConns={exportConnections}
        onImportConns={importConnections}
      />
      <div className="flex-1 flex min-h-0">
        <Sidebar
          width={sidebar.size}
          localShells={localShells}
          onOpenLocalShell={(shell) => openLocalShell(shell)}
          onEdit={(c) => setDialog({ initial: c })}
          onNewConnection={(kind, groupId) => setDialog({ initial: null, initialKind: kind, groupId })}
          onEditSsh={(s, folderId) => setSshDialog({ initial: s, folderId: folderId ?? null })}
          onEditRd={(s, folderId) => setRdDialog({ initial: s, folderId: folderId ?? null })}
          onImportRdp={() => void importRdpFile((prefill) => setRdDialog({ initial: null, folderId: null, prefill }))}
          onAdvSearch={(id, k) => setAdvSearch({ connId: id, kind: k })}
          onLockNow={lockStatus?.password || lockStatus?.biometric ? () => setRelocked(true) : null}
        />
        <Splitter axis="x" onPointerDown={sidebar.onPointerDown} />
        <MainArea
          onNewConnection={() => setDialog({ initial: null })}
          onNewSshSession={() => setSshDialog({ initial: null, folderId: null })}
          onNewLocalTerminal={() => openLocalShell()}
        />
        <InfoPanel />
        <AssistantPanel />
      </div>
      <StatusBar />
      {sshDialog && (
        <SshSessionDialog
          open
          initial={sshDialog.initial}
          folders={sshFolders}
          defaultFolderId={sshDialog.folderId}
          prefill={sshDialog.prefill}
          onImport={() => { setSshDialog(null); setSshImportOpen(true); }}
          onClose={() => setSshDialog(null)}
          onSaved={(s) => {
            // 對話框自己已寫入後端（含 keychain），這裡只要重讀清單。
            // 「更新」看的是 id 是否已存在（側欄「複製」會帶預填資料進來，那是新增）。
            const existed = useSshSessions.getState().sessions.some((x) => x.id === s.id);
            setSshDialog(null);
            void useSshSessions.getState().load();
            toast.success(existed ? t("SSH 主機已更新") : t("SSH 主機已儲存"));
          }}
        />
      )}
      {sshImportOpen && <SshImportDialog open onClose={() => setSshImportOpen(false)} />}
      {sshOpLogOpen && <SshOpLogDialog />}
      {rdDialog && (
        <RdSessionDialog
          open
          initial={rdDialog.initial}
          folders={rdFolders}
          defaultFolderId={rdDialog.folderId}
          defaultProtocol={rdDialog.protocol}
          prefill={rdDialog.prefill}
          onClose={() => setRdDialog(null)}
          onSaved={(s, connect) => {
            // 對話框已經透過 useRdSessions.save 寫入後端並更新清單。
            setRdDialog(null);
            toast.success(t("遠端桌面已儲存"));
            if (connect) openRdSessionTab(s);
          }}
        />
      )}
      {dialog && (
        <ConnectionDialog
          initial={dialog.initial}
          prefill={dialog.prefill}
          initialKind={dialog.initialKind}
          onClose={() => setDialog(null)}
          onNewSsh={(prefill) => { setDialog(null); setSshDialog({ initial: null, folderId: null, prefill }); }}
          onNewRemoteDesktop={(prefill, protocol) => { setDialog(null); setRdDialog({ initial: null, folderId: null, protocol, prefill }); }}
          onNewLocalTerminal={() => { setDialog(null); openLocalShell(); }}
          onSaved={async (c) => {
            try {
              await api.saveConnection(c);
              toast.success(dialog.initial ? t("連線已更新") : t("連線已儲存"));
            } catch (e: any) {
              toast.error(e?.message ?? t("儲存連線失敗"));
            }
            useStore.getState().addConnection(c);
            useStore.getState().setActive(c.id);
            // 從群組右鍵選單新增：放進那個群組（類型在對話框裡被改掉、群組不屬於這個類型就留在未分組）。
            const gid = dialog.groupId;
            if (!dialog.initial && gid) {
              const st = useStore.getState();
              if (st.connGroups.some((g) => g.id === gid && g.kind === c.kind)) {
                const conns = st.connections.map((x) => (x.id === c.id ? { ...x, group_id: gid } : x));
                st.setConnections(conns);
                api.saveConnectionLayout(st.connGroups, toPlacements(conns))
                  .catch((e) => toast.error(t("儲存群組排版失敗：{e}", { e: String(e) })));
              }
            }
            setDialog(null);
          }}
        />
      )}
      {backupOpen && activeConn && (
        <BackupDialog
          conn={activeConn}
          database={null}
          readonly={useStore.getState().readonlyConns[activeConn.id] === true}
          onClose={() => setBackupOpen(false)}
        />
      )}
      {erOpen && activeConn && canEr && (
        <ErDiagram connId={activeConn.id} onClose={() => setErOpen(false)} />
      )}
      {advSearch && (
        <AdvancedSearchDialog connId={advSearch.connId} kind={advSearch.kind} onClose={() => setAdvSearch(null)} />
      )}
      {connImportOpen && <ConnImportDialog onClose={() => setConnImportOpen(false)} />}
      {exportConnsOpen && (
        <ExportConnectionsDialog
          connections={connections}
          groups={connGroups}
          onClose={() => setExportConnsOpen(false)}
        />
      )}
      {helpOpen && <ShortcutsHelp onClose={() => setHelpOpen(false)} />}
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {updateDialogOpen && <UpdateDialog />}
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      {mcpOpen && <McpSetupDialog />}
      {savedMgr && (
        <SavedQueriesDialog
          seedSql={savedMgr.seedSql}
          editName={savedMgr.editName}
          onClose={() => useStore.getState().closeSavedManager()}
        />
      )}
      {reviewRun && (
        <ReviewRunDialog key={reviewRun.nonce} request={reviewRun}
          onClose={() => useStore.getState().closeReviewRun()} />
      )}
      {spTest && (
        <SpTestDialog key={spTest.nonce} request={spTest}
          onClose={() => useStore.getState().closeSpTest()} />
      )}
      <UiHost />
    </div>
  );

  function StatusBar() {
  const t = useT();
    const active = connections.find((c) => c.id === activeId);
    const isConnected = !!active && connectedIds.has(active.id);
    return (
      <div className="h-7 bg-panel border-t border-fg/10 px-3 flex items-center text-xs text-fg/40 gap-4 min-w-0">
        <span className="shrink-0">{APP_NAME}</span>
        {active && (
          <span
            className="flex items-center gap-1.5 min-w-0"
            title={`${KIND_META[active.kind].label} · ${hostLabel(active)}${isConnected ? t(" · 已連線") : t(" · 未連線")}`}
          >
            <span
              className={`shrink-0 flex ${isConnected ? "" : "text-fg/35"}`}
              style={isConnected ? { color: KIND_META[active.kind].color } : undefined}
            >
              <Icon icon={kindIcon(active.kind)} size={13} />
            </span>
            <span className="truncate">
              {KIND_META[active.kind].label} · {hostLabel(active)}
              {isConnected ? t(" · 已連線") : t(" · 未連線")}
            </span>
          </span>
        )}
        {isConnected && active && <PoolStatusBadge connId={active.id} />}
      </div>
    );
  }
}

// ---- 開場動畫：去背標誌進場 + 柔光暈 + 輪廓高光掃過，隨後淡出；點擊可跳過 ----
function SplashScreen({ leaving, onDone, onSkip }: { leaving: boolean; onDone: () => void; onSkip?: () => void }) {
  return (
    <div
      className={`splash${leaving ? " splash--leaving" : ""}`}
      onAnimationEnd={(e) => { if (e.animationName === "splash-fade-out") onDone(); }}
      onClick={onSkip}
      role="presentation"
    >
      <div className="splash__stage">
        <div className="splash__glow" />
        <div className="splash__logo-wrap" style={{ ["--logo-src" as string]: `url(${logoMark})` }}>
          <img src={logoMark} alt="MAGIDB Connect" className="splash__logo" draggable={false} />
          <div className="splash__shine" />
        </div>
      </div>
    </div>
  );
}

// ---- 查詢防護設定（row cap / 逾時）：UI 偏好層級，持久化於 localStorage，啟動與變更時同步後端 ----
const QUERY_GUARD_KEY = "dbkit:queryGuard";
interface QueryGuard { maxRows: number; timeoutMs: number; }
const DEFAULT_QUERY_GUARD: QueryGuard = { maxRows: 1000, timeoutMs: 0 };
function loadQueryGuard(): QueryGuard {
  try {
    const raw = localStorage.getItem(QUERY_GUARD_KEY);
    if (!raw) return DEFAULT_QUERY_GUARD;
    const p = JSON.parse(raw) as Partial<QueryGuard>;
    return {
      maxRows: Number.isFinite(p.maxRows) && (p.maxRows as number) >= 0 ? (p.maxRows as number) : DEFAULT_QUERY_GUARD.maxRows,
      timeoutMs: Number.isFinite(p.timeoutMs) && (p.timeoutMs as number) >= 0 ? (p.timeoutMs as number) : DEFAULT_QUERY_GUARD.timeoutMs,
    };
  } catch { return DEFAULT_QUERY_GUARD; }
}
function persistQueryGuard(g: QueryGuard) {
  try { localStorage.setItem(QUERY_GUARD_KEY, JSON.stringify(g)); } catch {}
  api.setQueryGuard(g.maxRows, g.timeoutMs).catch(() => {});
}

// 設定對話框：「啟動鎖定」（app-lock 閘門，不加密連線資料）與「查詢防護」（row cap / 逾時）。
//
// 啟動鎖定那段自成一個元件（AppLockSettings）並自帶存檔按鈕：它有密碼、生物辨識、閒置三組
// 互相獨立的設定，硬要塞進對話框底部那一顆共用的主按鈕，只會讓「啟用」到底在啟用什麼變得曖昧。
function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const [guard, setGuard] = useState<QueryGuard>(loadQueryGuard);
  const [autoUpdate, setAutoUpdate] = useState<boolean>(autoCheckEnabled);
  const [section, setSection] = useState<"general" | "appearance" | "security" | "ai" | "advanced">("general");
  // AI 與整合的二級選單；資源庫有未存修改時，離開前要先確認（與原本彈窗關閉時一致）。
  const [aiTab, setAiTab] = useState<"assistant" | "library" | "mcp" | "tenon">("assistant");
  const [aiLibDirty, setAiLibDirty] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(true);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) setAiLibDirty(false); }, [open]);
  // 切換設定分類 / AI 二級子頁時，右側內容捲回頂端（否則同一個 scroll container 會停在上一頁的位置）。
  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [open, section, aiTab]);
  const themeId = useTheme((s) => s.themeId);
  const setThemeId = useTheme((s) => s.setThemeId);
  const uiFontSize = useUiFont((s) => s.size);
  const setUiFontSize = useUiFont((s) => s.setSize);
  // 程式碼字級與跳窗標題列的 A− / A＋ 共用同一組全域偏好（見 ui/modalChrome）：
  // 這裡只是第二個遙控器，不持有自己的 state，兩邊調完立刻互相看得到。
  const { codeFontSize } = useModalView();
  // 介面字級的選項文案。刻度本身由 uiFont.ts 決定，這裡只負責措辭 —— 寫成字面
  // t("…") 才收得進 i18n 掃描（scripts/i18n-scan.mjs 只認字串字面值）；
  // 刻度日後增減時，沒對到的段會退回顯示 px 值而不是空白選項。
  const uiFontLabels: Record<number, string> = {
    12: t("特小"), 14: t("小"), 16: t("標準（預設）"),
    18: t("大"), 20: t("特大"), 22: t("超大"),
  };
  // 迷你預覽用的主題定義（統一後恆有值）。
  const previewDef = getEditorThemeDef(themeId);
  const updateGuard = (patch: Partial<QueryGuard>) => {
    setGuard((g) => {
      const merged = { ...g, ...patch };
      persistQueryGuard(merged);
      return merged;
    });
  };

  // 設定對話框改為「左導覽 + 右內容」：項目多時不必一直往下捲（issue #10）。
  const shellAuto = useShellAuto((s) => s.enabled);
  const setShellAuto = useShellAuto((s) => s.setEnabled);
  const navItems: { id: typeof section; label: string; icon: LucideIcon }[] = [
    { id: "general", label: t("一般"), icon: Globe },
    { id: "appearance", label: t("外觀"), icon: Palette },
    { id: "security", label: t("安全與查詢"), icon: ShieldCheck },
    { id: "ai", label: t("AI 與整合"), icon: Sparkles },
    { id: "advanced", label: t("進階"), icon: Cog },
  ];
  const aiTabs: { id: typeof aiTab; label: string; icon: LucideIcon }[] = [
    { id: "assistant", label: t("AI 助手"), icon: Sparkles },
    { id: "library", label: t("AI 資源庫"), icon: Library },
    { id: "mcp", label: t("MCP 伺服器"), icon: PlugZap },
    { id: "tenon", label: t("Tenon 裝置目錄"), icon: Network },
  ];
  // 資源庫的未存修改：切換任何設定分類 / 子頁或關閉設定前先確認，避免靜默丟掉編輯。
  const confirmDiscardAiLib = async () => {
    if (!(section === "ai" && aiTab === "library" && aiLibDirty)) return true;
    const ok = await uiConfirm(t("有未儲存的修改，要捨棄嗎？"), { title: t("未儲存的修改"), danger: true, confirmText: t("捨棄") });
    if (ok) setAiLibDirty(false);
    return ok;
  };
  const navigateSettings = async (fn: () => void) => {
    if (!(await confirmDiscardAiLib())) return;
    fn();
  };
  const closeSettings = async () => {
    if (!(await confirmDiscardAiLib())) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => void closeSettings()}
      title={t("設定")}
      icon={Cog}
      size={section === "ai" && aiTab === "library" ? "full" : "xl"}
      className="!h-[min(82vh,780px)]"
      bodyClassName="p-0 flex min-h-0"
      footer={<Button variant="ghost" onClick={() => void closeSettings()}>{t("關閉")}</Button>}
    >
      <div className="flex w-full min-h-0">
        <nav className="w-44 shrink-0 border-r border-fg/10 bg-app/30 p-2 space-y-1 overflow-auto"
          aria-label={t("設定分類")}>
          {navItems.map((n) => (
            <div key={n.id}>
              <button type="button"
                onClick={() => {
                  if (n.id === "ai") {
                    if (section !== "ai") {
                      void navigateSettings(() => { setSection("ai"); setAiMenuOpen(true); });
                    } else {
                      setAiMenuOpen((v) => !v);
                    }
                    return;
                  }
                  if (section !== n.id) void navigateSettings(() => setSection(n.id));
                }}
                aria-current={section === n.id ? "true" : undefined}
                aria-expanded={n.id === "ai" ? section === "ai" && aiMenuOpen : undefined}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded text-left text-sm ${
                  section === n.id ? "bg-accent/15 text-fg" : "text-fg/60 hover:bg-fg/5"
                }`}>
                <Icon icon={n.icon} size={15} /> {n.label}
                {n.id === "ai" && (
                  <Icon icon={ChevronRight} size={12} className={`ml-auto text-fg/35 transition-transform ${section === "ai" && aiMenuOpen ? "rotate-90" : ""}`} />
                )}
              </button>
              {n.id === "ai" && section === "ai" && aiMenuOpen && (
                <div className="mt-1 ml-3 pl-2 border-l border-fg/10 space-y-0.5">
                  {aiTabs.map((a) => (
                    <button key={a.id} type="button"
                      onClick={() => { if (aiTab !== a.id) void navigateSettings(() => setAiTab(a.id)); }}
                      aria-current={aiTab === a.id ? "true" : undefined}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left text-xs ${
                        aiTab === a.id ? "bg-accent/10 text-fg" : "text-fg/55 hover:bg-fg/5"
                      }`}>
                      <Icon icon={a.icon} size={13} /> {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div ref={contentRef} data-settings-content="" className={`flex-1 min-w-0 min-h-0 ${
          section === "ai" && aiTab === "library" ? "flex flex-col" : "overflow-auto p-5 space-y-4"
        }`}>
          {section === "general" && (
            <>
              <div className="space-y-3">
                <div className="text-sm font-medium text-fg/90 flex items-center gap-2">
                  <Icon icon={Globe} size={15} /> {t("語言")}
                </div>
                <p className="text-xs text-fg/50 leading-relaxed">
                  {t("介面語言，變更立即生效、不需重啟；後端錯誤訊息與 dbk 命令列輸出也會跟著切換。上方工具列亦可快速切換。")}
                </p>
                <Field label={t("介面語言")}>
                  <Select selectSize="md" value={lang}
                    onChange={(e) => { void setLang(e.target.value as Lang); }}>
                    {LANGUAGES.map((l) => (
                      <option key={l.id} value={l.id}>{l.label}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="pt-4 border-t border-fg/10 space-y-2">
                <label className="flex items-center gap-2 text-sm text-fg/80 cursor-pointer select-none">
                  <input type="checkbox" checked={autoUpdate}
                    onChange={(e) => { setAutoUpdate(e.target.checked); setAutoCheckEnabled(e.target.checked); }} />
                  {t("自動檢查更新")}
                </label>
                <p className="text-xs text-fg/50 leading-relaxed">
                  {t("每天最多向 GitHub 查一次最新版本（啟動 10 秒後開始，App 開著時也會定期檢查）。有新版會跳出更新視窗，按「立即更新」就會下載、安裝並自動重新開啟。離線 / 內網環境可關閉；「關於」對話框的手動檢查不受影響。")}
                </p>
              </div>
            </>
          )}

          {section === "appearance" && (
            <>
              <div className="space-y-3">
                <div className="text-sm font-medium text-fg/90 flex items-center gap-2">
                  <Icon icon={Palette} size={15} /> {t("主題")}
                </div>
                <p className="text-xs text-fg/50 leading-relaxed">
                  {t("整個 app 的配色與深淺（側欄 / 工具列 / 表格 / 對話框 / 編輯器 / AI 助手），變更立即生效。「光亮」為唯一的淺色配色，其餘皆為深色；上方工具列亦可快速切換。")}
                </p>
                <Field label={t("配色主題")}>
                  <Select selectSize="md" value={themeId}
                    onChange={(e) => setThemeId(e.target.value as EditorThemeId)}>
                    <option value="moonstone">{t("光亮")}</option>
                    <option value="amethyst">{t("暗黑")}</option>
                    {EDITOR_THEMES.filter((d) => d.id !== "moonstone" && d.id !== "amethyst").map((d) => (
                      <option key={d.id} value={d.id}>{t(d.label)}</option>
                    ))}
                  </Select>
                </Field>
                {previewDef && (
                  <div
                    className="rounded-md px-3 py-2 mono text-xs leading-relaxed border border-fg/10"
                    style={{ backgroundColor: previewDef.colors.bg, color: previewDef.colors.fg }}
                  >
                    <span style={{ color: previewDef.colors.keyword }}>SELECT</span> *{" "}
                    <span style={{ color: previewDef.colors.keyword }}>FROM</span> users{" "}
                    <span style={{ color: previewDef.colors.keyword }}>WHERE</span> name{" "}
                    <span style={{ color: previewDef.colors.operator }}>=</span>{" "}
                    <span style={{ color: previewDef.colors.string }}>'mark'</span>{" "}
                    <span style={{ color: previewDef.colors.keyword }}>AND</span> id{" "}
                    <span style={{ color: previewDef.colors.operator }}>=</span>{" "}
                    <span style={{ color: previewDef.colors.number }}>1</span>;{" "}
                    <span style={{ color: previewDef.colors.comment }}>{t("-- 註解")}</span>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <div className="text-sm font-medium text-fg/90 flex items-center gap-2">
                  <Icon icon={Type} size={15} /> {t("字級")}
                </div>
                <p className="text-xs text-fg/50 leading-relaxed">
                  {t("介面字級是整個 app 的縮放基準：側欄 / 工具列 / 表格 / 對話框的文字與間距一起等比放大，變更立即生效、不需重啟。程式碼字級只管查詢編輯器與 SQL / JSON 等程式碼區塊，兩者各自獨立——想放大介面但把 SQL 維持在慣用字級（或反過來）都可以。")}
                </p>
                <Field label={t("介面字級")}>
                  <Select selectSize="md" value={String(uiFontSize)}
                    onChange={(e) => setUiFontSize(Number(e.target.value))}>
                    {UI_FONT_STEPS.map((px) => (
                      <option key={px} value={px}>{uiFontLabels[px] ?? `${px}px`}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("程式碼字級")} hint={t("跳窗標題列的 A− / A＋ 與 Ctrl + / − / 0 也能調整")}>
                  <div className="flex items-center gap-1">
                    <IconButton icon={AArrowDown} iconSize={15} label={t("縮小程式碼字級 (Ctrl+-)")}
                      disabled={codeFontSize <= CODE_FONT_MIN} onClick={() => setCodeFontSize(codeFontSize - 1)} />
                    <span className="w-14 text-center text-sm tabular-nums text-fg/80">{codeFontSize} px</span>
                    <IconButton icon={AArrowUp} iconSize={15} label={t("放大程式碼字級 (Ctrl++)")}
                      disabled={codeFontSize >= CODE_FONT_MAX} onClick={() => setCodeFontSize(codeFontSize + 1)} />
                    <Button variant="ghost" className="ml-1" disabled={codeFontSize === CODE_FONT_DEFAULT}
                      onClick={() => setCodeFontSize(CODE_FONT_DEFAULT)}>{t("重設")}</Button>
                  </div>
                </Field>
              </div>
            </>
          )}

          {section === "security" && (
            <>
              <AppLockSettings />
              <div className="pt-4 border-t border-fg/10 space-y-3">
                <div className="text-sm font-medium text-fg/90 flex items-center gap-2">
                  <Icon icon={Zap} size={15} /> {t("查詢防護")}
                </div>
                <p className="text-xs text-fg/50 leading-relaxed">
                  {t("防止誤跑")} <span className="mono">SELECT *</span> {t("大表把記憶體塞爆：查詢結果超過上限即截斷並顯示提示")}{" "}
                  {t("（取完整結果請改用匯出）。變更立即生效。")}
                </p>
                <Field label={t("結果列數上限")}>
                  <Select selectSize="md" value={String(guard.maxRows)}
                    onChange={(e) => updateGuard({ maxRows: Number(e.target.value) })}>
                    <option value="100">{t("100 列")}</option>
                    <option value="1000">{t("1,000 列（預設）")}</option>
                    <option value="10000">{t("10,000 列")}</option>
                    <option value="100000">{t("100,000 列")}</option>
                    <option value="0">{t("不限（不建議）")}</option>
                  </Select>
                </Field>
                <Field label={t("查詢逾時")} hint={t("逾時後伺服器端查詢可能仍在執行，可從行程清單手動終止；MSSQL 僅支援本端逾時")}>
                  <Select selectSize="md" value={String(guard.timeoutMs)}
                    onChange={(e) => updateGuard({ timeoutMs: Number(e.target.value) })}>
                    <option value="0">{t("關閉（預設）")}</option>
                    <option value="30000">{t("30 秒")}</option>
                    <option value="60000">{t("60 秒")}</option>
                    <option value="300000">{t("5 分鐘")}</option>
                  </Select>
                </Field>
              </div>
            </>
          )}

          {section === "ai" && aiTab === "library" && (
            <AiLibraryDialog
              open={open}
              embedded
              onClose={() => undefined}
              onDirtyChange={setAiLibDirty}
            />
          )}

          {section === "ai" && aiTab === "assistant" && (
            <>
              <div className="text-sm font-medium text-fg/90 flex items-center gap-2">
                <Icon icon={Sparkles} size={15} /> {t("AI 助手")}
              </div>
              <AiSettingsDialog
                open={open}
                embedded
                onClose={() => undefined}
                onOpenLibrary={() => setAiTab("library")}
              />
              <div className="pt-4 border-t border-fg/10 space-y-2">
                <label className="flex items-start gap-2 text-sm text-fg/80 cursor-pointer select-none">
                  <input type="checkbox" className="mt-0.5" checked={shellAuto}
                    onChange={(e) => setShellAuto(e.target.checked)} />
                  <span>
                    {t("自動執行安全指令")}
                    <span className="block text-xs text-fg/50 leading-relaxed">
                      {t("AI 回覆中的 bash 區塊若被判定為「安全」，送出後會自動執行並回饋結果；需要確認或高風險的指令一律仍須你親自按「執行並回饋」授權。")}
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}

          {section === "ai" && aiTab === "mcp" && (
            <>
              <div className="text-sm font-medium text-fg/90 flex items-center gap-2">
                <Icon icon={PlugZap} size={15} /> {t("MCP 伺服器（接到 AI 工具）")}
              </div>
              <McpSetupDialog embedded active={open} presetConn={null} />
            </>
          )}

          {section === "ai" && aiTab === "tenon" && <TenonSettings />}

          {section === "advanced" && (
            <>
              <WinEnvSettings />
              <SchemaCacheSettings />
              <SshPrefsSettings />
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

// 連線池即時狀態徽章（每 4 秒輪詢 `pool_status`，呼應規劃 3.5 的連線生命週期監控）。
function PoolStatusBadge({ connId }: { connId: string }) {
  const t = useT();
  const [pool, setPool] = useState<PoolStatus | null>(null);
  const [pinging, setPinging] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      api
        .poolStatus(connId)
        .then((p) => !cancelled && setPool(p))
        .catch(() => !cancelled && setPool(null));
    };
    tick();
    const timer = window.setInterval(tick, 4000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [connId]);
  const ping = () => {
    if (pinging) return;
    setPinging(true);
    api
      .pingConnection(connId)
      .then((ms) => toast.success(t("連線正常 · 延遲 {ms} ms", { ms })))
      .catch((e) => toast.error(t("連線檢測失敗：{e}", { e: String(e) })))
      .finally(() => setPinging(false));
  };
  if (!pool) return null;
  return (
    <button
      type="button"
      onClick={ping}
      disabled={pinging}
      title={t("點擊 Ping：檢測連線是否仍有效並量測往返延遲（含 SSH 通道）")}
      className="ml-auto tabular-nums hover:text-fg/90 disabled:opacity-50 cursor-pointer"
    >
      {pinging ? (
        <span className="inline-flex items-center gap-1"><Icon icon={Loader2} size={12} className="animate-spin" />{t("檢測中…")}</span>
      ) : pool.size > 0 ? (
        <span className="inline-flex items-center gap-1"><Icon icon={Zap} size={12} />{t("池")} {pool.in_use}/{pool.size}{pool.idle ? t(" · 閒置 {idle}", { idle: pool.idle }) : ""}</span>
      ) : (
        /* Mongo / Redis 未公開連線池統計（size=0），顯示 Ping 而非誤導的「池 0/0」 */
        <span className="inline-flex items-center gap-1"><Icon icon={Zap} size={12} />Ping</span>
      )}
    </button>
  );
}

// ---- 上方大圖示工具列（Navicat 風格識別特徵）----
function Toolbar({ onNewConnection, onBackup, canBackup, onEr, canEr, onAdvSearch, canAdvSearch, onHelp, onAbout, onSettings, onExportConns, onImportConns }: {
  onNewConnection: () => void;
  onBackup: () => void;
  canBackup: boolean;
  onEr: () => void;
  canEr: boolean;
  onAdvSearch: () => void;
  canAdvSearch: boolean;
  onHelp: () => void;
  onAbout: () => void;
  onSettings: () => void;
  onExportConns: () => void;
  onImportConns: () => void;
}) {
  const t = useT();
  const assistantOpen = useAssistant((s) => s.open);
  // 右側主題下拉依「目前選到的主題名」撐寬（見 MENU_BOX），換主題＝右側組寬度變了，要重新量 compact。
  const themeId = useTheme((s) => s.themeId);
  // 到 GitHub 查最新 Release（每天最多一次，失敗安靜略過）；比目前版本新才顯示標記，並自動跳出更新對話框
  // （每個版本只自動跳一次：按過「稍後」就只留標記）。延後 10 秒發出：啟動最忙的時間窗（載入連線 /
  // 首屏渲染）完全讓路；之後每 6 小時再查（App 常開好幾天）。可於設定關閉自動檢查。
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    if (!autoCheckEnabled()) return;
    const run = () => {
      checkForUpdate()
        .then((r) => {
          if (!r || !isNewer(r.version, __APP_VERSION__)) return;
          setUpdate(r);
          const dlg = useUpdateDialog.getState();
          if (!dlg.info && !isDismissed(r.version)) dlg.open(r, true);
        })
        .catch(() => {});
    };
    const timer = window.setTimeout(run, 10_000);
    const every = window.setInterval(run, 6 * 60 * 60 * 1000);
    return () => { window.clearTimeout(timer); window.clearInterval(every); };
  }, []);
  const tools: { icon: ReactNode; label: string; onClick: () => void; disabled: boolean; active?: boolean; hint?: string }[] = [
    { icon: <Icon icon={Plug} size={20} />, label: t("連線"), onClick: onNewConnection, disabled: false },
    { icon: <Icon icon={Network} size={20} />, label: t("ER 圖"), onClick: onEr, disabled: !canEr, hint: t("需先連線到 MySQL / PostgreSQL / SQLite") },
    { icon: <Icon icon={ScanSearch} size={20} />, label: t("進階搜尋"), onClick: onAdvSearch, disabled: !canAdvSearch, hint: t("需先選取並連線一個連線（Ctrl+Shift+G）") },
    { icon: <Icon icon={DatabaseBackup} size={20} />, label: t("備份"), onClick: onBackup, disabled: !canBackup, hint: t("需先選取並連線一個連線") },
    { icon: <Icon icon={Star} size={20} />, label: t("收藏查詢"), onClick: () => useStore.getState().openSavedManager(), disabled: false },
    { icon: <Icon icon={Upload} size={20} />, label: t("匯出連線"), onClick: onExportConns, disabled: false },
    { icon: <Icon icon={Download} size={20} />, label: t("匯入連線"), onClick: onImportConns, disabled: false },
    { icon: <Icon icon={Sparkles} size={20} />, label: t("AI 助手"), onClick: () => useAssistant.getState().toggle(), disabled: false, active: assistantOpen },
    { icon: <Icon icon={Keyboard} size={20} />, label: t("快捷鍵 (F1)"), onClick: onHelp, disabled: false },
    { icon: <Icon icon={Cog} size={20} />, label: t("設定"), onClick: onSettings, disabled: false },
    { icon: <Icon icon={Info} size={20} />, label: t("關於"), onClick: onAbout, disabled: false },
  ];

  // 工具列放不下時收成純圖示（標籤退到 title tooltip）。
  //
  // 為何需要量測而非寫死斷點：標籤寬度取決於語言（"Import connections" ≈「匯入連線」的 2.4 倍），
  // 一個固定的 px 斷點對兩種語言都不會剛好。且視窗最小寬 900px 時，連中文都塞不下 —— 這是本次
  // 之前就存在、只是被英文放大的問題。
  //
  // 遲滯（hysteresis）：收合後 scrollWidth 會縮小，若直接拿它判斷就會來回震盪。故在「展開狀態下」
  // 記住所需的完整寬度 neededRef，只有可用寬度重新超過它才展開回去。
  const barRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const neededRef = useRef(0);
  // 換語言 → 標籤長度變了；換主題 → 右側下拉寬度變了。兩者都讓先前記住的 neededRef 失效，
  // 重新從展開狀態量一次（layout effect 內同步重算，畫面不會閃一幀展開態）。
  useLayoutEffect(() => { neededRef.current = 0; setCompact(false); }, [t, themeId]);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => {
      // 工具那組會自己縮並捲動，所以「放不下」要把它被壓掉的寬度一起算進去，不能只看 bar。
      const tools = toolsRef.current;
      const squeezed = tools ? Math.max(0, tools.scrollWidth - tools.clientWidth) : 0;
      if (!compact) {
        if (bar.scrollWidth > bar.clientWidth || squeezed > 0) {
          neededRef.current = Math.max(bar.scrollWidth, bar.clientWidth + squeezed);
          setCompact(true);
        }
      } else if (neededRef.current && bar.clientWidth >= neededRef.current) {
        setCompact(false);
      }
    };
    measure();
    // 除了 bar 本身（視窗縮放），也盯它的直接子元素：字型載入完成、右側下拉依所選主題撐寬、
    // 「有新版」提示出現 —— 這些只會讓**內容**變寬，bar 的尺寸不動，光看 bar 會漏掉而留下溢出。
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    for (const child of bar.children) ro.observe(child);
    return () => ro.disconnect();
  }, [compact, t, themeId]);

  return (
    <div ref={barRef} className="h-16 bg-bar border-b border-fg/10 flex items-center px-3 gap-1">
      {/* 標題塊分兩行：上排「名稱＋目前版本」，下排才是「有新版」提示。
          三者擠在同一行時，更新提示會被讀成版本號的一部分（DB Kit v0.17.2 ● 有新版 v0.21.0），
          而且會把後面的工具列往右推、更早觸發 compact 純圖示模式。 */}
      <div className="mr-4 pl-1 flex flex-col justify-center shrink-0 leading-tight">
        <div className="font-semibold text-fg/90 flex items-baseline gap-1.5">
          <span>{APP_NAME}</span>
          <button
            type="button"
            onClick={onAbout}
            title={t("版本 {version} · 點擊開啟「關於 {app}」", { version: __APP_VERSION__, app: APP_NAME })}
            className="text-[11px] font-normal text-fg/40 tabular-nums hover:text-fg/70 hover:underline focus-visible:outline-2 focus-visible:outline-accent/60 rounded"
          >v{__APP_VERSION__}</button>
        </div>
        {update && (
          <button
            type="button"
            onClick={() => useUpdateDialog.getState().open(update)}
            title={t("點擊更新到 v{version}", { version: update.version })}
            className="mt-0.5 self-start text-[11px] font-medium text-accent hover:underline inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-accent/60 rounded"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-accent" aria-hidden />
            {t("有新版 v{version}", { version: update.version })}
          </button>
        )}
      </div>
      {/* 英文標籤約為中文的 1.6 倍寬（「匯入連線」4 字 vs "Import connections" 18 字），
          原本的 w-16 固定寬會把字裁掉，故改為 min-w-16 + 內距撐開、不換行。
          放不下時整列改為純圖示（compact），文字退到 title —— 見 useLayoutEffect 的量測。
          連純圖示都放不下（最小視窗 + 放大介面字級）時，這一組自己橫向捲動（捲軸隱藏），
          右側的語言 / 主題永遠看得到，整頁也不會被撐出橫向捲軸。 */}
      <div ref={toolsRef} data-hscroll-ok="" className="flex items-center gap-1 min-w-0 overflow-x-auto scrollbar-none">
      {tools.map((tool) => (
        <button
          type="button"
          key={tool.label}
          onClick={tool.onClick}
          disabled={tool.disabled}
          title={tool.disabled && tool.hint ? tool.hint : tool.label}
          {...(tool.active !== undefined ? { "aria-pressed": tool.active } : {})}
          className={`${compact ? "w-10" : "min-w-16 px-2"} shrink-0 h-12 flex flex-col items-center justify-center rounded hover:bg-fg/5 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-accent/60 ${
            tool.active ? "bg-accent/12 text-accent" : ""
          }`}
        >
          <span className="text-lg leading-none">{tool.icon}</span>
          {!compact && <span className="text-[11px] text-fg/60 mt-1 whitespace-nowrap">{tool.label}</span>}
        </button>
      ))}
      </div>
      {/* 主題 + 語言靠右成組；compact 時收起圖示。下拉寬度跟著所選項目走（見 MENU_BOX），
          最長的「Obsidian 黑曜石」搭 compact 的 40px 按鈕，在 900px（視窗最小寬）仍放得下。 */}
      <div className="ml-auto shrink-0 flex items-center gap-2 pl-2">
        <LanguageMenu compact={compact} />
        <ThemeMenu compact={compact} />
      </div>
    </div>
  );
}

// 工具列右側的兩個下拉共用外框：compact 時收起圖示，讓 900px 的最小視窗仍放得下。
//
// 寬度不寫死：原本 w-32 / w-24 的固定框會把「Obsidian 黑曜石」這類長選項裁成「Obsidian 黑」，
// compact 時連「繁體中文」都被切。改成由 <select> 自己撐 —— 搭配 .field-sizing-content
// 讓寬度跟著**目前選到的那一項**走（預設的「暗黑」/「光亮」比舊的固定框還窄），
// 不支援 field-sizing 的 WebView 則退回原生行為「依最寬選項」，一樣不裁字、只是略寬。
const MENU_BOX = "shrink-0 flex items-center gap-1.5";

// ---- 主題選擇（配色 + 深淺整併）：工具列右側；所有配色平鋪為單層清單，取代原深淺滑桿 ----
function ThemeMenu({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const themeId = useTheme((s) => s.themeId);
  const setThemeId = useTheme((s) => s.setThemeId);
  return (
    <div className={MENU_BOX} title={t("主題（配色 + 深淺）")}>
      {!compact && <Icon icon={Palette} size={16} className="text-fg/55 shrink-0" />}
      <Select selectSize="sm" className="field-sizing-content" value={themeId}
        onChange={(e) => setThemeId(e.target.value as EditorThemeId)}>
        <option value="moonstone">{t("光亮")}</option>
        <option value="amethyst">{t("暗黑")}</option>
        {EDITOR_THEMES.filter((d) => d.id !== "moonstone" && d.id !== "amethyst").map((d) => (
          <option key={d.id} value={d.id}>{t(d.label)}</option>
        ))}
      </Select>
    </div>
  );
}

// ---- 介面語言：與 ThemeMenu 同規格，選項來自 i18n 的 LANGUAGES 單一真相。
// 語言名一律以該語言自己的寫法呈現（繁體中文 / English），不隨當前介面語言翻譯 —— 這樣
// 誤切到看不懂的語言時，使用者仍找得回自己的母語。
function LanguageMenu({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  return (
    <div className={MENU_BOX} title={t("語言")}>
      {!compact && <Icon icon={Globe} size={16} className="text-fg/55 shrink-0" />}
      <Select selectSize="sm" className="field-sizing-content" value={lang}
        onChange={(e) => { void setLang(e.target.value as Lang); }}>
        {LANGUAGES.map((l) => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </Select>
    </div>
  );
}

// ---- 快捷鍵說明（F1 開啟）----
function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  const t = useT();
  const groups: [string, [string, string][]][] = [
    [t("全域"), [
      ["Ctrl+K", t("命令面板：跳到連線 / 資料庫 / 資料表，或執行動作")],
      ["Ctrl+L", t("開 / 關 AI 助手並聚焦輸入框")],
      ["Ctrl+Shift+G", t("進階物件搜尋（名稱 / 定義 / 註解 / 萬用字元 / 整字）")],
    ]],
    [t("查詢編輯器"), [
      ["F6", t("執行整段查詢")],
      ["Ctrl+Enter", t("執行游標所在語句或選取段")],
      ["Ctrl+N", t("開新查詢分頁（依選取的連線 / 資料庫 / 資料表帶入範圍）")],
      ["Ctrl+Shift+N", t("新增連線")],
      ["Ctrl+Space", t("自動完成（表名 / 欄名 / 關鍵字）")],
      ["Tab", t("縮排")],
      ["Ctrl+/", t("切換 SQL 行註解")],
      ["Ctrl+Shift+F", t("格式化 SQL")],
      ["Ctrl+Shift+A", t("開 / 關 AI 生成查詢列（本機 Claude / Codex CLI）")],
      ["Ctrl+Shift+E", t("AI 動作快選（解釋 / 最佳化 / 修正 / 加註解 / 轉方言 / 測試資料）")],
      ["Ctrl+I", t("用自然語言修改選取段（差異預覽後才套用）")],
      [t("編輯器右鍵"), t("開 AI 動作選單")],
      ["Ctrl+S / Ctrl+O", t("另存 / 開啟 .sql 檔")],
      ["Esc", t("停止執行中的查詢（已完成的結果保留）")],
      [t("工具列下拉"), t("切換目前連線 / 資料庫；「視覺化解釋」看執行計畫")],
    ]],
    [t("資料表格"), [
      [t("方向鍵 / Tab"), t("移動選取儲存格（Tab 於列尾換行）")],
      ["Home / End", t("本列首 / 末欄（Ctrl+ 跳整表角落）")],
      ["PageUp / PageDown", t("上 / 下移約 20 列")],
      ["Enter / F2", t("編輯選取格（Enter 送出後下移）")],
      [t("直接打字"), t("覆寫式編輯該格")],
      ["Delete", t("將選取格設為 NULL")],
      [t("Shift+點選 / Shift+方向鍵"), t("框選矩形範圍（Ctrl+C 複製整塊、Delete 整塊設 NULL）")],
      ["Ctrl+A", t("框選整頁所有儲存格")],
      [t("Shift+點列號"), t("選取整列（狀態列顯示格數 / 加總 / 平均）")],
      ["Ctrl+C / Ctrl+V", t("複製 / 貼上（區塊 TSV；單值貼到框選範圍＝整塊填入）")],
      ["Ctrl+S", t("套用待套用的儲存格編輯")],
      ["F5", t("重新整理目前頁")],
      [t("雙擊儲存格"), t("編輯；雙擊欄分隔線自動符合寬度")],
      [t("點欄標題 / Shift+點"), t("排序 / 多欄排序")],
      [t("右鍵"), t("複製 / 篩選 / 設 NULL / 還原此格 / 刪除")],
    ]],
    [t("查詢結果表格"), [
      [t("方向鍵 / Tab"), t("移動選取（Tab 於列尾換行）")],
      ["Home / End", t("本列首 / 末欄（Ctrl+ 跳整頁角落）")],
      [t("Shift+點選 / Shift+方向鍵"), t("框選矩形範圍")],
      [t("Ctrl+A / Shift+點列號"), t("框選整頁 / 選取整列")],
      ["Ctrl+C", t("複製選取格或整塊 (TSV)；工具列顯示範圍統計")],
      [t("雙擊 / 右鍵"), t("檢視內容 / 整列；複製值 / 標題 / 列 / 欄 / 範圍")],
    ]],
    [t("SSH 終端機"), [
      ["Ctrl+Shift+T", t("新終端機（列出 SSH 主機）")],
      ["Ctrl+Shift+W", t("關閉作用中的終端機分頁")],
      ["Ctrl+Shift+F", t("搜尋終端機內容")],
      ["Ctrl+Shift+C / Ctrl+Shift+V", t("複製選取 / 貼上（多行貼上會先確認）")],
      ["Ctrl+= / Ctrl+− / Ctrl+0", t("終端機字級放大 / 縮小 / 還原")],
      [t("右鍵"), t("有選取＝複製；無選取＝貼上；Shift+右鍵開選單")],
      ["Enter", t("斷線後按 Enter 重新連線")],
      [t("其餘 Ctrl 組合"), t("原樣送進 shell（Ctrl+C / D / Z / L / R / W…）")],
    ]],
    [t("分頁與導覽"), [
      ["Ctrl+Tab / Ctrl+Shift+Tab", t("切換下一 / 上一個分頁")],
      ["Ctrl+1…9", t("跳到第 N 個分頁（9＝最後）")],
      [t("Ctrl+W / 中鍵點分頁"), t("關閉作用中分頁")],
      [t("Ctrl+F 或 /"), t("聚焦左側搜尋框")],
      ["Esc", t("關閉對話框 / 選單 / 取消選取")],
      ["F1", t("顯示 / 隱藏本說明")],
    ]],
  ];
  return (
    <Modal open onClose={onClose} title={t("鍵盤快捷鍵")} icon={Keyboard} size="md">
      <div className="space-y-4">
        {groups.map(([title, rows]) => (
          <div key={title}>
            <div className="text-xs text-fg/40 mb-1.5">{title}</div>
            <div className="space-y-1">
              {rows.map(([k, desc]) => (
                <div key={k} className="flex items-baseline gap-3 text-sm">
                  <kbd className="shrink-0 min-w-[150px] mono text-[11px] text-accent bg-inset border border-fg/10 rounded px-1.5 py-0.5">{k}</kbd>
                  <span className="text-fg/70">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

// 一個資料庫展開後的物件集合（對標 SSMS / DBeaver 的樹狀分組：資料表 / 檢視 / 預存程序 / 函式）。
interface DbObjects {
  tables: TableInfo[];   // 一般資料表 / 集合（kind !== "view"）
  views: TableInfo[];    // 視圖（kind === "view"）
  procedures: RoutineInfo[]; // 預存程序（routine_type === "procedure"）
  functions: RoutineInfo[];  // 函式（routine_type === "function" 或 mssql 的 "table_function"）
}
// 把 list_tables（含表 + 視圖）與 list_routines（含程序 / 函式 / 觸發器）拆成樹狀分組。
// 程序與函式分成兩個資料夾：以前合在一個叫「函式」的資料夾裡，SQL Server 使用者手上多半只有預存程序，
// 整批看起來都被叫成函式。觸發器 / 事件不進樹（在 RoutinesDialog 清單裡管理）。
const splitDbObjects = (tables: TableInfo[], routines: RoutineInfo[]): DbObjects => ({
  tables: tables.filter((tbl) => tbl.kind !== "view"),
  views: tables.filter((tbl) => tbl.kind === "view"),
  procedures: routines.filter((r) => r.routine_type === "procedure"),
  functions: routines.filter((r) => r.routine_type === "function" || r.routine_type === "table_function"),
});
// 物件分組資料夾預設展開狀態：全部預設收合（展開資料庫時不自動攤開資料表，避免大量物件一次塞滿）。
const FOLDER_DEFAULT_OPEN: Record<string, boolean> = { tables: false, views: false, procedures: false, functions: false, queries: false };

// ---- 右鍵選單樹（支援巢狀子選單）：對標 Navicat 的多層選單（複製資料表 / 維護 / 傾印 SQL）----
type MenuNode =
  | { kind: "item"; label: string; onClick: () => void; danger?: boolean }
  | { kind: "sep" }
  | { kind: "sub"; label: string; children: MenuNode[] };

// 右鍵選單外框已收斂到 ui/MenuPanel（夾回視窗 + 塞不下時可捲）；此處只留選單樹的渲染。

// 遞迴渲染選單節點；子選單以滑鼠懸停展開，定位於父項右側（左側連線樹空間充足，固定向右展開）。
function MenuItems({ nodes, onClose }: { nodes: MenuNode[]; onClose: () => void }) {
  const [openSub, setOpenSub] = useState<number | null>(null);
  return (
    <>
      {nodes.map((n, i) => {
        if (n.kind === "sep") return <div key={i} className="my-1 border-t border-fg/10" />;
        if (n.kind === "sub")
          return (
            <div key={i} className="relative"
              onMouseEnter={() => setOpenSub(i)}
              onMouseLeave={() => setOpenSub((s) => (s === i ? null : s))}>
              <button type="button"
                className="flex items-center w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                <span className="flex-1">{n.label}</span>
                <Icon icon={ChevronRight} size={13} className="text-fg/30 ml-3 shrink-0" />
              </button>
              {openSub === i && (
                <div className="absolute left-full top-0 -mt-1 min-w-[180px] bg-elevated border border-fg/10 rounded shadow-2xl py-1 z-[91]">
                  <MenuItems nodes={n.children} onClose={onClose} />
                </div>
              )}
            </div>
          );
        return (
          <button key={i} type="button"
            onClick={() => { onClose(); n.onClick(); }}
            className={`block w-full text-left px-3 py-1.5 hover:bg-fg/10 ${n.danger ? "text-danger" : "text-fg/80"}`}>
            {n.label}
          </button>
        );
      })}
    </>
  );
}

// ---- 左側連線/物件樹 ----
/** 側欄某個資料庫種類區塊的摺疊鍵（每個種類各一個）。 */
const kindSectionKey = (k: DbKind) => `db-kit:connKindCollapsed:${k}`;
const LOCAL_SHELLS_COLLAPSED_KEY = "db-kit:localShellsCollapsed";

function Sidebar({ onEdit, onNewConnection, onEditSsh, onEditRd, onImportRdp, width, onAdvSearch, onLockNow, localShells, onOpenLocalShell }: { onEdit: (c: ConnectionConfig) => void; onNewConnection: (kind?: DbKind, groupId?: string | null) => void; onEditSsh: (s: SshSession | null, folderId?: string | null) => void; onEditRd: (s: RdSession | null, folderId?: string | null) => void; onImportRdp: () => void; width: number; onAdvSearch: (connId: string, kind: DbKind) => void; onLockNow: (() => void) | null; localShells: LocalShellList | null; onOpenLocalShell: (shell: LocalShellInfo) => void }) {
  const t = useT();
  const { connections, connGroups, connectedIds, activeId, setActive, selectedNode, selectNode, readonlyConns, tempUnlocks } = useStore();
  // 本機連線區塊的摺疊狀態（與 SSH 主機的 SECTION_KEY 一樣記在 localStorage）。
  const [localShellsCollapsed, setLocalShellsCollapsed] = useState(() => {
    try { return localStorage.getItem(LOCAL_SHELLS_COLLAPSED_KEY) === "1"; } catch { return false; }
  });
  const toggleLocalShellsCollapsed = () =>
    setLocalShellsCollapsed((v) => {
      const next = !v;
      try { localStorage.setItem(LOCAL_SHELLS_COLLAPSED_KEY, next ? "1" : "0"); } catch { /* 忽略 */ }
      return next;
    });
  // ---- 連線群組（側欄「種類 > 群組」排版）----
  // 分組 UI（區塊標題、群組列、拖曳、改名、刪除、摺疊）在 sidebar/GroupedSection，與 SSH / 遠端桌面共用；
  // 這裡只負責把某個種類的排版變更合併回全域陣列並落地（群組與歸屬順序持久化在 connections.json）。

  // ---- 已連線節點的收合狀態 ----
  // 收合 ≠ 中斷連線：只把資料庫子樹折起來，連線與後端 session 原封不動
  //（走 OTP 的 gateway 連線因此不會因為「把樹收起來」而要重新驗證）。
  // 要真的斷線走右鍵選單的「中斷連線」。不持久化：連線狀態本來就不跨重啟。
  const [collapsedConns, setCollapsedConns] = useState<Set<string>>(new Set());
  const toggleConnCollapsed = (id: string) =>
    setCollapsedConns((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const expandConn = (id: string) =>
    setCollapsedConns((s) => {
      if (!s.has(id)) return s; // 已是展開狀態：回同一個 Set，不觸發重繪
      const next = new Set(s);
      next.delete(id);
      return next;
    });

  /** 套用新排版：先更新畫面再落地，寫入失敗則回滾並提示（避免畫面與磁碟不一致）。 */
  const applyLayout = async (nextConns: ConnectionConfig[], nextGroups: ConnGroup[]) => {
    const prevConns = connections;
    const prevGroups = connGroups;
    useStore.getState().setConnections(nextConns);
    useStore.getState().setConnGroups(nextGroups);
    try {
      await api.saveConnectionLayout(nextGroups, toPlacements(nextConns));
    } catch (e) {
      useStore.getState().setConnections(prevConns);
      useStore.getState().setConnGroups(prevGroups);
      toast.error(t("儲存群組排版失敗：{e}", { e: String(e) }));
    }
  };

  /** 某個種類區塊的排版變更（GroupedSection.onLayout）：合併回全域陣列再落地。 */
  const applyKindLayout = (kind: DbKind, placements: Placement[], kindGroups: ConnGroup[]) => {
    const next = mergeKindLayout(connections, connGroups, kind, placements, kindGroups);
    void applyLayout(next.conns, next.groups);
  };
  /** 右鍵「移到「X」/ 移出群組」：接在目標群組最後（只在同一個種類裡搬）。 */
  const moveConnTo = (c: ConnectionConfig, groupId: string | null) => {
    const kindGroups = groupsOfKind(connGroups, c.kind);
    const placements = connPlacements(connections.filter((x) => x.kind === c.kind));
    applyKindLayout(c.kind, moveItem(placements, kindGroups, c.id, groupId, Number.MAX_SAFE_INTEGER), kindGroups);
  };

  // 舊版群組沒有 kind（一個群組可以混放不同種類的連線）：載入後依成員種類拆開並落地一次。
  // 以「待遷移群組 id」當簽章，同一批只試一次——落地失敗會回滾，不能因此每次重繪都重試、一直跳錯誤。
  const migratedSig = useRef("");
  useEffect(() => {
    if (connections.length === 0) return;
    const sig = connGroups.filter((g) => !g.kind).map((g) => g.id).join(",");
    if (!sig || sig === migratedSig.current) return;
    migratedSig.current = sig;
    const split = splitGroupsByKind(connections, connGroups, () => crypto.randomUUID());
    if (!split) return;
    // 拆出來的同名群組沿用原群組的摺疊狀態。
    if (split.copied.length > 0) {
      const closed = loadSet(COLLAPSED_KEY);
      for (const [nid, oid] of split.copied) if (closed.has(oid)) closed.add(nid);
      saveSet(COLLAPSED_KEY, closed);
    }
    void applyLayout(split.conns, split.groups);
  }, [connections, connGroups]); // eslint-disable-line react-hooks/exhaustive-deps

  const [databases, setDatabases] = useState<Record<string, string[]>>({});
  // 已展開的資料庫: 鍵為 connId:db，值為樹狀分組（資料表 / 檢視 / 函式）
  const [expandedDbs, setExpandedDbs] = useState<Record<string, DbObjects>>({});
  // 載入物件中（展開資料庫時顯示 loading）的 connId:db 集合
  const [loadingDbs, setLoadingDbs] = useState<Set<string>>(new Set());
  // 各資料庫底下分組資料夾的展開狀態，鍵為 connId:db:type
  const [folderOpen, setFolderOpen] = useState<Record<string, boolean>>({});
  // 連線中（顯示 loading）的 id 集合
  const [connecting, setConnecting] = useState<Set<string>>(new Set());
  // 右鍵選單（連線節點）
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  // 命令面板（Ctrl/Cmd+K）：跨連線快速跳轉。
  const [palette, setPalette] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        if (document.body.dataset.modalCount) return; // 有對話框時讓路
        if (inTerminal(e)) return; // shell 的 Ctrl+K 是 kill-line
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  // 釘選 / 常用資料表（致敬 Navicat Favorites）：localStorage 持久化。
  const [pins, setPins] = useState<PinnedTable[]>(loadPins);
  const togglePinned = (p: PinnedTable) =>
    setPins((list) => { const next = togglePin(list, p); persistPins(next); return next; });
  // 連線色標（致敬 Navicat connection color）：per-連線 顏色，localStorage 持久化。
  const [connColors, setConnColors] = useState(loadConnColors);
  const applyConnColor = (id: string, color: string) =>
    setConnColors((m) => { const next = setConnColor(m, id, color); persistConnColors(next); return next; });
  // Redis DB 自訂顯示名（仿 ARDM 的 DB custom name），只改側欄標籤。
  const [redisDbNames, setRedisDbNames] = useState<RedisDbNames>(() => {
    try { return loadRedisDbNames(localStorage.getItem(REDIS_DB_NAMES_KEY)); } catch { return {}; }
  });
  const renameRedisDb = (connId: string, db: string) => {
    const current = redisDbLabel(redisDbNames, connId, db) ?? "";
    void uiPrompt(t("為 DB {db} 設定顯示名稱（留空則還原）", { db }), { defaultValue: current, placeholder: `DB ${db}` }).then((name) => {
      if (name == null) return;
      setRedisDbNames((m) => {
        const next = setRedisDbName(m, connId, db, name);
        try { localStorage.setItem(REDIS_DB_NAMES_KEY, serializeRedisDbNames(next)); } catch { /* 忽略 */ }
        return next;
      });
    });
  };
  // 右鍵選單（Redis DB 節點）
  const [dbMenu, setDbMenu] = useState<{ connId: string; db: string; x: number; y: number } | null>(null);
  // Redis 伺服器狀態面板
  const [status, setStatus] = useState<{ id: string; name: string } | null>(null);
  // Redis 命令列
  const [console_, setConsole] = useState<{ id: string; name: string; db: string } | null>(null);
  // Redis 維運面板（慢查詢 / 用戶端 / 大鍵）與 Pub/Sub：原本只能從已開啟的鍵分頁工具列進，
  // 側欄右鍵直達，不必先開一個資料分頁。
  const [redisOps, setRedisOps] = useState<{ id: string; name: string; db: string } | null>(null);
  const [pubSub, setPubSub] = useState<{ id: string; name: string } | null>(null);
  const [redisMonitor, setRedisMonitor] = useState<{ id: string; name: string } | null>(null);
  // Mongo 監控面板（serverStatus / dbStats / currentOp / Profiler）。
  const [mongoOps, setMongoOps] = useState<{ id: string; name: string; db: string } | null>(null);
  const [kafkaGroups, setKafkaGroups] = useState<{ id: string; name: string } | null>(null);
  const [kafkaOverview, setKafkaOverview] = useState<{ id: string; name: string } | null>(null);
  const [kafkaMonitor, setKafkaMonitor] = useState<{ id: string; name: string } | null>(null);
  const [kafkaConnect, setKafkaConnect] = useState<{ id: string; name: string } | null>(null);
  const [kafkaAcl, setKafkaAcl] = useState<{ id: string; name: string } | null>(null);
  const [kafkaSchema, setKafkaSchema] = useState<{ id: string; name: string } | null>(null);
  const [kafkaCreateTopic, setKafkaCreateTopic] = useState<{ connId: string } | null>(null);
  // 側欄主題右鍵直達的發佈入口（原本只能先開訊息瀏覽器才發得出訊息）。
  const [kafkaProduce, setKafkaProduce] = useState<{ connId: string; topic: string } | null>(null);
  const [kafkaCsvProduce, setKafkaCsvProduce] = useState<{ connId: string; topic: string } | null>(null);
  // Elasticsearch / OpenSearch 叢集總覽面板。
  const [esOverview, setEsOverview] = useState<{ id: string; name: string } | null>(null);
  // Elasticsearch / OpenSearch 索引 Mapping 檢視器。
  const [esMapping, setEsMapping] = useState<{ connId: string; index: string } | null>(null);
  // RabbitMQ 總覽面板。
  const [rabbitOverview, setRabbitOverview] = useState<{ id: string; name: string } | null>(null);
  // RabbitMQ 發布訊息對話框（從連線 / db 層開啟時 routingKey 空；從佇列開啟時預填佇列名）。
  const [rabbitPublish, setRabbitPublish] = useState<{ connId: string; routingKey?: string } | null>(null);
  // Docker 總覽 / 拉取映像（image 預填：從映像右鍵「重新拉取」）。
  const [dockerOverview, setDockerOverview] = useState<{ id: string; name: string } | null>(null);
  const [dockerPull, setDockerPull] = useState<{
    connId: string; image?: string; user?: string;
    credConn?: { id: string; name: string } | null; targets?: { id: string; name: string }[];
  } | null>(null);
  // Registry 端點資訊 / Harbor 總覽 / Harbor 專案資訊。
  const [registryInfo, setRegistryInfo] = useState<{ id: string; name: string } | null>(null);
  const [harborOverview, setHarborOverview] = useState<{ id: string; name: string } | null>(null);
  const [harborProject, setHarborProject] = useState<{ connId: string; project: string } | null>(null);
  // Registry / Harbor 的 tag「拉到 Docker」：挑一個已連線的 Docker（優先作用中的那個）。
  const pullReq = useDockerPullRequest((s) => s.req);
  useEffect(() => {
    if (!pullReq) return;
    useDockerPullRequest.getState().clear();
    const { connections: cs, connectedIds: ids, activeId } = useStore.getState();
    const dockers = cs.filter((c) => c.kind === "docker" && ids.has(c.id));
    if (dockers.length === 0) {
      toast.info(t("請先連線到一個 Docker 連線，才能把映像拉下來"));
      return;
    }
    const first = dockers.find((c) => c.id === activeId) ?? dockers[0];
    setDockerPull({
      connId: first.id,
      image: pullReq.image,
      user: pullReq.user,
      credConn: pullReq.credConn,
      targets: dockers.map((c) => ({ id: c.id, name: c.name })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pullReq]);
  // 新增 Redis 鍵對話框
  const [newKey, setNewKey] = useState<{ connId: string; db: string } | null>(null);
  // 設計表結構（CREATE TABLE）對話框：帶連線 / 資料庫 / 種類。
  const [designTable, setDesignTable] = useState<{ connId: string; db: string; kind: DbKind } | null>(null);
  // 連線屬性檢視（唯讀 + 即時狀態）。
  const [connProps, setConnProps] = useState<ConnectionConfig | null>(null);
  // 預存程序 / 觸發器瀏覽器。initial 帶入時直接開該 routine 的定義編輯器（樹狀雙擊用）。
  const [routines, setRoutines] = useState<{ connId: string; db: string; kind: DbKind; initial?: RoutineInfo; initialAction?: "edit" | "exec"; newType?: string } | null>(null);
  // 函式 / 預存程序樹節點右鍵選單。
  const [routineMenu, setRoutineMenu] = useState<{ connId: string; db: string; kind: DbKind; routine: RoutineInfo; x: number; y: number } | null>(null);
  // 新增視圖對話框。
  const [createView, setCreateView] = useState<{ connId: string; db: string; kind: DbKind } | null>(null);
  // 處理程序 / 工作階段檢視。
  const [procList, setProcList] = useState<{ connId: string; kind: DbKind } | null>(null);
  // 通用伺服器查詢檢視（使用者 / 角色等）。
  const [serverQuery, setServerQuery] = useState<{ connId: string; title: string; sql: string } | null>(null);
  const [userMgr, setUserMgr] = useState<{ connId: string } | null>(null);
  const [viewDesign, setViewDesign] = useState<{ connId: string; db: string; view: string; kind: DbKind } | null>(null);
  const [dbProps, setDbProps] = useState<{ connId: string; db: string } | null>(null);
  const [schemaCompare, setSchemaCompare] = useState<{ connId: string; db: string; kind: DbKind } | null>(null);
  // 比對分頁的啟動畫面要開資料庫結構 / 資料比對：對話框在這裡，接住一次性請求。
  const dbCompareRequest = useStore((s) => s.dbCompareRequest);
  useEffect(() => {
    if (!dbCompareRequest) return;
    setSchemaCompare({ connId: dbCompareRequest.connId, db: dbCompareRequest.db, kind: dbCompareRequest.kind });
    useStore.getState().clearDbCompareRequest();
  }, [dbCompareRequest]);
  // SQL Search（全資料庫物件搜尋：名稱 / 定義內文 / 註解）。
  const [searchObjs, setSearchObjs] = useState<{ connId: string; kind: DbKind } | null>(null);
  // 連線 / 表 搜尋過濾字串
  const [filter, setFilter] = useState("");
  const filterRef = useRef<HTMLInputElement>(null);
  // 每個資料庫節點獨立的表名過濾（key = `${connId}:${db}`）。大型 schema（如 1700+ 張表）好找。
  const [dbFilter, setDbFilter] = useState<Record<string, string>>({});
  // 頂部框「跨資料庫表名搜尋」（涵蓋尚未展開的庫）：命中以內嵌結果列呈現，點擊開表 + 樹中定位。
  const [searchHits, setSearchHits] = useState<SearchHit[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const searchSeqRef = useRef(0);
  // 右鍵選單（SQL 表節點：產生 SQL）。objKind 為物件種類（"table" | "view"），決定生命週期 DDL。
  const [tableMenu, setTableMenu] = useState<
    { connId: string; db: string; table: string; kind: DbKind; objKind: string; x: number; y: number } | null
  >(null);
  // 右鍵選單（物件分組資料夾：資料表 / 檢視 / 函式 / 查詢）。type 決定附加動作，一律含「新增查詢」。
  const [folderMenu, setFolderMenu] = useState<
    { connId: string; db: string; kind: DbKind; type: string; x: number; y: number } | null
  >(null);
  // 資料表 / 集合屬性檢視。
  const [tableProps, setTableProps] = useState<
    { connId: string; db: string; table: string; kind: DbKind; objKind: string } | null
  >(null);
  // 由資料表右鍵觸發的對話框（匯入 / 匯出 / 資料字典 / 資料產生 / 逆向至模型）。
  const [importTbl, setImportTbl] = useState<{ connId: string; db: string; table: string } | null>(null);
  const [exportTbl, setExportTbl] = useState<{ connId: string; db: string; table: string } | null>(null);
  const [transferTbl, setTransferTbl] = useState<{ connId: string; db: string; table: string } | null>(null);
  const [builderTbl, setBuilderTbl] = useState<{ connId: string; db: string; table: string; kind: DbKind } | null>(null);
  // 右鍵「DBA 審查結構」：開一個審查對話框（DDL / 索引 / 外鍵 / 表資訊交給 DBA 人設）。
  const [schemaReview, setSchemaReview] = useState<{ connId: string; db: string; table: string; kind: DbKind } | null>(null);
  const [syncTbl, setSyncTbl] = useState<{ connId: string; db: string; table: string; kind: DbKind } | null>(null);
  const [dataCmpTbl, setDataCmpTbl] = useState<{ connId: string; db: string; table: string; kind: DbKind } | null>(null);
  const [dbTransfer, setDbTransfer] = useState<{ connId: string; db: string } | null>(null);
  const [sqlFile, setSqlFile] = useState<{ connId: string; db: string } | null>(null);
  const [dbDict, setDbDict] = useState<{ connId: string; db: string; kind: DbKind } | null>(null);
  const [dataDict, setDataDict] = useState<{ connId: string; db: string; table: string; kind: DbKind } | null>(null);
  const [dataGen, setDataGen] = useState<{ connId: string; db: string; table: string; kind: DbKind } | null>(null);
  const [erTable, setErTable] = useState<{ connId: string; db: string; table: string } | null>(null);

  // Ctrl/Cmd+F 或 "/" 聚焦側欄搜尋框。defaultPrevented + inField 守衛避免搶走資料表內尋找 / 編輯器輸入。
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (document.body.dataset.modalCount) return; // 有對話框開啟時不要把焦點搶到背後的側欄
      const el = e.target as HTMLElement | null;
      // 別搶走可聚焦 / 互動元素的焦點：輸入框、編輯器，以及 tabIndex=0 的結果表格容器 / 欄標題、按鈕等。
      const interactive = !!el?.closest(
        "input,textarea,select,button,a[href],[contenteditable='true'],[tabindex]:not([tabindex='-1']),[role='button'],[role='menuitem'],[role='textbox']"
      );
      const inField =
        el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || !!el?.isContentEditable || interactive;
      const wantFocus =
        ((e.ctrlKey || e.metaKey) && (e.key === "f" || e.key === "F") && !inField) ||
        (e.key === "/" && !inField);
      if (!wantFocus) return;
      e.preventDefault();
      filterRef.current?.focus();
      filterRef.current?.select();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // 頂部框：term ≥ 2 時 debounce 300ms 跨資料庫搜尋表名（含未展開的庫）。目標＝目前 active 且已連線者，
  // 否則第一個已連線者。驅動不支援搜尋（如 redis）→ 靜默不顯示內嵌結果，不影響既有樹搜尋。
  useEffect(() => {
    const term = filter.trim();
    if (term.length < 2) { setSearchHits(null); setSearchBusy(false); return; }
    const target =
      connections.find((c) => c.id === activeId && connectedIds.has(c.id)) ??
      connections.find((c) => connectedIds.has(c.id));
    if (!target) { setSearchHits(null); setSearchBusy(false); return; }
    const seq = ++searchSeqRef.current;
    setSearchBusy(true);
    const h = setTimeout(() => {
      api
        .searchObjects(target.id, {
          term,
          databases: null,
          types: ["table", "view"],
          match_names: true,
          match_definitions: false,
          match_comments: false,
          case_sensitive: false,
          limit: 200,
        })
        .then((hits) => {
          if (searchSeqRef.current !== seq) return;
          setSearchHits(hits);
          setSearchBusy(false);
        })
        .catch(() => {
          if (searchSeqRef.current !== seq) return;
          setSearchHits(null); // Unsupported / 錯誤：靜默，維持既有已展開庫的樹搜尋
          setSearchBusy(false);
        });
    }, 300);
    return () => clearTimeout(h);
  }, [filter, activeId, connectedIds, connections]);

  // Esc 關閉側欄右鍵選單（連線 / 資料庫 / 程序 / 表），與對話框一致。
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(null);
      setDbMenu(null);
      setRoutineMenu(null);
      setTableMenu(null);
      setFolderMenu(null);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const setBusy = (id: string, on: boolean) =>
    setConnecting((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  // 最近使用的連線（命令面板置頂）：只記 id，連線被刪掉時自動略過。
  const [recentConns, setRecentConns] = useState<string[]>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem("dbkit:recentConns") || "[]");
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 5) : [];
    } catch { return []; }
  });
  const recordRecentConn = (id: string) =>
    setRecentConns((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 5));
  useEffect(() => {
    // 持久化放在 effect 而非 state updater：StrictMode / concurrent render 下 updater 可能重跑。
    try { localStorage.setItem("dbkit:recentConns", JSON.stringify(recentConns)); } catch { /* 忽略 */ }
  }, [recentConns]);

  const doConnect = async (id: string) => {
    const cfg = connections.find((c) => c.id === id);
    if (!cfg || connectedIds.has(id) || connecting.has(id)) return;
    // 帳密缺漏（典型：PROD 匯出檔一律不含帳密、或匯出時沒勾密碼）：直接連只會得到一句
    // 難懂的 access denied，改成先提示、按下即開編輯表單補填。密碼在 keychain，由後端判斷有無。
    if (await missingCredentials(cfg)) {
      const go = await uiConfirm(
        t("此連線尚未設定帳號或密碼（PROD 匯出檔一律不含帳密）。請先輸入帳號及密碼，再重新連線。"),
        { title: t("需要帳號及密碼：{name}", { name: cfg.name }), confirmText: t("輸入帳號及密碼") },
      );
      if (go) onEdit(cfg);
      return;
    }
    // 手動 OTP 模式：先跳窗要驗證碼。取消＝放棄這次連線（非失敗，不彈錯誤對話框）。
    const gate = await askOtpCode(cfg);
    if (gate.cancelled) return;
    setBusy(id, true);
    try {
      await api.connect(cfg, gate.code);
      useStore.getState().markConnected(id);
      recordRecentConn(id);
      expandConn(id); // 剛連上就把樹打開（上一輪殘留的收合狀態不該蓋掉新連線）
      const dbs = await api.listDatabases(id);
      setDatabases((d) => ({ ...d, [id]: dbs }));
    } catch (e: any) {
      // 連線失敗改用對話框（取代 6 秒 toast）：訊息可讀完、可全選複製，附友善提示與重試。
      const raw = e?.message ?? t("連線失敗");
      const hint = friendlyDbError(cfg.kind, raw);
      setBusy(id, false); // 先解除 connecting 狀態，避免重試被防重入擋下
      const retry = await uiConfirm(hint ? `${hint}\n\n${raw}` : raw, {
        title: t("連線失敗：{name}", { name: cfg.name }),
        confirmText: t("重試"),
      });
      if (retry) void doConnect(id);
      return;
    } finally {
      setBusy(id, false);
    }
  };

  const doDisconnect = async (id: string) => {
    await api.disconnect(id);
    // 只丟行程內的結構快取，磁碟上的留著：下次連線時仍能立即補全，再於背景重抓一次。
    invalidateSchemaCache(id);
    useStore.getState().markDisconnected(id);
    expandConn(id); // 收合是「已連線」節點的狀態，斷線後不留著（下次連上即展開）
    setDatabases((d) => ({ ...d, [id]: [] }));
    setExpandedDbs((e) => {
      const n = { ...e };
      Object.keys(n)
        .filter((k) => k.startsWith(`${id}:`))
        .forEach((k) => delete n[k]);
      return n;
    });
  };


  // 命令面板項目：連線 / 資料庫 / 已載入的資料表（含視圖）/ 常用動作。
  const paletteItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];
    // 最近使用的連線放最前面，並標註「最近使用」，Ctrl+K 後第一頁就能命中。
    for (const id of recentConns) {
      const c = connections.find((x) => x.id === id);
      if (!c) continue;
      items.push({
        id: `recent:${id}`, label: c.name, hint: t("最近使用 · {kind}", { kind: KIND_META[c.kind].label }),
        group: "conn", icon: History,
        run: () => { setActive(c.id); selectNode({ type: "connection", connId: c.id }); if (!connectedIds.has(c.id)) doConnect(c.id); },
      });
    }
    for (const c of connections) {
      items.push({
        id: `conn:${c.id}`, label: c.name, hint: KIND_META[c.kind].label, group: "conn", icon: Database,
        run: () => { setActive(c.id); selectNode({ type: "connection", connId: c.id }); if (!connectedIds.has(c.id)) doConnect(c.id); },
      });
    }
    for (const [connId, dbs] of Object.entries(databases)) {
      const cn = connections.find((c) => c.id === connId)?.name ?? "";
      for (const db of dbs) items.push({ id: `db:${connId}:${db}`, label: db, hint: cn, group: "db", icon: Database, run: () => setActive(connId) });
    }
    for (const [key, objs] of Object.entries(expandedDbs)) {
      const ci = key.indexOf(":");
      const connId = key.slice(0, ci);
      const db = key.slice(ci + 1);
      const cn = connections.find((c) => c.id === connId)?.name ?? "";
      for (const obj of [...objs.tables, ...objs.views]) {
        items.push({
          id: `tbl:${key}:${obj.name}`, label: obj.name, hint: `${cn} · ${db}`, group: obj.kind === "view" ? "view" : "table", icon: Table2,
          run: () => { setActive(connId); useStore.getState().openTable(connId, db, obj.name, "data", obj.kind); },
        });
      }
    }
    // 切到第一個查詢分頁（不寫死 __query__：第一個「查詢」分頁可被關掉）。
    items.push({ id: "act:query", label: t("開啟查詢編輯器"), group: "action", icon: FileCode2, run: () => { const s = useStore.getState(); s.setActiveTab(s.queryTabs[0]); } });
    items.push({
      id: "act:advsearch", label: t("進階物件搜尋…"), group: "action", icon: Search,
      run: () => {
        const c = connections.find((x) => x.id === activeId);
        if (c && connectedIds.has(c.id)) onAdvSearch(c.id, c.kind);
        else toast.info(t("請先選取並連線一個連線"));
      },
    });
    // 比對：開一個比對分頁（啟動畫面選來源）。
    for (const [mode, label, icon] of [
      ["text", t("比較文字 / 檔案…"), FileDiffIcon],
      ["folder", t("比較資料夾…"), FolderTreeIcon],
      ["binary", t("比較二進位檔…"), BinaryIcon],
    ] as const) {
      items.push({
        id: `act:compare:${mode}`, label, group: "action", icon,
        run: () => { useStore.getState().openCompareTab({ mode, left: null, right: null, title: t("新比對") }); },
      });
    }
    items.push({ id: "act:theme", label: t("切換深淺色主題"), group: "action", icon: Moon, run: () => useTheme.getState().toggle() });
    // 編輯器 AI 動作：只有關聯式連線才列（Mongo / Redis / Kafka 沒有可改寫的 SQL）。
    // 真正的可用性（有沒有錯誤可修、有沒有計畫可解釋）由查詢分頁在消費時判斷——
    // 側欄看不到那些狀態，在這裡猜只會猜錯。
    {
      const c = connections.find((x) => x.id === activeId) ?? null;
      if (c && supportsQueryEditorKind(c.kind) && c.kind !== "mongo" && c.kind !== "redis") {
        for (const it of aiActionItems(
          { kind: c.kind, hasError: true, hasPlan: true, hasTable: true },
          (id) => useStore.getState().requestAiAction(id),
          t,
        )) {
          items.push(it);
        }
      }
    }
    // 只有已啟用啟動鎖定時才出現——沒設鎖卻給一顆「立即鎖定」，按下去要嘛沒反應、
    // 要嘛把人關在一道他沒鑰匙的門外。
    if (onLockNow) items.push({ id: "act:lock", label: t("立即鎖定"), group: "action", icon: Lock, run: onLockNow });
    // 釘選的常用表（含未展開資料庫者）也納入索引，確保最愛永遠可搜尋。
    for (const p of pins) {
      if (!connections.some((c) => c.id === p.connId)) continue;
      const cn = connections.find((c) => c.id === p.connId)?.name ?? "";
      items.push({
        id: `pin:${p.connId}:${p.db}:${p.table}`, label: p.table, hint: `★ ${cn} · ${p.db}`, group: "pinned", icon: Star,
        run: () => { setActive(p.connId); useStore.getState().openTable(p.connId, p.db, p.table, "data", p.kind); },
      });
    }
    return items;
    // t 必須在依賴內：切換語言時 useT() 會換一個新的函式參考，此 memo 才會重算出新語言的標籤。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connections, connectedIds, databases, expandedDbs, pins, activeId, onAdvSearch, onLockNow, t, recentConns]);

  const refreshDbs = async (id: string) => {
    if (!connectedIds.has(id)) return;
    try {
      await api.clearCache(id).catch(() => {}); // 外部 gateway：清快取以強制重抓（其餘驅動 no-op）
      invalidateSchemaCache(id); // 結構快取另計：下次用到時重抓（api.clearCache 只管驅動的行程內快取）
      const dbs = await api.listDatabases(id);
      setDatabases((d) => ({ ...d, [id]: dbs }));
      toast.success(t("已重新整理"));
    } catch (e: any) {
      toast.error(e?.message ?? t("重新整理失敗"));
    }
  };

  const deleteConn = async (id: string, name: string) => {
    const ok = await uiConfirm(t("刪除連線「{name}」？此動作會一併移除已儲存的密碼。", { name }), {
      title: t("刪除連線"),
      danger: true,
      confirmText: t("刪除"),
    });
    if (!ok) return;
    try {
      await api.removeSavedConnection(id);
    } catch {
      // 即使後端清理失敗，仍從前端移除
    }
    useStore.getState().markDisconnected(id);
    useStore.getState().removeConnection(id);
    setPins((list) => { const next = removePinsForConn(list, id); persistPins(next); return next; });
    toast.success(t("連線已刪除"));
  };

  const setDbLoading = (key: string, on: boolean) =>
    setLoadingDbs((s) => {
      const n = new Set(s);
      if (on) n.add(key);
      else n.delete(key);
      return n;
    });

  // 分組資料夾展開狀態：未設定者採該類型預設值。
  const isFolderOpen = (dbKey: string, type: string) =>
    folderOpen[`${dbKey}:${type}`] ?? FOLDER_DEFAULT_OPEN[type];
  const toggleFolder = (dbKey: string, type: string) =>
    setFolderOpen((o) => ({ ...o, [`${dbKey}:${type}`]: !isFolderOpen(dbKey, type) }));

  // 讀取某資料庫的物件（表 + 視圖 + 程序 / 函式）。程序清單失敗不阻斷表載入。
  const fetchDbObjects = async (connId: string, kind: DbKind, db: string): Promise<DbObjects> => {
    const [tables, routines] = await Promise.all([
      api.listTables(connId, db),
      supportsRoutines(kind) ? api.listRoutines(connId, db).catch(() => [] as RoutineInfo[]) : Promise.resolve([] as RoutineInfo[]),
    ]);
    return splitDbObjects(tables, routines);
  };

  const toggleDb = async (connId: string, db: string) => {
    const key = `${connId}:${db}`;
    if (expandedDbs[key]) {
      setExpandedDbs((e) => {
        const next = { ...e };
        delete next[key];
        return next;
      });
      return;
    }
    const cfg = connections.find((c) => c.id === connId);
    if (!cfg) return;
    setDbLoading(key, true);
    try {
      const objs = await fetchDbObjects(connId, cfg.kind, db);
      setExpandedDbs((e) => ({ ...e, [key]: objs }));
    } catch (e: any) {
      toast.error(e?.message ?? t("讀取表失敗"));
    } finally {
      setDbLoading(key, false);
    }
  };

  // 確保某資料庫已展開（載入 objects）；已展開則 no-op。供內嵌跨庫搜尋結果「點擊定位」用。
  const ensureDbExpanded = async (connId: string, db: string) => {
    const key = `${connId}:${db}`;
    if (expandedDbs[key]) return;
    const cfg = connections.find((c) => c.id === connId);
    if (!cfg) return;
    setDbLoading(key, true);
    try {
      const objs = await fetchDbObjects(connId, cfg.kind, db);
      setExpandedDbs((e) => ({ ...e, [key]: objs }));
    } catch (e: any) {
      toast.error(e?.message ?? t("讀取表失敗"));
    } finally {
      setDbLoading(key, false);
    }
  };

  // 「在物件總管中選取」：消費進階搜尋發出的 revealRequest（展開資料庫 → 展開資料夾 →
  // 選取節點 → 捲入可視範圍）。以 nonce 觸發，即使目標相同也重跑。
  const revealRequest = useStore((s) => s.revealRequest);
  useEffect(() => {
    if (!revealRequest) return;
    const { connId, db, table, objKind } = revealRequest;
    const cfg = connections.find((c) => c.id === connId);
    if (!cfg || !connectedIds.has(connId)) return;
    let cancelled = false;
    (async () => {
      setActive(connId);
      await ensureDbExpanded(connId, db); // async：載入該庫物件（若尚未展開）
      if (cancelled) return;
      const dbKey = `${connId}:${db}`;
      const folder = objKind === "view" ? "views" : "tables";
      setFolderOpen((o) => ({ ...o, [`${dbKey}:${folder}`]: true })); // 展開對應資料夾
      selectNode({ type: "table", connId, db, table, kind: cfg.kind, objKind });
      // async 展開 + 資料夾展開後，節點需數個 frame 才進 DOM → rAF 重試（上限 ~20 frame）。
      let tries = 0;
      const tick = () => {
        if (cancelled) return;
        const el = Array.from(document.querySelectorAll<HTMLElement>("[data-tree-table]")).find(
          (n) => n.dataset.treeConn === connId && n.dataset.treeDb === db && n.dataset.treeTable === table
        );
        if (el) {
          el.scrollIntoView({ block: "nearest" });
          return;
        }
        if (tries++ < 20) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealRequest?.nonce]);

  // 強制重載某資料庫的表 / 集合清單（新增 / 刪除表 / 集合後刷新樹狀）。
  // 註：折疊中的節點會被展開以呈現剛建立的項目（刻意，符合「建立後即見」預期）。
  // 分頁內的操作（Docker 刪容器 / 拉映像…）改變了樹的內容：只重抓已展開的節點。
  const treeReload = useStore((s) => s.treeReload);
  useEffect(() => {
    if (!treeReload) return;
    if (expandedDbs[`${treeReload.connId}:${treeReload.db}`]) void refreshTables(treeReload.connId, treeReload.db);
    // 只對新的請求反應（nonce）；expandedDbs 的變動不該重觸發。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeReload?.nonce]);

  const refreshTables = async (connId: string, db: string) => {
    const cfg = connections.find((c) => c.id === connId);
    if (!cfg) return;
    const key = `${connId}:${db}`;
    setDbLoading(key, true);
    try {
      await api.clearCache(connId).catch(() => {}); // 外部 gateway：清快取以強制重抓（其餘驅動 no-op）
      // 這是所有「表清單變了」的匯流點（建表 / 刪表 / DDL 後都會走到），順手讓該庫的結構快取失效，
      // 自動完成才不會繼續提示已經不存在的欄位。
      invalidateSchemaCache(connId, db);
      const objs = await fetchDbObjects(connId, cfg.kind, db);
      setExpandedDbs((e) => ({ ...e, [key]: objs }));
    } catch (e: any) {
      // 與同檔 toggleDb 的錯誤處理一致：DDL 已成功，僅清單刷新失敗時告知使用者手動重整。
      console.warn("refreshTables failed", e);
      toast.error(t("清單刷新失敗，請手動重新整理該資料庫"));
    } finally {
      setDbLoading(key, false);
    }
  };

  // Redis：清空指定 DB（FLUSHDB）。沿用既有 query 通道（DB 前綴語法、無鍵引數，安全）。
  const flushDb = async (connId: string, db: string) => {
    const ok = await uiConfirm(t("清空 DB {db} 的所有鍵？此動作無法復原。", { db }), {
      title: t("清空資料庫"),
      danger: true,
      confirmText: t("清空"),
    });
    if (!ok) return;
    try {
      await api.runQuery(connId, `${db}:FLUSHDB`);
      toast.success(t("DB {db} 已清空", { db }));
    } catch (e: any) {
      toast.error(e?.message ?? t("清空失敗"));
    }
  };

  // 轉儲整庫結構 SQL（致敬 Navicat / DBeaver）：取所有表的建表 SQL → 另存檔。
  const dumpSchema = async (connId: string, db: string) => {
    try {
      const sql = await api.schemaDump(connId, db);
      const out = await pickSaveFile(`${db}_schema.sql`, [{ name: "SQL", extensions: ["sql"] }]);
      if (!out) return;
      await api.saveTextFile(out, sql);
      toast.success(t("已匯出結構 SQL → {out}", { out }));
    } catch (e: any) {
      toast.error(e?.message ?? t("匯出結構失敗"));
    }
  };

  // 儲存結構快照（JSON）：擷取整庫表 / 視圖 / 程序定義 → 另存檔，之後可與即時結構或另一份快照比對。
  const saveSchemaSnapshot = async (connId: string, db: string) => {
    const out = await pickSaveFile(snapshotFileName(db, new Date()), [{ name: t("結構快照"), extensions: ["json"] }]);
    if (!out) return;
    try {
      toast.info(t("擷取結構中…"));
      const name = connections.find((c) => c.id === connId)?.name ?? connId;
      const schema = await api.captureSchema(null, connId, db, `${name} / ${db}`);
      const info = await api.saveSchemaSnapshot(out, schema);
      toast.success(t("已儲存結構快照：{tables} 表 / {views} 視圖 / {routines} 程序", { tables: info.tables, views: info.views, routines: info.routines }));
    } catch (e: any) {
      toast.error(e?.message ?? t("儲存快照失敗"));
    }
  };

  // 新增集合（MongoDB，schemaless）：提示名稱 → createCollection → 刷新樹狀。
  const createCollection = async (connId: string, db: string) => {
    const name = await uiPrompt(t("集合名稱"), { title: t("新增集合"), placeholder: t("例：users") });
    if (!name?.trim()) return;
    try {
      await api.createCollection(connId, db, name.trim());
      toast.success(t("集合「{trim}」已建立", { trim: name.trim() }));
      refreshTables(connId, db);
    } catch (e: any) {
      toast.error(e?.message ?? t("建立集合失敗"));
    }
  };

  // 新增資料庫 / schema：MySQL CREATE DATABASE、PostgreSQL CREATE SCHEMA、MongoDB 具現化。
  const createDatabase = async (connId: string, kind: DbKind) => {
    const isPg = kind === "postgres";
    const label = isPg ? t("Schema 名稱") : t("資料庫名稱");
    const name = await uiPrompt(label, { title: isPg ? t("新增 Schema") : t("新增資料庫"), placeholder: t("例：app") });
    if (!name?.trim()) return;
    try {
      await api.createDatabase(connId, name.trim());
      toast.success(t("{kind}「{name}」已建立", { kind: isPg ? "Schema" : t("資料庫"), name: name.trim() }));
      refreshDbs(connId);
    } catch (e: any) {
      toast.error(e?.message ?? t("新增失敗"));
    }
  };

  // 刪除資料庫 / schema（DROP DATABASE / DROP SCHEMA CASCADE / Mongo drop）。
  // 高破壞且 CASCADE 不可逆，採 type-to-confirm（須輸入正確名稱）取代單鍵確認。後端另有系統庫硬擋。
  const dropDatabase = async (connId: string, db: string, kind: DbKind) => {
    const noun = kind === "postgres" ? "Schema" : t("資料庫");
    const cascade = kind === "postgres" ? "DROP SCHEMA … CASCADE" : isMysqlFamily(kind) ? "DROP DATABASE" : "dropDatabase";
    const isDefault = kind === "postgres" && db === "public";
    const warn = isDefault ? t("\n注意：「{db}」是此連線的預設工作 schema。", { db }) : "";
    const typed = await uiPrompt(
      t("此操作將執行 {cascade}，連帶刪除「{db}」下所有資料表 / 視圖 / 物件，無法復原。{warn}\n請輸入「{v4}」以確認：", { cascade, db, warn, v4: db }),
      { title: t("刪除{noun}", { noun }), confirmText: t("刪除"), placeholder: db },
    );
    if (typed == null) return; // 取消
    if (typed.trim() !== db) {
      toast.error(t("名稱不符，已取消刪除"));
      return;
    }
    try {
      await api.dropDatabase(connId, db);
      useStore.getState().closeTablesUnder(connId, db);
      toast.success(t("已刪除{noun}「{db}」", { noun, db }));
      refreshDbs(connId);
    } catch (e: any) {
      toast.error(e?.message ?? t("刪除失敗"));
    }
  };

  // ---- 產生 SQL（致敬 Navicat / DBeaver 的 SQL 範本）----
  const quoteId = quoteIdent;
  const qualified = qualifiedName;
  type TblRef = { connId: string; db: string; table: string; kind: DbKind; objKind?: string };
  // 產生的 SQL 一律「向右開新查詢分頁」並切過去（對標 SSMS 的 Select Top N / New Query）：
  // 不覆蓋使用者目前編輯器裡的草稿。newQueryTab 會一併切換連線並帶入 pendingSql 給新分頁消費。
  const sendQuery = (connId: string, sql: string) => {
    useStore.getState().newQueryTab(sql, connId);
  };
  // 對資料庫節點「新增查詢」：開新查詢分頁，並以 USE / search_path 把後續查詢限定到此資料庫 / schema。
  // SQLite 為單檔無多庫概念，開空白新分頁即可。
  const newQueryForDb = (connId: string, db: string, kind: DbKind) => {
    const stmt = buildUseDatabase(kind, db);
    if (stmt) sendQuery(connId, `${stmt};\n\n`);
    else useStore.getState().newQueryTab(undefined, connId);
  };
  const genSelect = (m: TblRef) =>
    sendQuery(m.connId, selectTopSql(m.kind, qualified(m.kind, m.db, m.table)));
  // 明列欄位的 SELECT（避免 SELECT *，便於刪減欄位；致敬 DataGrip / Navicat 的展開 *）。
  const genSelectColumns = async (m: TblRef) => {
    try {
      const cols = await api.tableColumns(m.connId, m.db, m.table);
      if (cols.length === 0) { genSelect(m); return; }
      const names = cols.map((c) => quoteId(m.kind, c.name)).join(", ");
      sendQuery(m.connId, selectTopSql(m.kind, qualified(m.kind, m.db, m.table), names));
    } catch (e: any) {
      toast.error(e?.message ?? t("產生 SELECT 失敗"));
    }
  };
  const genMongoFind = (m: TblRef) =>
    sendQuery(m.connId, JSON.stringify({ db: m.db, collection: m.table, filter: {} }, null, 2));
  const genMongoAggregate = (m: TblRef) =>
    sendQuery(
      m.connId,
      JSON.stringify(
        { db: m.db, collection: m.table, pipeline: [{ $match: {} }, { $group: { _id: null, count: { $sum: 1 } } }] },
        null,
        2,
      ),
    );
  const genMongoInsert = (m: TblRef) =>
    sendQuery(m.connId, JSON.stringify({ db: m.db, collection: m.table, insert: [{}] }, null, 2));
  const genCount = (m: TblRef) =>
    sendQuery(m.connId, `SELECT COUNT(*) FROM ${qualified(m.kind, m.db, m.table)};`);
  const genInsert = async (m: TblRef) => {
    try {
      const cols = await api.tableColumns(m.connId, m.db, m.table);
      const names = cols.map((c) => quoteId(m.kind, c.name)).join(", ");
      const vals = cols.map(() => "NULL").join(", ");
      sendQuery(m.connId, `INSERT INTO ${qualified(m.kind, m.db, m.table)} (${names})\nVALUES (${vals});`);
    } catch (e: any) {
      toast.error(e?.message ?? t("產生 INSERT 失敗"));
    }
  };
  const copyDdl = async (m: TblRef) => {
    try {
      await copyToClipboard(await api.tableDdl(m.connId, m.db, m.table), t("已複製建表 SQL"));
    } catch (e: any) {
      toast.error(e?.message ?? t("取得建表 SQL 失敗"));
    }
  };

  // ---- 資料表 / 集合生命週期（rename / truncate / drop）----
  const renameTable = async (m: TblRef) => {
    const name = await uiPrompt(t("新名稱"), { title: t("重新命名資料表"), defaultValue: m.table });
    if (!name?.trim() || name.trim() === m.table) return;
    try {
      await api.runQuery(m.connId, buildRenameTable(m.kind, m.db, m.table, name.trim()));
      // 舊分頁鍵已失效：關閉並以新名重開，保留原檢視（data / structure）。
      const oldKey = `${m.connId}:${m.db}:${m.table}`;
      const oldTab = useStore.getState().tabs.find((tab) => tab.key === oldKey);
      useStore.getState().closeTableTab(m.connId, m.db, m.table);
      if (oldTab) useStore.getState().openTable(m.connId, m.db, name.trim(), oldTab.view);
      toast.success(t("已重新命名為「{trim}」", { trim: name.trim() }));
      refreshTables(m.connId, m.db);
    } catch (e: any) {
      toast.error(e?.message ?? t("重新命名失敗"));
    }
  };
  // 清空資料表（DELETE 全部列）：可在交易內復原、會觸發 trigger、不重設自增。對標 Navicat「清空資料表」。
  const emptyTable = async (m: TblRef) => {
    const ok = await uiConfirm(t("清空資料表「{table}」的所有資料列（DELETE）？此操作會逐列刪除（觸發 trigger）。", { table: m.table }), {
      title: t("清空資料表"), danger: true, confirmText: t("清空"),
    });
    if (!ok) return;
    try {
      await api.runQuery(m.connId, buildDeleteAllRows(m.kind, m.db, m.table));
      useStore.getState().bumpDataReload(m.connId, m.db, m.table);
      toast.success(t("已清空「{table}」", { table: m.table }));
    } catch (e: any) {
      toast.error(e?.message ?? t("清空失敗"));
    }
  };
  // 截斷資料表（TRUNCATE）：立即清空、無法復原、不觸發 trigger，通常重設自增。對標 Navicat「截斷資料表」。
  const truncateTable = async (m: TblRef) => {
    const ok = await uiConfirm(t("截斷資料表「{table}」（TRUNCATE）？立即清空且無法復原。", { table: m.table }), {
      title: t("截斷資料表"), danger: true, confirmText: t("截斷"),
    });
    if (!ok) return;
    try {
      await api.runQuery(m.connId, buildTruncateTable(m.kind, m.db, m.table));
      // 資料表仍存在（不關分頁）；若該表資料頁開著，強制重載以反映清空。
      useStore.getState().bumpDataReload(m.connId, m.db, m.table);
      toast.success(t("已截斷「{table}」", { table: m.table }));
    } catch (e: any) {
      toast.error(e?.message ?? t("截斷失敗"));
    }
  };
  const dropTable = async (m: TblRef) => {
    const isView = m.objKind === "view";
    const noun = isView ? t("視圖") : t("資料表");
    const ok = await uiConfirm(t("刪除{noun}「{table}」？此動作無法復原。", { noun, table: m.table }), {
      title: t("刪除{noun}", { noun }), danger: true, confirmText: t("刪除"),
    });
    if (!ok) return;
    try {
      const sql = isView ? buildDropView(m.kind, m.db, m.table) : buildDropTable(m.kind, m.db, m.table);
      await api.runQuery(m.connId, sql);
      useStore.getState().closeTableTab(m.connId, m.db, m.table); // 物件消失，連帶關分頁
      toast.success(t("已刪除{noun}「{table}」", { noun, table: m.table }));
      refreshTables(m.connId, m.db);
    } catch (e: any) {
      toast.error(e?.message ?? t("刪除失敗"));
    }
  };
  const dropCollection = async (m: TblRef) => {
    const ok = await uiConfirm(t("刪除集合「{table}」？此動作無法復原。", { table: m.table }), {
      title: t("刪除集合"), danger: true, confirmText: t("刪除"),
    });
    if (!ok) return;
    try {
      await api.dropCollection(m.connId, m.db, m.table);
      useStore.getState().closeTableTab(m.connId, m.db, m.table); // 物件消失，連帶關分頁
      toast.success(t("已刪除集合「{table}」", { table: m.table }));
      refreshTables(m.connId, m.db);
    } catch (e: any) {
      toast.error(e?.message ?? t("刪除失敗"));
    }
  };
  const renameMongoCollection = async (m: TblRef) => {
    const name = await uiPrompt(t("輸入新的集合名稱："), {
      title: t("重新命名集合"), defaultValue: m.table, confirmText: t("重新命名"),
    });
    if (!name?.trim() || name.trim() === m.table) return;
    try {
      await api.mongoRenameCollection(m.connId, m.db, m.table, name.trim());
      useStore.getState().closeTableTab(m.connId, m.db, m.table);
      toast.success(t("已重新命名集合為「{name}」", { name: name.trim() }));
      refreshTables(m.connId, m.db);
    } catch (e: any) {
      toast.error(e?.message ?? t("重新命名失敗"));
    }
  };
  // 複製資料表結構：產生 CREATE TABLE 語句送往查詢編輯器，供使用者檢視後執行（不直接執行 DDL）。
  const duplicateTable = async (m: TblRef, withData = false) => {
    const name = await uiPrompt(withData ? t("複製為新資料表名稱（含資料）") : t("複製為新資料表名稱"), {
      title: withData ? t("複製資料表（含資料）") : t("複製資料表"), defaultValue: `${m.table}_copy`, placeholder: t("新表名"),
    });
    if (!name?.trim()) return;
    const dst = name.trim();
    let sql = buildDuplicateTable(m.kind, m.db, m.table, dst);
    if (withData) sql += "\n" + buildInsertAllRows(m.kind, m.db, m.table, dst);
    sendQuery(m.connId, sql);
  };

  // ---- 資料表維護 / 傾印 / 權限（對標 Navicat 子選單）----
  // 維護（MySQL）：ANALYZE / CHECK / OPTIMIZE / REPAIR，結果以伺服器查詢檢視器顯示。
  const maint = (m: TblRef, op: "ANALYZE" | "CHECK" | "OPTIMIZE" | "REPAIR") =>
    setServerQuery({ connId: m.connId, title: `${op} TABLE：${m.table}`, sql: buildTableMaintenance(op, m.db, m.table) });

  // 傾印 SQL 檔案：結構（table_ddl）；可選含資料（逐頁讀取後組方言感知的字面值 INSERT，上限 MAX 列）。
  const dumpTableSql = async (m: TblRef, withData: boolean) => {
    const path = await pickSaveFile(`${m.table}.sql`, [{ name: "SQL", extensions: ["sql"] }]);
    if (!path) return;
    try {
      let out = (await api.tableDdl(m.connId, m.db, m.table)).trim();
      if (out && !out.endsWith(";")) out += ";";
      out += "\n\n";
      if (withData) {
        const PAGE = 2000, MAX = 100000;
        // 後端把 DateTime<Utc> 顯示為「… UTC」；重載時 MySQL/PG 不接受該字面值，故傾印前剝除
        //（僅比對完整時間戳格式，不會誤傷以 " UTC" 結尾的一般文字）。
        const tsUtc = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)? UTC$/;
        // 後端把二進位欄位顯示為截斷的 0x…(N bytes) 或 <unrenderable>，無法在前端還原原始位元組 → 僅警示。
        const binCell = /^0x[0-9a-fA-F]*\.\.\. \(\d+ bytes\)$/;
        const norm = (rows: (string | null)[][]) =>
          rows.map((r) => r.map((v) => (v != null && tsUtc.test(v) ? v.slice(0, -4) : v)));
        let binaryWarn = false;
        const scan = (rows: (string | null)[][]) => {
          for (const r of rows) for (const v of r) if (v != null && (v === "<unrenderable>" || binCell.test(v))) { binaryWarn = true; return; }
        };
        // 先讀第一頁取得欄位 / 主鍵 / 總列數。
        const first = await api.tableData(m.connId, m.db, m.table, { page: 0, page_size: PAGE, filters: [], sorts: [] });
        const cols = first.columns;
        const truncated = first.total_rows > MAX;
        const onePage = first.rows.length < PAGE || first.total_rows <= first.rows.length;
        const pk = first.primary_key ?? [];
        const chunks: string[] = [];
        let total = 0;
        const add = (rows: (string | null)[][]) => {
          const room = MAX - total;
          if (room <= 0 || rows.length === 0) return;
          const take = rows.slice(0, room);
          scan(take);
          chunks.push(buildInsertValues(m.kind, m.db, m.table, cols, norm(take)));
          total += take.length;
        };
        if (onePage) {
          add(first.rows);
        } else {
          // 跨頁 OFFSET 分頁需穩定排序，否則可能漏列 / 重複。有主鍵則以主鍵排序，
          // 無主鍵則以全部欄位排序，皆自第 0 頁以該排序重抓，確保各頁順序一致。
          const sorts = (pk.length ? pk : cols).map((c) => ({ column: c, dir: "asc" as const }));
          let page = 0;
          while (total < MAX) {
            const pd = await api.tableData(m.connId, m.db, m.table, { page, page_size: PAGE, filters: [], sorts });
            add(pd.rows);
            if (pd.rows.length < PAGE) break;
            page += 1;
          }
        }
        out += chunks.length ? chunks.join("\n") + "\n" : t("-- （無資料）") + "\n";
        if (truncated) toast.info(t("資料超過 {MAX} 列，僅傾印前 {v2} 列", { MAX, v2: MAX }));
        if (binaryWarn) toast.info(t("含二進位欄位，傾印的二進位值不完整；建議用「備份」做位元組精確匯出。"));
      }
      await api.saveTextFile(path, out);
      toast.success(t("已傾印 SQL（{mode}）", { mode: withData ? t("結構與資料") : t("結構") }));
    } catch (e: any) {
      toast.error(e?.message ?? t("傾印失敗"));
    }
  };

  // 設定權限：產生 GRANT / REVOKE 範本到查詢編輯器（MySQL / PostgreSQL）。
  const genGrant = (m: TblRef) => {
    if (!isMysqlFamily(m.kind) && m.kind !== "postgres") return;
    sendQuery(m.connId, buildGrantTemplate(m.kind, m.db, m.table));
  };

  // 問 AI：選取該資料表（讓助手附帶其 schema），並把問題帶進助手輸入框。
  const askAiTable = (
    m: { connId: string; db: string; table: string; kind: DbKind; objKind: string },
    prompt: string,
  ) => {
    useStore.getState().selectNode({ type: "table", connId: m.connId, db: m.db, table: m.table, kind: m.kind, objKind: m.objKind });
    useAssistant.getState().ask(prompt);
  };

  // 右鍵 Data View →「查詢 log」：選取節點（讓 NlQueryBar 的 buildEsNlPrompt 以此為目標索引）、
  // 開一個新查詢分頁，並請該分頁掛載後自動展開既有的 NlQueryBar（不新增任何 prompt 邏輯，
  // 完整複用 src/NlQueryBar.tsx + src/nlPrompt.ts::buildEsNlPrompt，已支援一鍵「套用到編輯器」）。
  const onQueryLog = (dataView: { connId: string; db: string; table: string; kind: DbKind; objKind: string }) => {
    useStore.getState().selectNode({
      type: "table", connId: dataView.connId, db: dataView.db,
      table: dataView.table, kind: dataView.kind, objKind: dataView.objKind,
    });
    useStore.getState().requestNlAutoOpen();
    useStore.getState().newQueryTab(undefined, dataView.connId);
  };

  // 依物件種類組出資料表右鍵選單樹（item / 分隔線 / 子選單）；交由 <MenuItems> 遞迴渲染。
  // 物件資料夾（資料表 / 檢視 / 函式 / 查詢）右鍵選單：一律提供「新增查詢」（開該資料庫的空白查詢），
  // 並依資料夾種類附上對應的新增動作，末端加「重新整理」重載清單。
  const folderMenuNodes = (m: NonNullable<typeof folderMenu>): MenuNode[] => {
    const it = (label: string, onClick: () => void, danger?: boolean): MenuNode => ({ kind: "item", label, onClick, danger });
    const sep: MenuNode = { kind: "sep" };
    const ro = readonlyConns[m.connId] === true;
    if (m.kind === "kubernetes") return k8sFolderMenu({ connId: m.connId, db: m.db, plural: m.type, readonly: ro, refresh: () => refreshTables(m.connId, m.db) });
    const nodes: MenuNode[] = [it(t("新增查詢"), () => newQueryForDb(m.connId, m.db, m.kind))];
    if (m.type === "tables" && !ro)
      nodes.push(it(t("新增資料表…"), () => setDesignTable({ connId: m.connId, db: m.db, kind: m.kind })));
    if (m.type === "views")
      nodes.push(it(t("新增視圖…"), () => setCreateView({ connId: m.connId, db: m.db, kind: m.kind })));
    if (m.type === "functions" && (isMysqlFamily(m.kind) || m.kind === "postgres" || m.kind === "external"))
      nodes.push(it(t("預存程序 / 觸發器…"), () => setRoutines({ connId: m.connId, db: m.db, kind: m.kind })));
      if (SP_TEST_KINDS.has(m.kind)) nodes.push(it(t("預存程序整合測試…"), () => useStore.getState().openSpTest({ connId: m.connId, database: m.db })));
    nodes.push(sep);
    nodes.push(it(t("重新整理"), () => refreshTables(m.connId, m.db)));
    return nodes;
  };

  const tableMenuNodes = (m: NonNullable<typeof tableMenu>): MenuNode[] => {
    const it = (label: string, onClick: () => void, danger?: boolean): MenuNode => ({ kind: "item", label, onClick, danger });
    const sep: MenuNode = { kind: "sep" };
    if (m.kind === "kubernetes") {
      const conn = connections.find((c) => c.id === m.connId);
      if (!conn) return [];
      return k8sItemMenu({
        conn,
        db: m.db,
        table: m.table,
        objKind: m.objKind ?? "",
        readonly: readonlyConns[m.connId] === true,
        refresh: () => refreshTables(m.connId, m.db),
      });
    }
    if (m.kind === "docker") {
      const conn = connections.find((c) => c.id === m.connId);
      if (!conn) return [];
      return dockerItemMenu({
        conn,
        db: m.db,
        name: m.table,
        objKind: m.objKind ?? "",
        readonly: readonlyConns[m.connId] === true,
        open: () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind),
        refresh: () => refreshTables(m.connId, m.db),
        pull: (image) => setDockerPull({ connId: m.connId, image }),
      });
    }
    if (m.kind === "registry" || m.kind === "harbor") {
      const conn = connections.find((c) => c.id === m.connId);
      if (!conn) return [];
      const common = {
        conn,
        readonly: readonlyConns[m.connId] === true,
        open: () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind),
        refresh: () => refreshTables(m.connId, m.db),
      };
      return m.kind === "registry"
        ? registryItemMenu({ ...common, repo: m.db, tag: m.table })
        : harborItemMenu({ ...common, project: m.db, repo: m.table });
    }
    if (m.kind === "mongo") {
      const ro = readonlyConns[m.connId] === true;
      return [
        it(t("開啟集合"), () => useStore.getState().openTable(m.connId, m.db, m.table)),
        it(t("屬性…"), () => setTableProps({ connId: m.connId, db: m.db, table: m.table, kind: m.kind, objKind: m.objKind })),
        sep,
        it(t("查詢此集合（find）"), () => genMongoFind(m)),
        it(t("聚合範本（aggregate）"), () => genMongoAggregate(m)),
        ...(ro ? [] : [it(t("重新命名集合…"), () => renameMongoCollection(m))]),
        ...(ro ? [] : [it(t("插入範本（insert）"), () => genMongoInsert(m))]),
        it(t("複製集合名"), () => copyToClipboard(m.table, t("已複製集合名"))),
        sep,
        it(t("問 AI：解釋這個集合"), () => askAiTable(m, t("請解釋 MongoDB 集合 {db}.{table} 的用途與常見欄位結構。", { db: m.db, table: m.table }))),
        sep,
        it(t("重新整理"), () => refreshTables(m.connId, m.db)),
        ...(ro ? [] : [it(t("刪除集合"), () => dropCollection(m), true)]),
      ];
    }
    if (m.kind === "kafka") {
      const ro = readonlyConns[m.connId] === true;
      const internal = isInternalKafkaTopic(m.table);
      const nodes: MenuNode[] = [
        it(t("瀏覽訊息"), () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind)),
        it(t("主題設定 / 分區"), () => useStore.getState().openTable(m.connId, m.db, m.table, "structure", m.objKind)),
      ];
      // 新增（發佈訊息 / 建主題）：不必先開訊息瀏覽器就能從側欄直接寫入。內部主題（__consumer_offsets 等）不給寫。
      if (!ro && !internal) {
        nodes.push(sep);
        nodes.push(it(t("發佈訊息…"), () => setKafkaProduce({ connId: m.connId, topic: m.table })));
        nodes.push(it(t("從 CSV 批次發佈…"), () => setKafkaCsvProduce({ connId: m.connId, topic: m.table })));
      }
      nodes.push(sep);
      if (!ro) nodes.push(it(t("新增主題…"), () => setKafkaCreateTopic({ connId: m.connId })));
      nodes.push(it(t("消費者群組…"), () => {
        const c = connections.find((x) => x.id === m.connId);
        if (c) setKafkaGroups({ id: c.id, name: c.name });
      }));
      nodes.push(it(t("複製主題名"), () => copyToClipboard(m.table, t("已複製主題名"))));
      nodes.push(it(t("重新整理"), () => refreshTables(m.connId, m.db)));
      if (!ro && !internal) {
        nodes.push(sep);
        nodes.push(it(t("清空主題…"), async () => {
          // 雙重確認：danger confirm + 輸入主題名。清空保留主題與設定；compacted 主題 broker 會拒絕。
          if (!(await uiConfirm(
            t("將刪除主題「{name}」所有分區中的全部訊息（保留主題與設定）。已提交位移低於新起點的消費者群組，將依其 auto.offset.reset 跳位。此操作不可復原。", { name: m.table }),
            { danger: true, confirmText: t("繼續") },
          ))) return;
          const typed = await uiPrompt(t("請輸入主題名稱以確認清空"), { placeholder: m.table });
          if (typed === null) return;
          if (typed !== m.table) {
            toast.error(t("輸入的主題名稱不符，已取消"));
            return;
          }
          try {
            const rs = await api.kafkaDeleteRecords(m.connId, m.table, null, null);
            const failed = rs.filter((r) => r.error);
            if (failed.length) toast.error(t("部分分區清空失敗：{detail}", { detail: failed.map((r) => `#${r.partition} ${r.error}`).join("; ") }));
            else toast.success(t("已清空主題 {name}（{n} 個分區）", { name: m.table, n: rs.length }));
          } catch (e: any) {
            toast.error(e?.message ?? t("清空失敗"));
          }
        }, true));
        nodes.push(it(t("刪除主題…"), async () => {
          // 刪主題比清空更不可逆（連設定 / 分區配置一起消失）→ 與清空同樣採 danger confirm + 輸入主題名。
          if (!(await uiConfirm(
            t("確定刪除主題「{name}」？主題、其設定與所有分區資料都會消失，此操作不可復原。", { name: m.table }),
            { title: t("刪除主題"), danger: true, confirmText: t("繼續") },
          ))) return;
          const typed = await uiPrompt(t("請輸入主題名稱以確認刪除"), { placeholder: m.table, confirmText: t("刪除") });
          if (typed === null) return;
          if (typed !== m.table) {
            toast.error(t("輸入的主題名稱不符，已取消"));
            return;
          }
          try {
            await api.kafkaDeleteTopic(m.connId, m.table);
            useStore.getState().closeTableTab(m.connId, m.db, m.table); // 主題消失，連帶關分頁
            toast.success(t("已刪除主題 {name}", { name: m.table }));
            refreshTables(m.connId, m.db);
          } catch (e: any) {
            toast.error(e?.message ?? t("刪除失敗"));
          }
        }, true));
      }
      return nodes;
    }
    if (m.kind === "elastic") {
      if (m.objKind === "data_view") {
        // Data View（分組後的 data stream）：與單一索引選單完全分開——
        // 真正的 data stream 不合法用 DELETE /{index} 刪除（須走未串接的 _data_stream API），
        // 故刻意不提供「刪除」；其餘動作複用單一索引既有的處理函式，僅替換文案。
        return [
          it(t("查詢 log"), () => onQueryLog(m)),
          sep,
          it(t("開啟 Data View"), () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind)),
          it(t("檢視 Mapping…"), () => setEsMapping({ connId: m.connId, index: m.table })),
          it(t("複製 Data View 名稱"), () => copyToClipboard(m.table, t("已複製 Data View 名稱"))),
          it(t("重新整理"), () => refreshTables(m.connId, m.db)),
        ];
      }
      const ro = readonlyConns[m.connId] === true;
      const nodes: MenuNode[] = [
        it(t("開啟索引"), () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind)),
        it(t("檢視 Mapping…"), () => setEsMapping({ connId: m.connId, index: m.table })),
        it(t("複製索引名"), () => copyToClipboard(m.table, t("已複製索引名"))),
        it(t("重新整理"), () => refreshTables(m.connId, m.db)),
      ];
      if (!ro) {
        nodes.push(sep);
        nodes.push(it(t("刪除索引…"), async () => {
          if (!(await uiConfirm(
            t("確定刪除索引「{name}」？此操作不可復原。", { name: m.table }),
            { title: t("刪除索引"), danger: true, confirmText: t("刪除") },
          ))) return;
          try {
            await api.esDeleteIndex(m.connId, m.table);
            toast.success(t("已刪除索引 {name}", { name: m.table }));
            refreshTables(m.connId, m.db);
          } catch (e: any) {
            toast.error(e?.message ?? t("刪除失敗"));
          }
        }, true));
      }
      return nodes;
    }
    if (m.kind === "rabbitmq") {
      const ro = readonlyConns[m.connId] === true;
      const nodes: MenuNode[] = [
        it(t("瀏覽訊息"), () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind)),
        it(t("佇列詳情"), () => useStore.getState().openTable(m.connId, m.db, m.table, "structure", m.objKind)),
        it(t("複製佇列名"), () => copyToClipboard(m.table, t("已複製佇列名"))),
        it(t("重新整理"), () => refreshTables(m.connId, m.db)),
      ];
      if (!ro) {
        nodes.splice(2, 0, it(t("發布到此佇列…"), () => setRabbitPublish({ connId: m.connId, routingKey: m.table })));
        nodes.push(sep);
        nodes.push(it(t("清空佇列…"), async () => {
          // 雙重確認：danger confirm + 輸入佇列名。清空保留佇列本身。
          if (!(await uiConfirm(
            t("將刪除佇列「{name}」中的全部訊息（保留佇列本身）。此操作不可復原。", { name: m.table }),
            { danger: true, confirmText: t("繼續") },
          ))) return;
          const typed = await uiPrompt(t("請輸入佇列名稱以確認清空"), { placeholder: m.table });
          if (typed === null) return;
          if (typed !== m.table) {
            toast.error(t("輸入的佇列名稱不符，已取消"));
            return;
          }
          try {
            await api.rabbitmqPurge(m.connId, m.table);
            toast.success(t("已清空佇列 {name}", { name: m.table }));
            refreshTables(m.connId, m.db);
          } catch (e: any) {
            toast.error(e?.message ?? t("清空失敗"));
          }
        }, true));
        nodes.push(it(t("刪除佇列…"), async () => {
          if (!(await uiConfirm(
            t("確定刪除佇列「{name}」？此操作不可復原。", { name: m.table }),
            { title: t("刪除佇列"), danger: true, confirmText: t("刪除") },
          ))) return;
          try {
            await api.rabbitmqDeleteQueue(m.connId, m.table);
            toast.success(t("已刪除佇列 {name}", { name: m.table }));
            refreshTables(m.connId, m.db);
          } catch (e: any) {
            toast.error(e?.message ?? t("刪除失敗"));
          }
        }, true));
      }
      return nodes;
    }
    const isView = m.objKind === "view";
    const isMyPg = isMysqlFamily(m.kind) || m.kind === "postgres";
    // 唯讀連線：隱藏會寫入 / 破壞資料的動作（新增列 / 匯入 / 產生資料 / 改名 / 複製含資料 / 清空 / 截斷 / 刪除）。
    const ro = readonlyConns[m.connId] === true;
    const nodes: MenuNode[] = [];
    // 開啟 / 設計
    nodes.push(it(isView ? t("開啟視圖") : t("開啟資料表"), () => useStore.getState().openTable(m.connId, m.db, m.table, "data", m.objKind)));
    nodes.push(it(isPinned(pins, m) ? t("取消釘選") : t("釘選到常用"), () => togglePinned({ connId: m.connId, db: m.db, table: m.table, kind: m.objKind ?? "table" })));
    nodes.push(it(t("屬性…"), () => setTableProps({ connId: m.connId, db: m.db, table: m.table, kind: m.kind, objKind: m.objKind })));
    if (!isView) {
      nodes.push(it(t("設計資料表"), () => useStore.getState().openTable(m.connId, m.db, m.table, "structure")));
      if (!ro) nodes.push(it(t("新增資料表…"), () => setDesignTable({ connId: m.connId, db: m.db, kind: m.kind })));
      if (!ro) nodes.push(it(t("新增資料列…"), () => {
        useStore.getState().openTable(m.connId, m.db, m.table);
        useStore.getState().requestInsert(`${m.connId}:${m.db}:${m.table}`);
      }));
    }
    // 設計檢視：載入 SELECT 定義編輯後 CREATE OR REPLACE。僅 MySQL / PG。
    if (!ro && isView && isMyPg) nodes.push(it(t("設計檢視…"), () => setViewDesign({ connId: m.connId, db: m.db, view: m.table, kind: m.kind })));
    if (!ro && isView) nodes.push(it(t("新增檢視…"), () => setCreateView({ connId: m.connId, db: m.db, kind: m.kind })));
    // 查詢產生
    nodes.push(sep);
    nodes.push(it(t("查詢前 100 筆"), () => genSelect(m)));
    nodes.push(it(t("查詢前 100 筆（明列欄位）"), () => genSelectColumns(m)));
    nodes.push(it("SELECT COUNT(*)", () => genCount(m)));
    nodes.push(it(t("產生 INSERT 範本"), () => genInsert(m)));
    nodes.push(it(t("複製建表 SQL"), () => copyDdl(m)));
    nodes.push(it(t("複製表名"), () => copyToClipboard(m.table, t("已複製表名"))));
    // 問 AI（帶入此表 schema）
    nodes.push({
      kind: "sub", label: t("問 AI"), children: [
        it(t("解釋這張表"), () => askAiTable(m, t("請解釋資料表 {db}.{table} 的用途，以及每個欄位代表什麼。", { db: m.db, table: m.table }))),
        it(t("寫常用查詢"), () => askAiTable(m, t("針對資料表 {db}.{table}，寫出 5 個實用的 SQL 查詢，每個都加上中文註解說明用途。", { db: m.db, table: m.table }))),
        it(t("最佳化建議"), () => askAiTable(m, t("檢視資料表 {db}.{table} 的結構與索引，給我效能與設計上的最佳化建議。", { db: m.db, table: m.table }))),
        sep,
        it(t("DBA 審查結構…"), () => setSchemaReview({ connId: m.connId, db: m.db, table: m.table, kind: m.kind })),
      ],
    });
    // 匯入 / 匯出 / 傾印 / 文件 / 資料產生
    nodes.push(sep);
    if (!isView && !ro) nodes.push(it(t("匯入精靈…"), () => setImportTbl({ connId: m.connId, db: m.db, table: m.table })));
    nodes.push(it(t("匯出精靈…"), () => setExportTbl({ connId: m.connId, db: m.db, table: m.table })));
    if (isMysqlFamily(m.kind) || m.kind === "postgres" || m.kind === "sqlite")
      nodes.push(it(t("查詢建構器…"), () => setBuilderTbl({ connId: m.connId, db: m.db, table: m.table, kind: m.kind })));
    if (!isView && (isMysqlFamily(m.kind) || m.kind === "postgres" || m.kind === "sqlite"))
      nodes.push(it(t("資料傳輸…"), () => setTransferTbl({ connId: m.connId, db: m.db, table: m.table })));
    if (supportsSchemaCompare(m.kind))
      nodes.push(it(t("結構比對…"), () => setSyncTbl({ connId: m.connId, db: m.db, table: m.table, kind: m.kind })));
    if (supportsSchemaCompare(m.kind) && !isView)
      nodes.push(it(t("資料比對…"), () => setDataCmpTbl({ connId: m.connId, db: m.db, table: m.table, kind: m.kind })));
    nodes.push({
      kind: "sub", label: t("傾印 SQL 檔案"), children: [
        it(t("結構"), () => dumpTableSql(m, false)),
        ...(!isView ? [it(t("結構與資料"), () => dumpTableSql(m, true))] : []),
      ],
    });
    nodes.push(it(t("資料字典…"), () => setDataDict({ connId: m.connId, db: m.db, table: m.table, kind: m.kind })));
    if (!isView && !ro) nodes.push(it(t("資料產生…"), () => setDataGen({ connId: m.connId, db: m.db, table: m.table, kind: m.kind })));
    // 維護 / 權限 / 模型
    const tail: MenuNode[] = [];
    if (!isView && isMysqlFamily(m.kind)) {
      tail.push({
        kind: "sub", label: t("維護"), children: [
          it(t("分析資料表 (ANALYZE)"), () => maint(m, "ANALYZE")),
          it(t("檢查資料表 (CHECK)"), () => maint(m, "CHECK")),
          it(t("最佳化資料表 (OPTIMIZE)"), () => maint(m, "OPTIMIZE")),
          it(t("修復資料表 (REPAIR)"), () => maint(m, "REPAIR")),
        ],
      });
    }
    if (isMyPg) tail.push(it(t("設定權限…"), () => genGrant(m)));
    // 逆向至模型：關聯式（MySQL 系 / PG / SQLite）皆有外鍵關係可視化。
    if (isMysqlFamily(m.kind) || m.kind === "postgres" || m.kind === "sqlite")
      tail.push(it(t("逆向至模型…"), () => setErTable({ connId: m.connId, db: m.db, table: m.table })));
    if (tail.length) { nodes.push(sep); nodes.push(...tail); }
    // 生命週期（唯讀連線全部隱藏，避免破壞資料 / 結構）
    if (!ro) {
      nodes.push(sep);
      // 視圖改名：PG 容許 ALTER … RENAME；MySQL/SQLite 不支援 view 改名，隱藏以免必定失敗。
      if (!isView || m.kind === "postgres") nodes.push(it(t("重新命名…"), () => renameTable(m)));
      if (!isView) nodes.push({
        kind: "sub", label: t("複製資料表"), children: [
          it(t("結構…"), () => duplicateTable(m)),
          it(t("含資料…"), () => duplicateTable(m, true)),
        ],
      });
      if (!isView) nodes.push(it(t("清空資料表（DELETE）"), () => emptyTable(m), true));
      if (!isView) nodes.push(it(t("截斷資料表（TRUNCATE）"), () => truncateTable(m), true));
      nodes.push(it(isView ? t("刪除視圖") : t("刪除資料表"), () => dropTable(m), true));
    }
    // 重新整理
    nodes.push(sep);
    nodes.push(it(t("重新整理"), () => refreshTables(m.connId, m.db)));
    return nodes;
  };

  // 刪除函式 / 預存程序（樹節點右鍵）。
  const dropRoutine = async (connId: string, db: string, kind: DbKind, r: RoutineInfo) => {
    const label = r.routine_type === "procedure" ? t("預存程序") : t("函式");
    const ok = await uiConfirm(t("刪除{label}「{name}」？此動作無法復原。", { label, name: r.name }), { title: t("刪除{label}", { label }), danger: true, confirmText: t("刪除") });
    if (!ok) return;
    try {
      await api.execDdl(connId, buildDropRoutine(kind, db, r));
      toast.success(t("已刪除{label}「{name}」", { label, name: r.name }));
      refreshTables(connId, db);
    } catch (e: any) {
      toast.error(e?.message ?? t("刪除失敗"));
    }
  };
  // 複製函式 / 預存程序的建立 SQL（讀取定義後置入剪貼簿）。
  const copyRoutineDdl = async (connId: string, db: string, r: RoutineInfo) => {
    try {
      await copyToClipboard(await api.routineDefinition(connId, db, r.name, r.routine_type), t("已複製建立 SQL"));
    } catch (e: any) {
      toast.error(e?.message ?? t("讀取定義失敗"));
    }
  };
  // 組函式 / 預存程序右鍵選單樹（對標 Navicat：設計 / 執行 / 新增 / 複製 / 刪除）。
  const routineMenuNodes = (m: NonNullable<typeof routineMenu>): MenuNode[] => {
    const it = (label: string, onClick: () => void, danger?: boolean): MenuNode => ({ kind: "item", label, onClick, danger });
    const sep: MenuNode = { kind: "sep" };
    const r = m.routine;
    const label = r.routine_type === "procedure" ? t("程序") : t("函式");
    // external（gateway）連線為唯讀：不提供新增 / 刪除（按了必被後端擋下）。
    const ro = m.kind === "external" || readonlyConns[m.connId] === true;
    return [
      it(t("設計{label}", { label }), () => setRoutines({ connId: m.connId, db: m.db, kind: m.kind, initial: r })),
      it(t("執行{label}…", { label }), () => setRoutines({ connId: m.connId, db: m.db, kind: m.kind, initial: r, initialAction: "exec" })),
      ...(SP_TEST_KINDS.has(m.kind) && r.routine_type !== "trigger"
        ? [it(t("整合測試…"), () => useStore.getState().openSpTest({ connId: m.connId, database: m.db, routine: r.name }))]
        : []),
      ...(ro ? [] : [
        sep,
        it(t("新增函式…"), () => setRoutines({ connId: m.connId, db: m.db, kind: m.kind, newType: "function" })),
        it(t("新增程序…"), () => setRoutines({ connId: m.connId, db: m.db, kind: m.kind, newType: "procedure" })),
      ]),
      sep,
      it(t("複製名稱"), () => copyToClipboard(r.name, t("已複製名稱"))),
      it(t("複製建立 SQL"), () => copyRoutineDdl(m.connId, m.db, r)),
      ...(ro ? [] : [
        sep,
        it(t("刪除{label}…", { label }), () => dropRoutine(m.connId, m.db, m.kind, r), true),
      ]),
      sep,
      it(t("重新整理"), () => refreshTables(m.connId, m.db)),
    ];
  };

  const menuConn = menu ? connections.find((x) => x.id === menu.id) ?? null : null;

  // 搜尋過濾：連線、資料庫、物件都依名稱；搜尋資料庫 / 物件名也會讓其所屬連線浮現。
  const q = filter.trim().toLowerCase();
  const objNames = (o: DbObjects) =>
    [...o.tables, ...o.views].map((x) => x.name).concat([...o.procedures, ...o.functions].map((r) => r.name));
  const dbNodeLabel = (c: ConnectionConfig, db: string) =>
    redisDbLabel(redisDbNames, c.id, db) ?? containerDbNode(c.kind, db)?.label ?? db;
  const dbNameMatches = (c: ConnectionConfig, db: string) =>
    !q || db.toLowerCase().includes(q) || dbNodeLabel(c, db).toLowerCase().includes(q);
  const dbVisible = (c: ConnectionConfig, db: string) => {
    if (!q || c.name.toLowerCase().includes(q) || dbNameMatches(c, db)) return true;
    const o = expandedDbs[`${c.id}:${db}`];
    return !!o && objNames(o).some((n) => n.toLowerCase().includes(q));
  };
  const connVisible = (c: ConnectionConfig) =>
    !q || c.name.toLowerCase().includes(q) || (databases[c.id] ?? []).some((db) => dbVisible(c, db));
  const tableVisible = (connName: string, tName: string) =>
    !q || connName.toLowerCase().includes(q) || tName.toLowerCase().includes(q);
  const visibleConns = connections.filter(connVisible);
  // 側欄的資料庫種類區塊：有連線的種類，依 KIND_META 的順序。
  const connKinds = (Object.keys(KIND_META) as DbKind[]).filter((k) => connections.some((c) => c.kind === k));
  // 跨庫搜尋 / 全資料庫搜尋的目標連線：目前 active 且已連線者，否則第一個已連線者。
  const searchTarget =
    connections.find((c) => c.id === activeId && connectedIds.has(c.id)) ??
    connections.find((c) => connectedIds.has(c.id)) ?? null;

  /** 側欄一條資料庫連線：連線列（拖曳接線由 GroupedSection 給）+ 展開後的資料庫 / 物件樹。 */
  const renderConn = (c: ConnectionConfig, dnd: ItemDnd) => {
    const meta = KIND_META[c.kind];
    const connected = connectedIds.has(c.id);
    const busy = connecting.has(c.id);
    const treeCollapsed = collapsedConns.has(c.id);
    return (
      <div>
        <div
          // 拖曳掛在「連線這一列」而不是外層容器：容器包含展開後的整棵資料庫樹，
          // 掛在容器上會讓落點指示線橫跨整棵樹，上/下半判斷也會以整棵樹的高度計算。
          {...dnd.rowProps}
          onClick={() => { setActive(c.id); selectNode({ type: "connection", connId: c.id }); }}
          // 雙擊：未連線＝連線；已連線＝收合 / 展開資料庫樹，**不中斷連線**。
          // 斷線是明確動作，只走右鍵選單的「中斷連線」——把樹收起來不該把 session
          // （以及走 OTP 的 gateway 那次驗證）一起丟掉。
          onDoubleClick={() => (connected ? toggleConnCollapsed(c.id) : doConnect(c.id))}
          onContextMenu={(e) => {
            e.preventDefault();
            setActive(c.id);
            selectNode({ type: "connection", connId: c.id });
            setMenu({ id: c.id, x: e.clientX, y: e.clientY });
          }}
          style={connColors[c.id] ? { boxShadow: `inset 3px 0 0 ${connColors[c.id]}` } : undefined}
          className={`group flex items-center gap-2 px-3 py-1.5 cursor-pointer ${
            activeId === c.id ? "relative bg-accent/12 before:content-[''] before:absolute before:left-0 before:inset-y-0 before:w-[2px] before:bg-accent" : "hover:bg-fg/5"
          } ${dnd.rowClass}`}
        >
          {/* 收合 / 展開箭頭（樣式對齊資料庫節點）。只在已連線時可按——未連線沒有樹可收，
              但仍佔位，讓連線名稱在連線前後維持同一條垂直對齊線。 */}
          {connected ? (
            <button type="button"
              title={treeCollapsed ? t("展開資料庫清單") : t("收合資料庫清單（不會中斷連線）")}
              aria-label={treeCollapsed ? t("展開資料庫清單") : t("收合資料庫清單（不會中斷連線）")}
              onClick={(e) => { e.stopPropagation(); toggleConnCollapsed(c.id); }}
              className="w-3 flex items-center justify-center shrink-0 text-fg/35 hover:text-fg/80">
              <Icon icon={ChevronRight} size={13} className={`transition-transform ${treeCollapsed ? "" : "rotate-90"}`} />
            </button>
          ) : (
            <span className="w-3 shrink-0" />
          )}
          {busy ? (
            <span className="w-3.5 h-3.5 shrink-0 grid place-items-center">
              <Icon icon={Loader2} size={14} className="text-fg/50 animate-spin" />
            </span>
          ) : (
            // 依資料庫類型顯示圖示（取代原狀態圓點）：已連線=亮色（kind 色）、未連線=灰暗。
            <span
              className={`shrink-0 flex ${connected ? "" : "text-fg/35"}`}
              style={connected ? { color: meta.color } : undefined}
              title={connected ? `${meta.label}${t(" · 已連線")}` : `${meta.label}${t(" · 未連線")}`}
            >
              <Icon icon={kindIcon(c.kind)} size={14} />
            </span>
          )}
          <span className="truncate flex-1" title={`${c.name} · ${KIND_META[c.kind].label} · ${hostLabel(c)}`}>{c.name}</span>
          {isProdConn(c) && <span className="shrink-0 text-[9px] px-1 rounded bg-red-500/25 text-red-300/90" title={t("正式環境：執行查詢前會跳確認")}>PROD</span>}
          {readonlyConns[c.id] && <span className="shrink-0 text-[9px] px-1 rounded bg-amber-400/20 text-amber-300/90" title={t("唯讀模式：擋寫入 / DDL 與資料格編輯")}>{t("唯讀")}</span>}
          {tempUnlocks[c.id] && (
            <span className="shrink-0 text-[9px] px-1 rounded bg-orange-500/25 text-orange-200" data-temp-unlock={c.id}
              title={t("唯讀連線暫時解鎖中，{time} 自動鎖回", { time: new Date(tempUnlocks[c.id]).toLocaleTimeString() })}>{t("暫時解鎖")}</span>
          )}
          <button type="button" title={t("編輯連線")}
            onClick={(e) => { e.stopPropagation(); onEdit(c); }}
            className="w-5 h-5 shrink-0 items-center justify-center rounded text-fg/40 hover:bg-fg/15 hover:text-fg/80 hidden group-hover:flex">
            <Icon icon={Pencil} size={13} />
          </button>
          <button type="button" title={t("刪除連線")}
            onClick={(e) => { e.stopPropagation(); deleteConn(c.id, c.name); }}
            className="w-5 h-5 shrink-0 items-center justify-center rounded text-fg/40 hover:bg-fg/15 hover:text-red-300 hidden group-hover:flex">
            <Icon icon={Trash2} size={13} />
          </button>
        </div>
        {connected && !treeCollapsed && databases[c.id] && databases[c.id].length === 0 && (
          <div className="pl-7 pr-3 py-1 text-fg/25 text-xs">{t("（無資料庫）")}</div>
        )}
        {connected && !treeCollapsed &&
          (databases[c.id] ?? []).filter((db) => dbVisible(c, db)).map((db) => {
            const dbKey = `${c.id}:${db}`;
            const objs = expandedDbs[dbKey];
            const loading = loadingDbs.has(dbKey);
            const isRedis = c.kind === "redis";
            // external（gateway）走 SQL 分支：用資料夾 + 每庫篩選框（適合大量表），右鍵亦可新增查詢。
            const isSqlKind = isMysqlFamily(c.kind) || c.kind === "postgres" || c.kind === "sqlite" || c.kind === "external" || c.kind === "mssql" || c.kind === "oracle";
            const canRoutines = supportsRoutines(c.kind);
            // 全域搜尋命中資料庫名時，該庫底下所有物件視為符合（與連線名命中時的行為一致）。
            const dbNameHit = !!q && dbNameMatches(c, db);
            const objNameVisible = (name: string) => tableVisible(c.name, name) || dbNameHit;

            // 樹中的單一資料表 / 視圖節點（沿用選取 / 雙擊開啟 / 右鍵產生 SQL）。indent 控制縮排深度。
            const objNode = (obj: TableInfo, indent: string, label?: string) => (
              <div
                key={`${obj.kind}:${obj.name}`}
                data-tree-conn={c.id}
                data-tree-db={db}
                data-tree-table={obj.name}
                onClick={() => {
                  setActive(c.id);
                  selectNode({ type: "table", connId: c.id, db, table: obj.name, kind: c.kind, objKind: obj.kind });
                  // 單擊即開啟資料分頁（openTable 會去重：已開的表只切換、不重複開）。
                  useStore.getState().openTable(c.id, db, obj.name, "data", obj.kind);
                }}
                onContextMenu={
                  c.kind !== "redis"
                    ? (e) => {
                        e.preventDefault();
                        setActive(c.id);
                        selectNode({ type: "table", connId: c.id, db, table: obj.name, kind: c.kind, objKind: obj.kind });
                        setTableMenu({ connId: c.id, db, table: obj.name, kind: c.kind, objKind: obj.kind, x: e.clientX, y: e.clientY });
                      }
                    : undefined
                }
                className={`${indent} pr-3 py-1.5 text-fg/55 cursor-pointer truncate flex items-center gap-1.5 ${
                  selectedNode?.type === "table" && selectedNode.connId === c.id &&
                  selectedNode.db === db && selectedNode.table === obj.name
                    ? "relative bg-accent/12 before:content-[''] before:absolute before:left-0 before:inset-y-0 before:w-[2px] before:bg-accent" : "hover:bg-fg/5"
                }`}
                title={containerObjTitle(c.kind, obj.kind) ?? t("單擊開啟資料；右鍵可產生 SELECT / 更多動作")}
              >
                {(() => {
                  const ci = containerObjIcon(c.kind, obj.kind);
                  if (ci) return <Icon icon={ci.icon} size={14} className={`shrink-0 ${ci.cls}`} />;
                  return (
                    <Icon icon={obj.kind === "view" ? Eye : obj.kind === "data_view" ? Layers : Table2} size={14}
                      className={`shrink-0 ${
                        obj.kind === "view" ? "text-purple-300/80" : obj.kind === "data_view" ? "text-teal-300/80" : "text-sky-300/70"
                      }`} />
                  );
                })()}
                <span className="truncate">{label ?? obj.name}</span>
              </div>
            );

            // 樹中的單一函式 / 預存程序節點（雙擊開定義編輯器；圖示 + tooltip 區分種類）。
            const routineNode = (r: RoutineInfo) => {
              const isProc = r.routine_type === "procedure";
              return (
                <div
                  key={`${r.routine_type}:${r.name}:${r.signature ?? ""}`}
                  onDoubleClick={() => setRoutines({ connId: c.id, db, kind: c.kind, initial: r })}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setActive(c.id);
                    setRoutineMenu({ connId: c.id, db, kind: c.kind, routine: r, x: e.clientX, y: e.clientY });
                  }}
                  className="pl-16 pr-3 py-1 text-fg/55 hover:bg-fg/5 cursor-pointer truncate flex items-center gap-1.5"
                  title={t("{type}「{name}」（雙擊設計 / 編輯；右鍵更多）", { type: isProc ? t("預存程序") : t("函式"), name: r.name })}
                >
                  <Icon icon={isProc ? Cog : FunctionSquare} size={14}
                    className={`shrink-0 ${isProc ? "text-amber-300/90" : "text-emerald-300/80"}`} />
                  <span className="truncate">{r.name}</span>
                </div>
              );
            };

            // 物件分組資料夾（資料表 / 檢視 / 函式）。收藏查詢已移至側欄頂層「收藏查詢」區。
            const folderNode = (type: string, glyphIcon: LucideIcon, color: string, label: string, count: number, body: ReactNode) => {
              // 搜尋/篩選命中時自動展開：使用者手動/預設展開，或（全域搜尋或本庫篩選中且此資料夾有命中）。
              // 清除搜尋後 filtering=false，open 回落到手動/預設狀態，不寫入 folderOpen、不殘留。
              const filtering = !!q || !!(dbFilter[dbKey] ?? "").trim();
              const open = isFolderOpen(dbKey, type) || (filtering && count > 0);
              return (
                <div key={type}>
                  <div
                    onClick={() => toggleFolder(dbKey, type)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActive(c.id);
                      setFolderMenu({ connId: c.id, db, kind: c.kind, type, x: e.clientX, y: e.clientY });
                    }}
                    className="pl-11 pr-3 py-1.5 hover:bg-fg/5 cursor-pointer flex items-center gap-1.5 select-none"
                  >
                    <Icon icon={ChevronRight} size={13} className={`shrink-0 text-fg/35 transition-transform ${open ? "rotate-90" : ""}`} />
                    <Icon icon={glyphIcon} size={14} className={`shrink-0 ${color}`} />
                    <span className="text-fg/70 truncate flex-1">{label}</span>
                    <span className="text-fg/30 text-[11px] tabular-nums">{count}</span>
                  </div>
                  {open && (count > 0 ? body : <div className="pl-16 pr-3 py-1 text-fg/25 text-xs">{t("（無）")}</div>)}
                </div>
              );
            };

            return (
              <div key={db}>
                <div
                  data-db-node={db}
                  onClick={() => {
                    toggleDb(c.id, db);
                    setActive(c.id);
                    selectNode({ type: "database", connId: c.id, db, kind: c.kind });
                  }}
                  onContextMenu={(isRedis || isSqlKind || c.kind === "mongo" || c.kind === "kafka" || c.kind === "elastic" || c.kind === "rabbitmq" || isContainerKind(c.kind)) ? (e) => {
                    e.preventDefault();
                    setActive(c.id);
                    selectNode({ type: "database", connId: c.id, db, kind: c.kind });
                    setDbMenu({ connId: c.id, db, x: e.clientX, y: e.clientY });
                  } : undefined}
                  className={`pl-7 pr-3 py-1.5 text-fg/70 cursor-pointer truncate flex items-center gap-1.5 ${
                    selectedNode?.type === "database" && selectedNode.connId === c.id && selectedNode.db === db
                      ? "relative bg-accent/12 before:content-[''] before:absolute before:left-0 before:inset-y-0 before:w-[2px] before:bg-accent" : "hover:bg-fg/5"
                  }`}
                >
                  <span className="w-3 flex items-center justify-center shrink-0">
                    {loading
                      ? <Icon icon={Loader2} size={13} className="text-fg/40 animate-spin" />
                      : <Icon icon={ChevronRight} size={13} className={`text-fg/35 transition-transform ${objs ? "rotate-90" : ""}`} />}
                  </span>
                  <span className="shrink-0 flex" style={{ color: meta.color }}><Icon icon={containerDbNode(c.kind, db)?.icon ?? Database} size={14} /></span>
                  <span className="truncate">{dbNodeLabel(c, db)}</span>
                </div>

                {objs && isSqlKind && (() => {
                  // 每庫獨立篩選（與全域搜尋 AND）；套用後再算數量，使資料夾徽章與顯示列數一致。
                  const dq = (dbFilter[dbKey] ?? "").trim().toLowerCase();
                  const dbMatch = (name: string) => !dq || name.toLowerCase().includes(dq);
                  const vTables = objs.tables.filter((o) => objNameVisible(o.name) && dbMatch(o.name));
                  const vViews = objs.views.filter((o) => objNameVisible(o.name) && dbMatch(o.name));
                  const vProcs = objs.procedures.filter((r) => objNameVisible(r.name) && dbMatch(r.name));
                  const vFns = objs.functions.filter((r) => objNameVisible(r.name) && dbMatch(r.name));
                  return (
                    <>
                      <div className="pl-11 pr-3 py-1">
                        <div className="relative">
                          <Icon icon={Search} size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg/30" />
                          <input
                            value={dbFilter[dbKey] ?? ""}
                            onChange={(e) => setDbFilter((m) => ({ ...m, [dbKey]: e.target.value }))}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => { if (e.key === "Escape" && (dbFilter[dbKey] ?? "")) { e.stopPropagation(); setDbFilter((m) => ({ ...m, [dbKey]: "" })); } }}
                            placeholder={t("篩選 {db} 表名…", { db })}
                            title={t("只篩選此資料庫的表 / 檢視 / 程序 / 函式名稱")}
                            className="w-full bg-inset border border-fg/10 rounded pl-6 pr-2 py-0.5 text-[11px] outline-none focus:border-accent"
                          />
                        </div>
                      </div>
                      {folderNode("tables", Table2, "text-sky-300/80", t("資料表"), vTables.length,
                        <>{vTables.map((o) => objNode(o, "pl-16"))}</>)}
                      {folderNode("views", Eye, "text-purple-300/80", t("檢視"), vViews.length,
                        <>{vViews.map((o) => objNode(o, "pl-16"))}</>)}
                      {canRoutines && folderNode("procedures", Cog, "text-amber-300/90", t("預存程序"), vProcs.length,
                        <>{vProcs.map(routineNode)}</>)}
                      {canRoutines && folderNode("functions", FunctionSquare, "text-emerald-300/80", t("函式"), vFns.length,
                        <>{vFns.map(routineNode)}</>)}
                    </>
                  );
                })()}

                {objs && c.kind === "kubernetes" && (() => {
                  // Kubernetes：依種類分資料夾（table 名稱是 `種類/名稱`）；資料夾預設收合，Pod 多時也不會一展開就淹沒側欄。
                  const visible = objs.tables.filter((o) => objNameVisible(o.name));
                  const kinds = db === K8S_CLUSTER_DB ? K8S_CLUSTER_TREE_KINDS : K8S_TREE_KINDS;
                  const groups = new Map<string, TableInfo[]>();
                  for (const o of visible) {
                    const p = splitTreeName(o.name).plural;
                    const g = groups.get(p);
                    if (g) g.push(o); else groups.set(p, [o]);
                  }
                  return (
                    <>
                      {kinds.map((plural) => {
                        const items = groups.get(plural) ?? [];
                        if (items.length === 0 && (plural === "horizontalpodautoscalers" || plural === "ingresses" || plural === "customresourcedefinitions")) return null;
                        return folderNode(plural, k8sKindIcon(plural), "text-sky-300/80", K8S_FOLDER_LABEL[plural] ?? plural, items.length,
                          <>{items.map((o) => objNode(o, "pl-16", splitTreeName(o.name).name))}</>);
                      })}
                    </>
                  );
                })()}

                {objs && !isSqlKind && c.kind !== "kubernetes" && (
                  <>
                    {objs.tables.filter((o) => objNameVisible(o.name)).map((o) => objNode(o, "pl-12"))}
                    {objs.tables.length === 0 && (
                      <div className="pl-12 pr-3 py-1 text-fg/25 text-xs">{isContainerKind(c.kind) ? t("（空）") : t("無表")}</div>
                    )}
                  </>
                )}
              </div>
            );
          })}
      </div>
    );
  };

  return (
    // 外殼只負責排版（column flex）與裁切，捲動交給下方那層獨立的視窗 div。
    // 兩者曾經是同一個元素（既是 column flex 容器又是捲動容器），連線多到滿出頁面時
    // 子項會先被 flex-shrink 壓縮、捲動高度以壓縮後的盒計算 → 最後幾筆永遠滾不到。
    <div style={{ width }} className="shrink min-w-[180px] bg-panel text-sm flex flex-col min-h-0 overflow-hidden">
      {connections.length > 0 && (
        // 搜尋列改成 shrink-0 的固定列（原本靠 sticky 疊在捲動內容上）：對使用者一樣永遠可見，
        // 但不再參與捲動容器的 overflow 計算。
        <div className="shrink-0 bg-panel p-2 border-b border-fg/10">
          <div className="relative">
            <Icon icon={Search} size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg/35" />
            <input
              ref={filterRef}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") { if (filter) setFilter(""); else filterRef.current?.blur(); }
              }}
              placeholder={t("搜尋連線 / 表 / 資料庫…")}
              title={t("搜尋連線、表或資料庫名稱（Ctrl+F 或 /）")}
              className="w-full bg-inset border border-fg/10 rounded pl-7 pr-6 py-1 text-xs outline-none focus:border-accent"
            />
            {filter && (
              <button type="button" onClick={() => setFilter("")} title={t("清除")}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center rounded text-fg/30 hover:text-fg/70 hover:bg-fg/10">
                <Icon icon={X} size={12} />
              </button>
            )}
          </div>
        </div>
      )}
      {/* 捲動視窗：普通 block（非 flex），高度由 flex-1 + min-h-0 給定，
          overscroll-contain 讓滾到底時不把捲動傳給主區；pb-2 讓最後一筆不貼齊邊緣。 */}
      <div data-sidebar-scroll="" className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-2">
      {(() => {
        if (q.length < 2 || !searchTarget) return null;
        // 跨資料庫表名搜尋結果（含尚未展開的庫），依資料庫分組；另外把已載入的資料庫名稱命中列在最上面。
        const dbHits = (databases[searchTarget.id] ?? []).filter((db) => dbNameMatches(searchTarget, db));
        if (!searchBusy && searchHits === null && dbHits.length === 0) return null;
        const hits = searchHits ?? [];
        const groups: [string, SearchHit[]][] = [];
        const idx = new Map<string, SearchHit[]>();
        for (const h of hits) {
          let arr = idx.get(h.database);
          if (!arr) { arr = []; idx.set(h.database, arr); groups.push([h.database, arr]); }
          arr.push(h);
        }
        const capped = hits.length >= 200;
        const total = hits.length + dbHits.length;
        return (
          <div className="border-b border-fg/10 py-1">
            <div className="px-3 py-1 text-[10px] uppercase tracking-wide text-fg/35 flex items-center gap-1">
              <Icon icon={Search} size={11} className="text-sky-300/80" />
              <span>{t("跨庫搜尋")}{total > 0 ? `（${total}${capped ? "+" : ""}）` : ""}</span>
              {searchBusy && <Icon icon={Loader2} size={11} className="animate-spin ml-auto text-fg/40" />}
            </div>
            {!searchBusy && total === 0 && (
              <div className="px-3 py-1 text-[11px] text-fg/30">{t("查無符合的表或資料庫")}</div>
            )}
            {dbHits.length > 0 && (
              <div>
                <div className="px-3 py-0.5 text-[10px] text-fg/40 flex items-center gap-1">
                  <Icon icon={Database} size={10} className="shrink-0" />
                  <span className="truncate flex-1">{t("資料庫")}</span>
                  <span className="text-fg/25 tabular-nums">{dbHits.length}</span>
                </div>
                {dbHits.map((db) => (
                  <div key={`db:${db}`} data-search-db={db}
                    className="flex items-center gap-1.5 pl-6 pr-3 py-1 cursor-pointer hover:bg-fg/5"
                    onClick={() => {
                      setActive(searchTarget.id);
                      selectNode({ type: "database", connId: searchTarget.id, db, kind: searchTarget.kind });
                      void ensureDbExpanded(searchTarget.id, db);
                    }}
                    title={t("資料庫「{name}」（點擊展開並在樹中定位）", { name: dbNodeLabel(searchTarget, db) })}>
                    <Icon icon={Database} size={12} className="shrink-0 text-sky-300/70" />
                    <span className="truncate">{dbNodeLabel(searchTarget, db)}</span>
                  </div>
                ))}
              </div>
            )}
            {groups.map(([db, ghits]) => (
              <div key={db}>
                <div className="px-3 py-0.5 text-[10px] text-fg/40 flex items-center gap-1">
                  <Icon icon={Database} size={10} className="shrink-0" />
                  <span className="truncate flex-1">{db}</span>
                  <span className="text-fg/25 tabular-nums">{ghits.length}</span>
                </div>
                {ghits.map((h) => (
                  <div key={`${db}:${h.object_type}:${h.object_name}`}
                    className="flex items-center gap-1.5 pl-6 pr-3 py-1 cursor-pointer hover:bg-fg/5"
                    onClick={() => {
                      setActive(searchTarget.id);
                      selectNode({ type: "table", connId: searchTarget.id, db, table: h.object_name, kind: searchTarget.kind, objKind: h.object_type });
                      useStore.getState().openTable(searchTarget.id, db, h.object_name, "data", h.object_type as TableInfo["kind"]);
                      void ensureDbExpanded(searchTarget.id, db);
                    }}
                    title={t("{name} · {db} · {object_name}（點擊開啟並在樹中定位）", { name: searchTarget.name, db, object_name: h.object_name })}>
                    <Icon icon={h.object_type === "view" ? Eye : Table2} size={12}
                      className={`shrink-0 ${h.object_type === "view" ? "text-purple-300/80" : "text-sky-300/70"}`} />
                    <span className="truncate">{h.object_name}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        );
      })()}
      {(() => {
        // ★ 常用：釘選的資料表（跨連線）。依搜尋字過濾、只顯示連線仍存在者。
        const visiblePins = pins.filter((p) =>
          connections.some((c) => c.id === p.connId) && (!q || p.table.toLowerCase().includes(q) || p.db.toLowerCase().includes(q)),
        );
        if (visiblePins.length === 0) return null;
        return (
          <div className="border-b border-fg/10 py-1">
            <div className="px-3 py-1 text-[10px] uppercase tracking-wide text-fg/35 flex items-center gap-1">
              <Icon icon={Star} size={11} className="text-amber-300" />{t("常用")}
            </div>
            {visiblePins.map((p) => {
              const cn = connections.find((c) => c.id === p.connId)?.name ?? "";
              return (
                <div key={`${p.connId} ${p.db} ${p.table}`}
                  className="group flex items-center gap-1.5 px-3 py-1 cursor-pointer hover:bg-fg/5"
                  onClick={() => { setActive(p.connId); useStore.getState().openTable(p.connId, p.db, p.table, "data", p.kind); }}
                  title={`${cn} · ${p.db} · ${p.table}`}>
                  <Icon icon={p.kind === "view" ? Eye : Table2} size={12} className="text-fg/30 shrink-0" />
                  <span className="truncate flex-1">{p.table}</span>
                  <span className="text-[10px] text-fg/30 truncate max-w-[90px]">{p.db}</span>
                  <button type="button" onClick={(e) => { e.stopPropagation(); togglePinned(p); }} title={t("取消釘選")} aria-label={t("取消釘選")}
                    className="w-4 h-4 shrink-0 items-center justify-center rounded text-fg/30 hover:text-amber-300 hidden group-hover:flex">
                    <Icon icon={X} size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        );
      })()}
      {connections.length === 0 && (
        <div className="p-4 text-fg/30 text-xs leading-relaxed">
          {t("尚無連線。點上方「連線」新增一個，雙擊以建立連線（右鍵有更多選項）。")}
        </div>
      )}
      {q && visibleConns.length === 0 && !searchBusy && !(searchHits && searchHits.length > 0) && (
        <div className="p-4 text-xs text-fg/40 space-y-2">
          <div>{t("查無符合「{filter}」的連線或表。", { filter })}</div>
          {searchTarget ? (
            <Button variant="secondary" size="sm" icon={Search}
              onClick={() => setSearchObjs({ connId: searchTarget.id, kind: searchTarget.kind })}>
              {t("全資料庫搜尋（含定義 / 註解）…")}
            </Button>
          ) : (
            <div className="text-fg/30">{t("連線後即可搜尋全部資料庫的表名。")}</div>
          )}
        </div>
      )}
      {/* 資料庫連線：依種類各一區（PostgreSQL、MySQL…，沒有連線的種類不顯示），區內是該種類自己的群組。
          分組行為與下面的 SSH 主機 / 遠端桌面共用 GroupedSection；搜尋過濾在各群組內做，命中的連線留在原本的群組底下。 */}
      {connKinds.map((kind) => {
        const conns = connections.filter((c) => c.kind === kind);
        const meta = KIND_META[kind];
        const live = conns.filter((c) => connectedIds.has(c.id));
        return (
          <GroupedSection<ConnectionConfig, ConnGroup>
            key={kind}
            title={meta.label}
            icon={<Icon icon={kindIcon(kind)} size={11} className="shrink-0" style={{ color: meta.color }} />}
            collapseKey={kindSectionKey(kind)}
            groupCollapseKey={COLLAPSED_KEY}
            dataAttrs={{ "data-conn-kind": kind }}
            actions={live.length > 1 && (
              <HeaderButton icon={Unplug} label={t("中斷所有已連線的連線")} title={`${t("中斷所有已連線的連線")} (${live.length})`}
                onClick={() => live.forEach((c) => doDisconnect(c.id))} />
            )}
            newItemLabel={t("新增 {kind} 連線", { kind: meta.label })}
            onNewItem={(gid) => onNewConnection(kind, gid)}
            groups={groupsOfKind(connGroups, kind)}
            items={conns}
            groupOf={(c) => c.group_id}
            visible={connVisible}
            q={q}
            renderItem={renderConn}
            makeGroup={(id, name) => ({ id, name, kind })}
            onLayout={(placements, kindGroups) => applyKindLayout(kind, placements, kindGroups)}
          />
        );
      })}
      {/* 本機連線：自動偵測到的 shell（PowerShell 7+ / Windows PowerShell / Command Prompt / Git Bash…）。
          不依賴任何資料庫或 SSH 設定；單擊即開分頁，直接連到該 shell。
          摺疊 / 展開與區塊標題樣式對齊 SSH 主機（GroupedSection）；位置固定在 SSH 主機上方。 */}
      {localShells && localShells.shells.length > 0 && (() => {
        const lq = q.trim().toLowerCase();
        const allShells = localShells.shells;
        const shells = allShells.filter((s) =>
          !lq || s.label.toLowerCase().includes(lq) || s.id.toLowerCase().includes(lq));
        if (lq && shells.length === 0) return null;
        const showBody = !localShellsCollapsed || !!lq;
        return (
          <div data-local-shells="" className="border-t border-fg/10 py-1">
            <div
              className="group px-2 py-1 text-[10px] uppercase tracking-wide text-fg/35 flex items-center gap-1 cursor-pointer select-none"
              onClick={toggleLocalShellsCollapsed}
              title={localShellsCollapsed ? t("展開") : t("收合")}
            >
              <Icon icon={showBody ? ChevronDown : ChevronRight} size={11} className="text-fg/40 shrink-0" />
              <Icon icon={SquareTerminal} size={11} className="text-sky-300/80 shrink-0" />
              <span className="truncate">{t("本機連線")} ({allShells.length})</span>
            </div>
            {showBody && shells.map((s) => (
              <div
                key={s.id}
                data-local-shell={s.id}
                onClick={(e) => { if (e.detail <= 1) onOpenLocalShell(s); }}
                title={t("開啟 {label} 終端機", { label: s.label })}
                className="flex items-center gap-1.5 pl-3 pr-2 py-1 cursor-pointer select-none hover:bg-fg/5 text-fg/80"
              >
                <Icon icon={SquareTerminal} size={12} className="text-sky-300/70 shrink-0" />
                <span className="truncate flex-1">{s.label}</span>
              </div>
            ))}
          </div>
        );
      })()}
      {/* SSH 主機：獨立於資料庫連線的區塊（不進 DbKind / selectedNode）；雙擊開終端機分頁。 */}
      <SshHostTree
        q={q}
        onOpen={(target, title, sessionId, opts) => {
          useStore.getState().openSshTab({ target, title, sessionId, openSftp: opts?.sftp || undefined, openSftpWin: opts?.sftpWin || undefined, ftp: opts?.ftp });
        }}
        onEdit={onEditSsh}
      />
      {/* 遠端桌面（RDP / VNC / RustDesk）：同 SSH，一台都沒有時不顯示；雙擊開遠端桌面分頁。 */}
      <TenonDirectory q={q} />
      <RdHostTree
        q={q}
        onOpen={(s, opts) => openRdSessionTab(s, opts?.fullscreen)}
        onEdit={onEditRd}
        onImportRdp={onImportRdp}
      />
      </div>

      {/* 以下皆為 fixed 定位的選單 / 對話框：放在捲動視窗之外，不受其 overflow 影響，
          也不會被算進捲動高度。 */}
      {menu && menuConn && (
        <MenuPanel x={menu.x} y={menu.y} minW={150} onClose={() => setMenu(null)}>
          {(
            [
              // 連線 / 中斷連線分成兩條明確路徑（不再是隱式 toggle）：中斷連線是「放掉這條連線」
              // 的唯一入口，把樹收起來請用下面那條（或雙擊 / 箭頭），兩者不互相牽動。
              connectedIds.has(menu.id)
                ? [t("中斷連線"), () => doDisconnect(menu.id), false]
                : [t("連線"), () => doConnect(menu.id), false],
              ...(connectedIds.has(menu.id)
                ? [
                    [
                      collapsedConns.has(menu.id) ? t("展開資料庫清單") : t("收合資料庫清單"),
                      () => toggleConnCollapsed(menu.id),
                      false,
                    ] as [string, () => void, boolean],
                    [t("重新整理資料庫"), () => refreshDbs(menu.id), false] as [string, () => void, boolean],
                  ]
                : []),
              // 新增查詢：所有有查詢編輯器的 kind 都給（原本只列 MySQL 家族 / PG / SQLite，
              // SQL Server / Oracle / gateway / Mongo / Redis / ES 右鍵都看不到這一項）。
              ...(connectedIds.has(menu.id) && supportsQueryEditorKind(menuConn.kind)
                ? [[t("新增查詢"), () => newQueryForDb(menuConn.id, menuConn.database ?? "", menuConn.kind), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "redis"
                ? [
                    [t("伺服器狀態"), () => setStatus({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                    // 主控台預設落在連線設定的 DB 索引（以前寫死 0，設了 database=2 也從 0 開始）。
                    [t("命令列"), () => setConsole({ id: menuConn.id, name: menuConn.name, db: effectiveRedisDb(menuConn.database, databases[menuConn.id] ?? []) }), false] as [string, () => void, boolean],
                    // 連線層沒有「目前 DB」概念，大鍵掃描一律對 DB 0（要看別的 DB 從該 DB 節點右鍵進）。
                    [t("維運面板（慢查詢 / 用戶端 / 大鍵）…"), () => setRedisOps({ id: menuConn.id, name: menuConn.name, db: menuConn.database || "0" }), false] as [string, () => void, boolean],
                    [t("Pub/Sub…"), () => setPubSub({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                  ]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "mongo"
                ? [[t("監控面板"), () => setMongoOps({ id: menuConn.id, name: menuConn.name, db: menuConn.database ?? "" }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "kafka"
                ? [
                    [t("叢集總覽…"), () => setKafkaOverview({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                    [t("監控與告警…"), () => setKafkaMonitor({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                    ...(readonlyConns[menu.id]
                      ? []
                      : [[t("新增主題…"), () => setKafkaCreateTopic({ connId: menuConn.id }), false] as [string, () => void, boolean]]),
                    [t("消費者群組…"), () => setKafkaGroups({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                    ...(menuConn.options?.kafka_sr_url
                      ? [[t("Schema Registry…"), () => setKafkaSchema({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean]]
                      : []),
                    ...(menuConn.options?.kafka_connect_url
                      ? [[t("連接器…"), () => setKafkaConnect({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean]]
                      : []),
                    [t("ACL…"), () => setKafkaAcl({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                  ]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "elastic"
                ? [[t("叢集總覽…"), () => setEsOverview({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "rabbitmq"
                ? [
                    [t("總覽…"), () => setRabbitOverview({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                    ...(readonlyConns[menu.id]
                      ? []
                      : [[t("發布訊息…"), () => setRabbitPublish({ connId: menuConn.id }), false] as [string, () => void, boolean]]),
                  ]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "docker"
                ? [
                    [t("總覽…"), () => setDockerOverview({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean],
                    ...(readonlyConns[menu.id]
                      ? []
                      : [[t("拉取映像…"), () => setDockerPull({ connId: menuConn.id }), false] as [string, () => void, boolean]]),
                  ]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "kubernetes"
                ? [
                    [t("叢集總覽…"), () => useK8sUi.getState().openOverview(menuConn.id), false] as [string, () => void, boolean],
                    [t("瀏覽所有資源…"), () => useStore.getState().openTable(menuConn.id, "(cluster)", "@browse:pods", "data"), false] as [string, () => void, boolean],
                    ...(readonlyConns[menu.id]
                      ? []
                      : [[t("套用 YAML…"), () => useK8sUi.getState().openApply({ connId: menuConn.id, ns: null }), false] as [string, () => void, boolean]]),
                  ]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "registry"
                ? [[t("端點資訊…"), () => setRegistryInfo({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && menuConn.kind === "harbor"
                ? [[t("總覽…"), () => setHarborOverview({ id: menuConn.id, name: menuConn.name }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && !isContainerKind(menuConn.kind)
                ? [["SQL Search…", () => setSearchObjs({ connId: menuConn.id, kind: menuConn.kind }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && !isContainerKind(menuConn.kind)
                ? [[t("進階搜尋…"), () => onAdvSearch(menuConn.id, menuConn.kind), false] as [string, () => void, boolean]]
                : []),
              // 有設 SSH tunnel 的連線：沿用同一組跳板憑證直接開終端機（不論資料庫是否已連線）。
              ...(menuConn.ssh_enabled
                ? [[t("開啟 SSH 終端機"), () => useStore.getState().openSshTab({
                    target: { kind: "connection", id: menuConn.id },
                    title: `${menuConn.ssh_username || "?"}@${menuConn.ssh_host || "?"}`,
                    connId: menuConn.id,
                  }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && (isMysqlFamily(menuConn.kind) || menuConn.kind === "postgres" || menuConn.kind === "mssql" || menuConn.kind === "oracle")
                ? [[t("處理程序…"), () => setProcList({ connId: menuConn.id, kind: menuConn.kind }), false] as [string, () => void, boolean]]
                : []),
              ...(connectedIds.has(menu.id) && (isMysqlFamily(menuConn.kind) || menuConn.kind === "postgres")
                ? [
                    isMysqlFamily(menuConn.kind)
                      ? [t("使用者管理…"), () => setUserMgr({ connId: menuConn.id }), false] as [string, () => void, boolean]
                      : [t("使用者 / 角色…"), () => setServerQuery({
                          connId: menuConn.id,
                          title: t("使用者 / 角色"),
                          sql: "SELECT rolname AS role, rolsuper AS superuser, rolcreatedb AS createdb, rolcanlogin AS login, rolreplication AS replication FROM pg_roles ORDER BY rolname",
                        }), false] as [string, () => void, boolean],
                    [t("伺服器變數…"), () => setServerQuery({
                      connId: menuConn.id,
                      title: t("伺服器變數 / 設定"),
                      sql: menuConn.kind === "postgres"
                        ? "SELECT name, setting, unit, category FROM pg_settings ORDER BY category, name"
                        : "SHOW VARIABLES",
                    }), false] as [string, () => void, boolean],
                  ]
                : []),
              // 唯讀連線可暫時解鎖 1 / 5 分鐘（只在記憶體，時間到自動鎖回；重開 App 也是唯讀）。
              ...(tempUnlocks[menu.id]
                ? [[t("立即恢復唯讀（剩 {left}）", { left: formatRemaining(tempUnlocks[menu.id] - Date.now()) }), () => useStore.getState().relockConn(menu.id), false] as [string, () => void, boolean]]
                : readonlyConns[menu.id]
                  ? [
                      [t("暫時解鎖 1 分鐘"), () => useStore.getState().tempUnlockConn(menu.id, 60_000), false] as [string, () => void, boolean],
                      [t("暫時解鎖 5 分鐘"), () => useStore.getState().tempUnlockConn(menu.id, 300_000), false] as [string, () => void, boolean],
                    ]
                  : []),
              [readonlyConns[menu.id] || tempUnlocks[menu.id] ? t("關閉唯讀模式") : t("設為唯讀模式（擋寫入 / DDL）"),
                () => useStore.getState().setConnReadonly(menu.id, !(readonlyConns[menu.id] || tempUnlocks[menu.id])), false],
              ...(isMcpKind(menuConn.kind)
                ? [[t("接到 AI 工具（MCP）…"), () => useMcpDialog.getState().show(menuConn.id), false] as [string, () => void, boolean]]
                : []),
              [t("測試連線（Ping）"), () => {
                const t0 = performance.now();
                api.testConnection(menuConn)
                  .then(() => toast.success(t("連線成功（{ms} ms）", { ms: Math.round(performance.now() - t0) })))
                  .catch((e: any) => toast.error(e?.message ?? t("連線失敗")));
              }, false],
              [t("屬性…"), () => setConnProps(menuConn), false],
              [t("編輯…"), () => onEdit(menuConn), false],
              [t("複製連線…"), () => onEdit({ ...menuConn, id: crypto.randomUUID(), name: t("{name} 複本", { name: menuConn.name }), password: "" }), false],
              // 移到同種類的其他群組 / 移出群組（同 SSH 主機、遠端桌面的右鍵選單）。
              ...moveTargets(groupsOfKind(connGroups, menuConn.kind), menuConn.group_id, t)
                .map(([label, gid]) => [label, () => moveConnTo(menuConn, gid), false] as [string, () => void, boolean]),
              [t("刪除"), () => deleteConn(menuConn.id, menuConn.name), true],
            ] as [string, () => void, boolean][]
          ).map(([label, fn, danger]) => (
            <button key={label} type="button"
              onClick={() => { setMenu(null); fn(); }}
              className={`block w-full text-left px-3 py-1.5 hover:bg-fg/10 ${danger ? "text-danger" : "text-fg/80"}`}>
              {label}
            </button>
          ))}
          {/* 連線色標：選色即標記（致敬 Navicat connection color），用以區分環境。 */}
          <div className="border-t border-fg/10 mt-1 pt-1.5 px-3 pb-1">
            <div className="text-[11px] text-fg/40 mb-1">{t("顏色標記")}</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {CONN_COLOR_PALETTE.map((p) => {
                const active = (connColors[menu.id] ?? "") === p.value;
                return (
                  <button key={p.name} type="button" title={t(p.name)}
                    onClick={() => { applyConnColor(menu.id, p.value); setMenu(null); }}
                    className={`w-4 h-4 rounded-full border ${active ? "ring-2 ring-accent ring-offset-1 ring-offset-elevated" : "border-fg/20"} ${p.value ? "" : "grid place-items-center"}`}
                    style={p.value ? { background: p.value } : undefined}>
                    {!p.value && <Icon icon={X} size={10} className="text-fg/50" />}
                  </button>
                );
              })}
            </div>
          </div>
        </MenuPanel>
      )}

      {dbMenu && (
        <MenuPanel x={dbMenu.x} y={dbMenu.y} minW={150} onClose={() => setDbMenu(null)}>
          {(() => {
            const dbConn = connections.find((x) => x.id === dbMenu.connId);
            const dbRo = readonlyConns[dbMenu.connId] === true;
            const editConn = () => { if (dbConn) onEdit(dbConn); };
            const items: [string, () => void, boolean][] =
              dbConn?.kind === "redis"
                ? [
                    // 唯讀連線隱藏寫入入口（新增鍵 / FLUSHDB），與資料格 / 鍵樹的唯讀規則一致。
                    ...(readonlyConns[dbMenu.connId]
                      ? []
                      : [[t("新增鍵…"), () => setNewKey({ connId: dbMenu.connId, db: dbMenu.db }), false] as [string, () => void, boolean]]),
                    [t("伺服器狀態"), () => { if (dbConn) setStatus({ id: dbConn.id, name: dbConn.name }); }, false],
                    [t("命令列"), () => { if (dbConn) setConsole({ id: dbConn.id, name: dbConn.name, db: dbMenu.db }); }, false],
                    [t("維運面板（慢查詢 / 用戶端 / 大鍵）…"), () => { if (dbConn) setRedisOps({ id: dbConn.id, name: dbConn.name, db: dbMenu.db }); }, false],
                    [t("Pub/Sub…"), () => { if (dbConn) setPubSub({ id: dbConn.id, name: dbConn.name }); }, false],
                    [t("監視…"), () => { if (dbConn) setRedisMonitor({ id: dbConn.id, name: dbConn.name }); }, false],
                    [t("重新命名資料庫…"), () => renameRedisDb(dbMenu.connId, dbMenu.db), false],
                    [t("編輯屬性…"), editConn, false],
                    ...(readonlyConns[dbMenu.connId]
                      ? []
                      : [[t("清空 DB（FLUSHDB）"), () => flushDb(dbMenu.connId, dbMenu.db), true] as [string, () => void, boolean]]),
                  ]
                : dbConn?.kind === "kafka"
                ? [
                    [t("叢集總覽…"), () => { if (dbConn) setKafkaOverview({ id: dbConn.id, name: dbConn.name }); }, false] as [string, () => void, boolean],
                    [t("監控與告警…"), () => { if (dbConn) setKafkaMonitor({ id: dbConn.id, name: dbConn.name }); }, false] as [string, () => void, boolean],
                    ...(readonlyConns[dbMenu.connId] ? [] : [[t("新增主題…"), () => setKafkaCreateTopic({ connId: dbMenu.connId }), false] as [string, () => void, boolean]]),
                    [t("消費者群組…"), () => { if (dbConn) setKafkaGroups({ id: dbConn.id, name: dbConn.name }); }, false] as [string, () => void, boolean],
                    [t("編輯屬性…"), editConn, false] as [string, () => void, boolean],
                  ]
                : dbConn?.kind === "elastic"
                ? [
                    [t("叢集總覽…"), () => { if (dbConn) setEsOverview({ id: dbConn.id, name: dbConn.name }); }, false] as [string, () => void, boolean],
                    [t("編輯屬性…"), editConn, false] as [string, () => void, boolean],
                  ]
                : dbConn?.kind === "docker"
                ? [
                    [t("重新整理"), () => refreshTables(dbMenu.connId, dbMenu.db), false] as [string, () => void, boolean],
                    [t("總覽…"), () => { if (dbConn) setDockerOverview({ id: dbConn.id, name: dbConn.name }); }, false] as [string, () => void, boolean],
                    ...(readonlyConns[dbMenu.connId] || dbMenu.db !== "images"
                      ? []
                      : [[t("拉取映像…"), () => setDockerPull({ connId: dbMenu.connId }), false] as [string, () => void, boolean]]),
                    [t("編輯屬性…"), editConn, false] as [string, () => void, boolean],
                  ]
                : dbConn?.kind === "kubernetes"
                ? k8sNamespaceMenu({
                    conn: dbConn,
                    db: dbMenu.db,
                    readonly: readonlyConns[dbMenu.connId] === true,
                    refresh: () => refreshTables(dbMenu.connId, dbMenu.db),
                    refreshDbs: () => void refreshDbs(dbMenu.connId),
                    editConn,
                  })
                    .filter((n): n is Extract<K8sMenuNode, { kind: "item" }> => n.kind === "item")
                    .map((n) => [n.label, n.onClick, !!n.danger] as [string, () => void, boolean])
                : dbConn?.kind === "registry"
                ? [
                    [t("重新整理"), () => refreshTables(dbMenu.connId, dbMenu.db), false] as [string, () => void, boolean],
                    [t("複製 repository 名稱"), () => copyToClipboard(dbMenu.db, t("已複製")), false] as [string, () => void, boolean],
                    [t("編輯屬性…"), editConn, false] as [string, () => void, boolean],
                  ]
                : dbConn?.kind === "harbor"
                ? [
                    [t("專案資訊…"), () => setHarborProject({ connId: dbMenu.connId, project: dbMenu.db }), false] as [string, () => void, boolean],
                    [t("重新整理"), () => refreshTables(dbMenu.connId, dbMenu.db), false] as [string, () => void, boolean],
                    [t("編輯屬性…"), editConn, false] as [string, () => void, boolean],
                  ]
                : dbConn?.kind === "rabbitmq"
                ? [
                    [t("總覽…"), () => { if (dbConn) setRabbitOverview({ id: dbConn.id, name: dbConn.name }); }, false] as [string, () => void, boolean],
                    ...(readonlyConns[dbMenu.connId]
                      ? []
                      : [[t("發布訊息…"), () => setRabbitPublish({ connId: dbMenu.connId }), false] as [string, () => void, boolean]]),
                    [t("編輯屬性…"), editConn, false] as [string, () => void, boolean],
                  ]
                : dbConn?.kind === "mongo"
                ? ((): [string, () => void, boolean][] => {
                    const arr: [string, () => void, boolean][] = [
                      ...(dbRo ? [] : [
                        [t("新增集合…"), () => createCollection(dbMenu.connId, dbMenu.db), false],
                        [t("新增資料庫…"), () => { if (dbConn) createDatabase(dbMenu.connId, dbConn.kind); }, false],
                      ] as [string, () => void, boolean][]),
                      [t("監控面板"), () => { if (dbConn) setMongoOps({ id: dbConn.id, name: dbConn.name, db: dbMenu.db }); }, false],
                      [t("編輯屬性…"), editConn, false],
                    ];
                    // 系統庫（admin/config/local）不顯示刪除（後端亦硬擋）。
                    if (!dbRo && !isSystemDatabase("mongo", dbMenu.db))
                      arr.push([t("刪除資料庫…"), () => { if (dbConn) dropDatabase(dbMenu.connId, dbMenu.db, dbConn.kind); }, true]);
                    return arr;
                  })()
                : ((): [string, () => void, boolean][] => {
                    const k = dbConn?.kind;
                    const noun = k === "postgres" ? "Schema" : t("資料庫");
                    const arr: [string, () => void, boolean][] = [
                      [t("新增查詢"), () => { if (dbConn) newQueryForDb(dbMenu.connId, dbMenu.db, dbConn.kind); }, false],
                      ...(dbRo ? [] : [[t("設計表結構…"), () => { if (dbConn) setDesignTable({ connId: dbMenu.connId, db: dbMenu.db, kind: dbConn.kind }); }, false] as [string, () => void, boolean]]),
                    ];
                    // SQLite 為單檔，無多資料庫概念，故不顯示新增 / 刪除資料庫。
                    if (!dbRo && k !== "sqlite") arr.push([t("新增{noun}…", { noun }), () => { if (dbConn) createDatabase(dbMenu.connId, dbConn.kind); }, false]);
                    if (!dbRo) arr.push([t("新增視圖…"), () => { if (dbConn) setCreateView({ connId: dbMenu.connId, db: dbMenu.db, kind: dbConn.kind }); }, false]);
                    if (!dbRo) arr.push([t("預存程序 / 觸發器…"), () => { if (dbConn) setRoutines({ connId: dbMenu.connId, db: dbMenu.db, kind: dbConn.kind }); }, false]);
                    if (!dbRo && SP_TEST_KINDS.has(k ?? "")) arr.push([t("預存程序整合測試…"), () => useStore.getState().openSpTest({ connId: dbMenu.connId, database: dbMenu.db }), false]);
                    arr.push([t("匯出結構 SQL…"), () => dumpSchema(dbMenu.connId, dbMenu.db), false]);
                    if (!dbRo && supportsSchemaCompare(k)) arr.push([t("執行 SQL 檔…"), () => setSqlFile({ connId: dbMenu.connId, db: dbMenu.db }), false]);
                    if (isMysqlFamily(k)) arr.push([t("資料表大小報表…"), () => setServerQuery({
                      connId: dbMenu.connId, title: t("資料表大小：{db}", { db: dbMenu.db }), sql: tableSizesSql(dbMenu.db),
                    }), false]);
                    if (supportsSchemaCompare(k) && dbConn) {
                      arr.push([t("結構比對…"), () => setSchemaCompare({ connId: dbMenu.connId, db: dbMenu.db, kind: dbConn.kind }), false]);
                      arr.push([t("儲存結構快照…"), () => saveSchemaSnapshot(dbMenu.connId, dbMenu.db), false]);
                    }
                    if (!dbRo && (isMysqlFamily(k) || k === "postgres" || k === "sqlite")) arr.push([t("資料傳輸（整庫）…"), () => setDbTransfer({ connId: dbMenu.connId, db: dbMenu.db }), false]);
                    if ((isMysqlFamily(k) || k === "postgres" || k === "sqlite") && dbConn) arr.push([t("資料庫文件…"), () => setDbDict({ connId: dbMenu.connId, db: dbMenu.db, kind: dbConn.kind }), false]);
                    if (isMysqlFamily(k)) arr.push([t("資料庫屬性…"), () => setDbProps({ connId: dbMenu.connId, db: dbMenu.db }), false]);
                    arr.push([t("編輯屬性…"), editConn, false]);
                    // 系統 schema / 庫，以及 MySQL 系使用中的預設庫，不顯示刪除（後端亦硬擋）。
                    const isDefault = isMysqlFamily(k) && dbConn?.database === dbMenu.db;
                    if (!dbRo && k !== "sqlite" && k && !isSystemDatabase(k, dbMenu.db) && !isDefault)
                      arr.push([t("刪除{noun}…", { noun }), () => { if (dbConn) dropDatabase(dbMenu.connId, dbMenu.db, dbConn.kind); }, true]);
                    return arr;
                  })();
            // 重新整理：重載此資料庫節點的表 / 集合 / 鍵清單（適用所有種類）。
            items.unshift([t("重新整理"), () => refreshTables(dbMenu.connId, dbMenu.db), false]);
            return items.map(([label, fn, danger]) => (
              <button key={label} type="button"
                onClick={() => { setDbMenu(null); fn(); }}
                className={`block w-full text-left px-3 py-1.5 hover:bg-fg/10 ${danger ? "text-danger" : "text-fg/80"}`}>
                {label}
              </button>
            ));
          })()}
        </MenuPanel>
      )}

      {folderMenu && (
        <MenuPanel x={folderMenu.x} y={folderMenu.y} onClose={() => setFolderMenu(null)}>
          <MenuItems nodes={folderMenuNodes(folderMenu)} onClose={() => setFolderMenu(null)} />
        </MenuPanel>
      )}

      {tableMenu && (
        <MenuPanel x={tableMenu.x} y={tableMenu.y} onClose={() => setTableMenu(null)}>
          <MenuItems nodes={tableMenuNodes(tableMenu)} onClose={() => setTableMenu(null)} />
        </MenuPanel>
      )}

      {routineMenu && (
        <MenuPanel x={routineMenu.x} y={routineMenu.y} onClose={() => setRoutineMenu(null)}>
          <MenuItems nodes={routineMenuNodes(routineMenu)} onClose={() => setRoutineMenu(null)} />
        </MenuPanel>
      )}

      {status && (
        <RedisStatus connId={status.id} connName={status.name} onClose={() => setStatus(null)} />
      )}

      {kafkaGroups && (
        <KafkaConsumerGroups connId={kafkaGroups.id} connName={kafkaGroups.name} onClose={() => setKafkaGroups(null)} />
      )}

      {kafkaOverview && (
        <KafkaClusterOverview connId={kafkaOverview.id} connName={kafkaOverview.name} onClose={() => setKafkaOverview(null)} />
      )}

      {kafkaMonitor && (
        <KafkaMonitorPanel connId={kafkaMonitor.id} connName={kafkaMonitor.name} onClose={() => setKafkaMonitor(null)} />
      )}

      {kafkaConnect && (
        <KafkaConnectPanel connId={kafkaConnect.id} connName={kafkaConnect.name}
          readonly={readonlyConns[kafkaConnect.id] === true} onClose={() => setKafkaConnect(null)} />
      )}

      {kafkaAcl && (
        <KafkaAclPanel connId={kafkaAcl.id} connName={kafkaAcl.name}
          readonly={readonlyConns[kafkaAcl.id] === true} onClose={() => setKafkaAcl(null)} />
      )}

      {kafkaSchema && (
        <KafkaSchemaViewer connId={kafkaSchema.id} connName={kafkaSchema.name} onClose={() => setKafkaSchema(null)} />
      )}

      {esOverview && (
        <EsClusterOverview connId={esOverview.id} connName={esOverview.name} onClose={() => setEsOverview(null)} />
      )}

      {esMapping && (
        <EsMappingViewer connId={esMapping.connId} index={esMapping.index} onClose={() => setEsMapping(null)} />
      )}

      {rabbitOverview && (
        <RabbitMqOverview connId={rabbitOverview.id} connName={rabbitOverview.name} onClose={() => setRabbitOverview(null)} />
      )}

      <K8sDialogs />

      {dockerOverview && (
        <DockerOverview
          connId={dockerOverview.id}
          connName={dockerOverview.name}
          onClose={() => setDockerOverview(null)}
          onPull={() => setDockerPull({ connId: dockerOverview.id })}
        />
      )}

      {dockerPull && (
        <DockerPullDialog
          connId={dockerPull.connId}
          initialImage={dockerPull.image}
          initialUser={dockerPull.user}
          credConn={dockerPull.credConn}
          targets={dockerPull.targets}
          onClose={() => setDockerPull(null)}
        />
      )}

      {registryInfo && (
        <RegistryInfoPanel connId={registryInfo.id} connName={registryInfo.name} onClose={() => setRegistryInfo(null)} />
      )}
      {harborOverview && (
        <HarborOverviewPanel connId={harborOverview.id} connName={harborOverview.name} onClose={() => setHarborOverview(null)} />
      )}
      {harborProject && (
        <HarborProjectPanel connId={harborProject.connId} project={harborProject.project} onClose={() => setHarborProject(null)} />
      )}

      {rabbitPublish && (
        <RabbitMqPublishDialog
          connId={rabbitPublish.connId}
          initialRoutingKey={rabbitPublish.routingKey}
          onClose={() => setRabbitPublish(null)}
        />
      )}

      {kafkaCreateTopic && (
        <KafkaCreateTopicDialog
          connId={kafkaCreateTopic.connId}
          onClose={() => setKafkaCreateTopic(null)}
          onCreated={() => {
            const c = connections.find((x) => x.id === kafkaCreateTopic.connId);
            if (c) refreshTables(kafkaCreateTopic.connId, "cluster");
          }}
        />
      )}

      {kafkaProduce && (
        <KafkaProduceDialog
          connId={kafkaProduce.connId}
          topic={kafkaProduce.topic}
          allowTopicChange
          onClose={() => setKafkaProduce(null)}
        />
      )}

      {kafkaCsvProduce && (
        <KafkaCsvProduceDialog
          connId={kafkaCsvProduce.connId}
          topic={kafkaCsvProduce.topic}
          onClose={() => setKafkaCsvProduce(null)}
        />
      )}

      {/* 單一 overlay：key 隨連線重掛，避免沿用上一條連線的歷史 / DB 並覆寫它的記錄 */}
      {console_ && (
        <RedisConsole
          key={console_.id}
          connId={console_.id}
          connName={console_.name}
          initialDb={console_.db}
          onClose={() => setConsole(null)}
        />
      )}

      {redisOps && (
        <RedisOpsPanel
          connId={redisOps.id}
          connName={redisOps.name}
          database={redisOps.db}
          onClose={() => setRedisOps(null)}
        />
      )}

      {pubSub && (
        <PubSubPanel connId={pubSub.id} connName={pubSub.name} onClose={() => setPubSub(null)} />
      )}

      {redisMonitor && (
        <RedisMonitorPanel connId={redisMonitor.id} connName={redisMonitor.name} onClose={() => setRedisMonitor(null)} />
      )}

      {mongoOps && (
        <MongoOpsPanel
          connId={mongoOps.id}
          connName={mongoOps.name}
          database={mongoOps.db}
          readonly={readonlyConns[mongoOps.id] === true}
          onClose={() => setMongoOps(null)}
        />
      )}

      {newKey && (
        <NewKeyDialog
          connId={newKey.connId}
          database={newKey.db}
          onClose={() => setNewKey(null)}
          onCreated={() => refreshTables(newKey.connId, newKey.db)}
        />
      )}

      {designTable && (
        <CreateTableDialog
          connId={designTable.connId}
          database={designTable.db}
          kind={designTable.kind}
          onClose={() => setDesignTable(null)}
          onCreated={() => refreshTables(designTable.connId, designTable.db)}
        />
      )}

      {connProps && (
        <ConnectionProperties
          conn={connProps}
          connected={connectedIds.has(connProps.id)}
          onClose={() => setConnProps(null)}
        />
      )}

      {tableProps && (
        <TableProperties
          connId={tableProps.connId}
          db={tableProps.db}
          table={tableProps.table}
          kind={tableProps.kind}
          objKind={tableProps.objKind}
          onClose={() => setTableProps(null)}
        />
      )}

      {routines && (
        <RoutinesDialog
          connId={routines.connId}
          db={routines.db}
          kind={routines.kind}
          initial={routines.initial ?? null}
          initialAction={routines.initialAction}
          newType={routines.newType}
          onClose={() => setRoutines(null)}
        />
      )}

      {createView && (
        <CreateViewDialog
          connId={createView.connId}
          database={createView.db}
          kind={createView.kind}
          onClose={() => setCreateView(null)}
          onCreated={() => refreshTables(createView.connId, createView.db)}
        />
      )}

      {procList && (
        <ProcessListDialog connId={procList.connId} kind={procList.kind} onClose={() => setProcList(null)} />
      )}

      {serverQuery && (
        <ServerQueryDialog connId={serverQuery.connId} title={serverQuery.title} sql={serverQuery.sql}
          onClose={() => setServerQuery(null)} />
      )}

      {userMgr && (
        <UserManager connId={userMgr.connId} onClose={() => setUserMgr(null)} />
      )}

      {dbProps && (
        <DatabaseProperties connId={dbProps.connId} db={dbProps.db} onClose={() => setDbProps(null)} />
      )}

      {schemaCompare && (
        <CompareDialog connId={schemaCompare.connId} kind={schemaCompare.kind} sourceDb={schemaCompare.db} onClose={() => setSchemaCompare(null)}
          onUse={(sql, targetConnId) => { sendQuery(targetConnId, sql); setSchemaCompare(null); }} />
      )}

      {viewDesign && (
        <ViewDesigner connId={viewDesign.connId} db={viewDesign.db} view={viewDesign.view} kind={viewDesign.kind}
          onClose={() => setViewDesign(null)} />
      )}

      {searchObjs && (
        <SearchObjectsDialog connId={searchObjs.connId} kind={searchObjs.kind} onClose={() => setSearchObjs(null)} />
      )}

      {importTbl && (
        <ImportDialog connId={importTbl.connId} database={importTbl.db} table={importTbl.table}
          onDone={() => {
            refreshTables(importTbl.connId, importTbl.db);
            useStore.getState().bumpDataReload(importTbl.connId, importTbl.db, importTbl.table);
          }}
          onClose={() => setImportTbl(null)} />
      )}

      {exportTbl && (
        <ExportDialog connId={exportTbl.connId} database={exportTbl.db} table={exportTbl.table}
          query={{ page: 0, page_size: 1000, filters: [], sorts: [] }}
          onClose={() => setExportTbl(null)} />
      )}

      {transferTbl && (
        <TransferDialog connId={transferTbl.connId} database={transferTbl.db} table={transferTbl.table}
          onClose={() => setTransferTbl(null)} />
      )}

      {schemaReview && (
        <SchemaReviewDialog {...schemaReview} onClose={() => setSchemaReview(null)} />
      )}
      {builderTbl && (
        <QueryBuilder connId={builderTbl.connId} kind={builderTbl.kind} initialDb={builderTbl.db} initialTable={builderTbl.table}
          onClose={() => setBuilderTbl(null)}
          onUse={(sql) => { sendQuery(builderTbl.connId, sql); setBuilderTbl(null); }} />
      )}

      {syncTbl && (
        <TableCompareDialog connId={syncTbl.connId} kind={syncTbl.kind} database={syncTbl.db} table={syncTbl.table}
          onClose={() => setSyncTbl(null)}
          onUse={(sql, targetConnId) => { sendQuery(targetConnId, sql); setSyncTbl(null); }} />
      )}
      {dataCmpTbl && (
        <DataCompareDialog connId={dataCmpTbl.connId} kind={dataCmpTbl.kind} database={dataCmpTbl.db} table={dataCmpTbl.table}
          onClose={() => setDataCmpTbl(null)}
          onUse={(sql, targetConnId) => { sendQuery(targetConnId, sql); setDataCmpTbl(null); }} />
      )}

      {sqlFile && (
        <SqlFileDialog connId={sqlFile.connId} database={sqlFile.db}
          onClose={() => setSqlFile(null)}
          onDone={() => { void refreshTables(sqlFile.connId, sqlFile.db); }} />
      )}
      {dbTransfer && (
        <DbTransferDialog connId={dbTransfer.connId} database={dbTransfer.db} onClose={() => setDbTransfer(null)} />
      )}

      {dbDict && (
        <DbDataDictionary connId={dbDict.connId} db={dbDict.db} onClose={() => setDbDict(null)} />
      )}

      {palette && <CommandPalette items={paletteItems} onClose={() => setPalette(false)} />}

      {dataDict && (
        <DataDictionary connId={dataDict.connId} db={dataDict.db} table={dataDict.table} kind={dataDict.kind}
          onClose={() => setDataDict(null)} />
      )}

      {dataGen && (
        <DataGenerator connId={dataGen.connId} db={dataGen.db} table={dataGen.table} kind={dataGen.kind}
          onGenerate={(sql) => { sendQuery(dataGen.connId, sql); setDataGen(null); }}
          onClose={() => setDataGen(null)} />
      )}

      {erTable && (
        <ErDiagram connId={erTable.connId} initialDb={erTable.db} focusTable={erTable.table}
          onClose={() => setErTable(null)} />
      )}
    </div>
  );
}

// ---- 中央主工作區：分頁式（表分頁 + 查詢） ----
function MainArea({ onNewConnection, onNewSshSession, onNewLocalTerminal }: { onNewConnection: () => void; onNewSshSession: () => void; onNewLocalTerminal: () => void }) {
  const t = useT();
  const { connections, activeId, connectedIds, tabs, activeTabKey, setActiveTab, closeTab, closeAllTabsExcept,
    queryTabs, addQueryTab, closeQueryTab, closeOtherQueryTabs, closeAllQueryTabs,
    localTabs, openLocalTab, closeLocalTab, closeOtherLocalTabs, closeAllLocalTabs, renameLocalTab,
    sshTabs, openSshTab, closeSshTab, closeOtherSshTabs, closeAllSshTabs, renameSshTab,
    rdTabs, openRdTab, closeRdTab, closeOtherRdTabs, closeAllRdTabs, renameRdTab,
    compareTabs, openCompareTab, updateCompareTab, closeCompareTab, closeOtherCompareTabs, closeAllCompareTabs } = useStore();
  const [cmpTabMenu, setCmpTabMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const [tabMenu, setTabMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const [queryTabMenu, setQueryTabMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sshTabMenu, setSshTabMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const [localTabMenu, setLocalTabMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const [rdTabMenu, setRdTabMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  // 遠端桌面分頁的狀態點：同 SSH，只訂閱狀態字串。
  const rdStatusKey = useRdStatus((s) => rdTabs.map((tb) => `${tb.key}=${s.rt[tb.key]?.status ?? ""}`).join("|"));
  const rdStatusOf = useMemo(() => new Map(rdStatusKey.split("|").filter(Boolean).map((p) => { const i = p.lastIndexOf("="); return [p.slice(0, i), p.slice(i + 1)] as [string, string]; })), [rdStatusKey]);
  // 分頁列的「新終端機」浮層（列出已存的 SSH 主機）。
  const [sshPicker, setSshPicker] = useState<{ x: number; y: number } | null>(null);
  // 只訂閱「各分頁的連線狀態」：rt 裡的標題 / cwd 每個提示符都會變，訂閱整包會讓整個主區跟著重繪。
  // 選成字串，zustand 以值比較，狀態沒變就不重繪。
  const sshStatusKey = useSshTerminals((s) => sshTabs.map((tb) => `${tb.key}=${s.rt[tb.key]?.status ?? ""}`).join("|"));
  const sshStatusOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const part of sshStatusKey.split("|")) {
      const i = part.lastIndexOf("=");
      if (i > 0) m.set(part.slice(0, i), part.slice(i + 1));
    }
    return m;
  }, [sshStatusKey]);
  // 「新增 SSH 終端機」只列 SSH 主機（FTP 主機沒有終端機）。
  const allSshSessions = useSshSessions((s) => s.sessions);
  const sshSessions = useMemo(() => allSshSessions.filter((s) => !isFtpHost(s)), [allSshSessions]);
  const activeTabRef = useRef<HTMLDivElement>(null);
  const queryTabRef = useRef<HTMLButtonElement>(null);

  // 關掉的查詢分頁不該留著結果快取（id 會被回收）。涵蓋單關 / 關其他 / 全部關閉三條路徑。
  useEffect(() => { pruneQueryPaneResults(queryTabs); }, [queryTabs]);

  const canUse = activeId && connectedIds.has(activeId);
  const activeTab = tabs.find((tab) => tab.key === activeTabKey) ?? null;
  const activeLocal = localTabs.find((tab) => tab.key === activeTabKey) ?? null;
  const activeSsh: SshTab | null = sshTabs.find((tab) => tab.key === activeTabKey) ?? null;
  const activeRd: RdTab | null = rdTabs.find((tab) => tab.key === activeTabKey) ?? null;
  const activeCmp: CompareTab | null = compareTabs.find((tab) => tab.key === activeTabKey) ?? null;
  // 作用中的查詢分頁 id（非表 / SSH 分頁時）：解析未知 / null → 第一個查詢分頁（home 可被關掉，不能寫死 __query__）。
  // 查詢分頁可全部關光 → undefined，此時主區顯示空狀態（見下方 render）。
  const activeQueryId: string | undefined = activeLocal || activeSsh || activeRd || activeCmp ? undefined : activeTabKey && queryTabs.includes(activeTabKey) ? activeTabKey : queryTabs[0];

  // 分頁鍵盤操作：Ctrl/Cmd+N 開新查詢、Ctrl/Cmd+Shift+N 新增連線、Ctrl/Cmd+W 關閉、
  // Ctrl+Tab / Ctrl+Shift+Tab 循環、Ctrl+1..9 跳轉（9=最後一個，含查詢分頁）。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (document.body.dataset.modalCount) return; // 有對話框開啟時不要在背後切換 / 關閉分頁
      // 焦點在 SSH 終端機裡：Ctrl+W / T / N / 數字都是 readline 鍵，要進 shell；只有 app 保留鍵（Shift 組合、Tab）才處理。
      if (inTerminal(e) && !isAppReserved(e)) return;
      if (e.key === "n" || e.key === "N") {
        // Ctrl+N 開「新查詢分頁」：依目前選取的樹節點帶入範圍（USE + SELECT / USE / 空白）；Ctrl+Shift+N 新增連線。
        // 永遠開新分頁、不覆蓋現有編輯器內容（對標 DataGrip New Query Console）。
        // 焦點在一般輸入框（側欄搜尋 / 對話框欄位 / 下拉）時不攔截，避免誤觸；查詢編輯器仍可用。
        const el = document.activeElement as HTMLElement | null;
        if (el && (el.tagName === "INPUT" || el.tagName === "SELECT")) return;
        e.preventDefault();
        if (e.shiftKey) onNewConnection();
        else openNodeScopedQueryTab();
        return;
      }
      if (e.key === "w" || e.key === "W") {
        // 表分頁 → 關表；查詢分頁 → 關該查詢分頁（含第一個，可一路關到零）；SSH 分頁 → 關終端機。
        // Ctrl+Shift+W 是終端機內也能用的「關閉作用中分頁」（Ctrl+W 在 shell 裡是刪一個字）。
        if (activeTabKey && tabs.some((tab) => tab.key === activeTabKey)) { e.preventDefault(); closeTab(activeTabKey); return; }
        if (activeTabKey && queryTabs.includes(activeTabKey)) { e.preventDefault(); closeQueryTab(activeTabKey); return; }
        if (activeTabKey && localTabs.some((tab) => tab.key === activeTabKey)) { e.preventDefault(); closeLocalTab(activeTabKey); return; }
        if (activeTabKey && sshTabs.some((tab) => tab.key === activeTabKey)) { e.preventDefault(); closeSshTab(activeTabKey); return; }
        if (activeTabKey && rdTabs.some((tab) => tab.key === activeTabKey)) { e.preventDefault(); closeRdTab(activeTabKey); return; }
        if (activeTabKey && compareTabs.some((tab) => tab.key === activeTabKey)) { e.preventDefault(); closeCompareTab(activeTabKey); return; }
        return;
      }
      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        // Ctrl+T 新增查詢分頁；Ctrl+Shift+T 開終端機選單（第一項永遠是本機終端機，不必先有 SSH 主機）。
        if (!e.shiftKey) { addQueryTab(); return; }
        const anchor = sshPickerBtnRef.current?.getBoundingClientRect();
        setSshPicker({ x: anchor?.left ?? 200, y: anchor ? anchor.bottom + 4 : 60 });
        return;
      }
      // 所有表分頁後接所有查詢分頁、再接 SSH 分頁，組成可循環 / 跳轉的鍵序列。
      const keys = tabOrder(tabs, queryTabs, [...localTabs, ...sshTabs, ...rdTabs, ...compareTabs]);
      if (e.key === "Tab") {
        e.preventDefault();
        const cur = keys.indexOf(activeTabKey ?? "");
        const dir = e.shiftKey ? -1 : 1;
        const base = cur < 0 ? 0 : cur;
        setActiveTab(keys[(base + dir + keys.length) % keys.length]);
      } else if (/^[1-9]$/.test(e.key)) {
        const d = Number(e.key);
        const idx = d === 9 ? keys.length - 1 : d - 1;
        if (idx >= 0 && idx < keys.length) {
          e.preventDefault();
          setActiveTab(keys[idx]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tabs, activeTabKey, setActiveTab, closeTab, onNewConnection, queryTabs, addQueryTab, closeQueryTab, localTabs, closeLocalTab, sshTabs, closeSshTab, rdTabs, closeRdTab, compareTabs, closeCompareTab, onNewSshSession]);
  const sshPickerBtnRef = useRef<HTMLButtonElement>(null);

  // 作用中分頁捲入可視範圍（Ctrl+W / Ctrl+Tab 切換後不會被擠到畫面外；含查詢分頁）。
  useEffect(() => {
    const onQuery = activeTabKey == null || queryTabs.includes(activeTabKey);
    const el = onQuery ? queryTabRef.current : activeTabRef.current;
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeTabKey, queryTabs]);

  if (!canUse && tabs.length === 0 && localTabs.length === 0 && sshTabs.length === 0 && rdTabs.length === 0 && compareTabs.length === 0) {
    const noConns = connections.length === 0;
    return (
      <div className="flex-1 flex items-center justify-center min-w-0">
        <EmptyState
          icon={noConns ? Database : MousePointerClick}
          title={noConns ? t("尚未建立任何連線") : t("選擇一個連線開始")}
          hint={
            noConns
              ? t("建立第一個資料庫連線，即可瀏覽資料表、執行查詢與管理結構。")
              : t("雙擊左側的連線以建立連線，再單擊資料表即可在此開啟。")
          }
          action={
            // 比對不需要資料庫連線：沒連線時分頁列不出現，入口放在這裡。
            <div className="flex flex-wrap items-center justify-center gap-2">
              {noConns && (
                <Button variant="primary" size="md" icon={Plus} onClick={onNewConnection}>
                  {t("新增連線")}
                </Button>
              )}
              <Button size="md" icon={GitCompareArrows} data-testid="new-compare-empty"
                onClick={() => openCompareTab({ mode: "text", left: null, right: null, title: t("新比對") })}>
                {t("比對檔案 / 資料夾")}
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  // 主畫面至少留 20rem：視窗窄時讓側欄 / 詳細資料 / AI 助手先讓出寬度（它們是 shrink + 各自的 min-w），
  // 而不是反過來把分頁列與編輯器擠到只剩幾十 px。寬度夠時各面板照使用者拖的寬度，行為不變。
  return (
    <div className="flex-1 flex flex-col min-w-[20rem]">
      {/* 分頁列（中鍵關閉、右鍵選單） */}
      <div data-tab-bar="" className="flex items-stretch bg-panel border-b border-fg/10 overflow-x-auto">
        {tabs.map((tab) => (
          <div
            key={tab.key}
            ref={tab.key === activeTabKey ? activeTabRef : undefined}
            onClick={() => setActiveTab(tab.key)}
            onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeTab(tab.key); } }}
            onContextMenu={(e) => {
              e.preventDefault();
              setActiveTab(tab.key);
              setTabMenu({ key: tab.key, x: e.clientX, y: e.clientY });
            }}
            title={t("{database} · {table}（中鍵關閉）", { database: tab.database, table: tab.table })}
            className={`flex items-center gap-2 pl-3 pr-2 py-1.5 text-xs border-r border-fg/10 cursor-pointer whitespace-nowrap ${
              tab.key === activeTabKey ? "bg-app text-fg shadow-[inset_0_-2px_0_rgb(var(--c-accent))]" : "text-fg/50 hover:bg-fg/5"
            }`}
          >
            <Icon
              icon={tab.objKind === "view" ? Eye : tab.objKind === "data_view" ? Layers : Table2}
              size={13}
              className={`shrink-0 ${
                tab.objKind === "view" ? "text-purple-300/70" : tab.objKind === "data_view" ? "text-teal-300/70" : "text-sky-300/70"
              }`}
            />
            <span className="mono">{tab.table}</span>
            <button
              type="button"
              aria-label={t("關閉分頁 {table}", { table: tab.table })}
              title={t("關閉分頁")}
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.key);
              }}
              className="w-5 h-5 flex items-center justify-center rounded hover:bg-fg/15 text-fg/40 hover:text-fg/80"
            >
              <Icon icon={X} size={12} />
            </button>
          </div>
        ))}
        {queryTabs.map((qid, i) => {
          const isActive = !activeTab && activeQueryId === qid;
          return (
            <QueryTabButton
              key={qid}
              label={i === 0 ? t("查詢") : t("查詢 {n}", { n: i + 1 })}
              active={isActive}
              closable
              btnRef={isActive ? queryTabRef : undefined}
              onActivate={() => setActiveTab(qid)}
              onClose={() => closeQueryTab(qid)}
              onContextMenu={(e) => {
                e.preventDefault(); // 攔掉 WebView 預設右鍵選單
                setActiveTab(qid);
                setQueryTabMenu({ id: qid, x: e.clientX, y: e.clientY });
              }}
            />
          );
        })}
        {localTabs.map((tab) => {
          const isActive = tab.key === activeTabKey;
          return (
            <div
              key={tab.key}
              data-local-tab={tab.key}
              onClick={() => setActiveTab(tab.key)}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeLocalTab(tab.key); } }}
              onContextMenu={(e) => { e.preventDefault(); setActiveTab(tab.key); setLocalTabMenu({ key: tab.key, x: e.clientX, y: e.clientY }); }}
              title={t("{title}（本機終端機，中鍵關閉）", { title: tab.title })}
              className={`flex items-center gap-2 pl-3 pr-2 py-1.5 text-xs border-r border-fg/10 cursor-pointer whitespace-nowrap ${
                isActive ? "bg-app text-fg shadow-[inset_0_-2px_0_rgb(var(--c-accent))]" : "text-fg/50 hover:bg-fg/5"
              }`}
            >
              <Icon icon={SquareTerminal} size={13} className="shrink-0 text-sky-300/80" />
              <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-success" aria-hidden />
              <span className="mono">{tab.title}</span>
              <button
                type="button"
                aria-label={t("關閉分頁 {table}", { table: tab.title })}
                title={t("關閉分頁")}
                onClick={(e) => { e.stopPropagation(); closeLocalTab(tab.key); }}
                className="w-5 h-5 flex items-center justify-center rounded hover:bg-fg/15 text-fg/40 hover:text-fg/80"
              >
                <Icon icon={X} size={12} />
              </button>
            </div>
          );
        })}
        {sshTabs.map((tab) => {
          const st = sshStatusOf.get(tab.key);
          const dot = st === "connected" ? "bg-success" : st === "connecting" ? "bg-warning animate-pulse" : "bg-danger";
          const isActive = tab.key === activeTabKey;
          return (
            <div
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeSshTab(tab.key); } }}
              onContextMenu={(e) => { e.preventDefault(); setActiveTab(tab.key); setSshTabMenu({ key: tab.key, x: e.clientX, y: e.clientY }); }}
              title={tab.ftp ? t("{title}（{protocol}，中鍵關閉）", { title: tab.title, protocol: tab.ftp.label }) : t("{title}（SSH 終端機，中鍵關閉）", { title: tab.title })}
              className={`flex items-center gap-2 pl-3 pr-2 py-1.5 text-xs border-r border-fg/10 cursor-pointer whitespace-nowrap ${
                isActive ? "bg-app text-fg shadow-[inset_0_-2px_0_rgb(var(--c-accent))]" : "text-fg/50 hover:bg-fg/5"
              }`}
            >
              <Icon icon={tab.ftp ? FolderOpen : SquareTerminal} size={13} className="shrink-0 text-emerald-300/80" />
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} aria-hidden />
              <span className="mono">{tab.title}</span>
              <button
                type="button"
                aria-label={t("關閉分頁 {table}", { table: tab.title })}
                title={t("關閉分頁")}
                onClick={(e) => { e.stopPropagation(); closeSshTab(tab.key); }}
                className="w-5 h-5 flex items-center justify-center rounded hover:bg-fg/15 text-fg/40 hover:text-fg/80"
              >
                <Icon icon={X} size={12} />
              </button>
            </div>
          );
        })}
        {rdTabs.map((tab) => {
          const st = rdStatusOf.get(tab.key);
          const dot = st === "connected" ? "bg-success" : st === "connecting" ? "bg-warning animate-pulse" : "bg-danger";
          const isActive = tab.key === activeTabKey;
          const meta = RD_META[tab.protocol];
          return (
            <div
              key={tab.key}
              data-rd-tab={tab.key}
              onClick={() => setActiveTab(tab.key)}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeRdTab(tab.key); } }}
              onContextMenu={(e) => { e.preventDefault(); setActiveTab(tab.key); setRdTabMenu({ key: tab.key, x: e.clientX, y: e.clientY }); }}
              title={t("{title}（遠端桌面，中鍵關閉）", { title: tab.title })}
              className={`flex items-center gap-2 pl-3 pr-2 py-1.5 text-xs border-r border-fg/10 cursor-pointer whitespace-nowrap ${
                isActive ? "bg-app text-fg shadow-[inset_0_-2px_0_rgb(var(--c-accent))]" : "text-fg/50 hover:bg-fg/5"
              }`}
            >
              <Icon icon={meta.icon} size={13} className="shrink-0" style={{ color: meta.color }} />
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} aria-hidden />
              <span>{tab.title}</span>
              <button
                type="button"
                aria-label={t("關閉分頁 {table}", { table: tab.title })}
                title={t("關閉分頁")}
                onClick={(e) => { e.stopPropagation(); closeRdTab(tab.key); }}
                className="w-5 h-5 flex items-center justify-center rounded hover:bg-fg/15 text-fg/40 hover:text-fg/80"
              >
                <Icon icon={X} size={12} />
              </button>
            </div>
          );
        })}
        {compareTabs.map((tab) => {
          const isActive = tab.key === activeTabKey;
          return (
            <div
              key={tab.key}
              data-cmp-tab={tab.key}
              onClick={() => setActiveTab(tab.key)}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); closeCompareTab(tab.key); } }}
              onContextMenu={(e) => { e.preventDefault(); setActiveTab(tab.key); setCmpTabMenu({ key: tab.key, x: e.clientX, y: e.clientY }); }}
              title={t("{title}（比對，中鍵關閉）", { title: tab.title })}
              className={`flex items-center gap-2 pl-3 pr-2 py-1.5 text-xs border-r border-fg/10 cursor-pointer whitespace-nowrap ${
                isActive ? "bg-app text-fg shadow-[inset_0_-2px_0_rgb(var(--c-accent))]" : "text-fg/50 hover:bg-fg/5"
              }`}
            >
              <Icon icon={CMP_TAB_ICON[tab.mode]} size={13} className="shrink-0 text-orange-300/80" />
              <span className="mono max-w-[16rem] truncate">{tab.title}</span>
              <button
                type="button"
                aria-label={t("關閉分頁 {table}", { table: tab.title })}
                title={t("關閉分頁")}
                onClick={(e) => { e.stopPropagation(); closeCompareTab(tab.key); }}
                className="w-5 h-5 flex items-center justify-center rounded hover:bg-fg/15 text-fg/40 hover:text-fg/80"
              >
                <Icon icon={X} size={12} />
              </button>
            </div>
          );
        })}
        <button type="button" onClick={addQueryTab} title={t("新增查詢分頁（Ctrl+T）")}
          aria-label={t("新增查詢分頁")}
          className="px-2 py-1.5 text-fg/40 hover:text-fg/80 hover:bg-fg/5 border-r border-fg/10 shrink-0">
          <Icon icon={Plus} size={14} />
        </button>
        {/* 本機終端機不需要任何連線，永遠可開。 */}
        <button type="button" data-testid="new-local-tab"
          onClick={onNewLocalTerminal}
          title={t("新增本機終端機")}
          aria-label={t("新增本機終端機")}
          className="px-2 py-1.5 text-fg/40 hover:text-fg/80 hover:bg-fg/5 border-r border-fg/10 shrink-0">
          <Icon icon={SquareTerminal} size={14} />
        </button>
        {/* 沒有 SSH 主機就不顯示：不是每個人都用 SSH（新增走「新增連線 → SSH / SFTP」，Ctrl+Shift+T 仍可用）。 */}
        {sshSessions.length > 0 && (
          <button type="button" ref={sshPickerBtnRef}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setSshPicker({ x: r.left, y: r.bottom + 4 });
            }}
            title={t("新增 SSH 終端機（Ctrl+Shift+T）")}
            aria-label={t("新增 SSH 終端機")}
            className="px-2 py-1.5 text-fg/40 hover:text-fg/80 hover:bg-fg/5 border-r border-fg/10 shrink-0">
            <Icon icon={SquareTerminal} size={14} />
          </button>
        )}
        <button type="button" data-testid="new-compare-tab"
          onClick={() => openCompareTab({ mode: "text", left: null, right: null, title: t("新比對") })}
          title={t("新比對：文字、資料夾或二進位檔")}
          aria-label={t("新比對")}
          className="px-2 py-1.5 text-fg/40 hover:text-fg/80 hover:bg-fg/5 border-r border-fg/10 shrink-0">
          <Icon icon={GitCompareArrows} size={14} />
        </button>
      </div>

      {/* 內容：表分頁 → 資料格；否則 → 對應查詢分頁的編輯器（key 隨分頁 → 各自獨立狀態與草稿）。
          查詢分頁全部關光且無表分頁在前景 → 空狀態（分頁列的「+」仍可開新查詢）。
          資料格 key 隨分頁：page/sorts/filters/edits 是本地 state，不重掛會沿用上一張表的狀態。 */}
      {activeTab ? (
        <TableView key={activeTab.key} tab={activeTab} />
      ) : activeLocal || activeSsh || activeRd || activeCmp ? null : activeQueryId ? (
        <QueryPane key={activeQueryId} tabId={activeQueryId} />
      ) : (
        <div className="flex-1 flex items-center justify-center min-w-0">
          <EmptyState
            icon={FileCode2}
            title={t("已關閉所有查詢分頁")}
            hint={t("點分頁列的「+」或按 Ctrl+T 開新查詢；點左側資料表也可開啟資料分頁。")}
            action={
              <Button variant="primary" size="md" icon={Plus} onClick={addQueryTab}>
                {t("新增查詢分頁")}
              </Button>
            }
          />
        </div>
      )}
      {/* SSH 終端機：全部常駐掛載、只有作用中的那個顯示 —— xterm buffer 與 shell 不因切分頁消失。 */}
      <Suspense fallback={null}>
        {/* 本機終端機：與 SSH 一樣常駐掛載，切分頁只切 display，shell / buffer 不中斷。 */}
        {localTabs.map((tab) => (
          <LocalTerminalPane key={tab.key} tab={tab} active={tab.key === activeTabKey} />
        ))}
        {sshTabs.map((tab) => (
          tab.ftp
            ? <FtpPane key={tab.key} tab={tab} active={tab.key === activeTabKey} />
            : <SshTerminalPane key={tab.key} tab={tab} active={tab.key === activeTabKey} />
        ))}
        {/* 遠端桌面同理：常駐掛載，切分頁不斷線。 */}
        {rdTabs.map((tab) => (
          <RdPane key={tab.key} tab={tab} active={tab.key === activeTabKey} />
        ))}
        {/* 比對分頁同理：常駐掛載，切分頁不丟比對結果與未存的編輯。 */}
        {compareTabs.map((tab) => (
          <ComparePane key={tab.key} tab={tab} active={tab.key === activeTabKey} />
        ))}
      </Suspense>

      {cmpTabMenu && (
        <MenuPanel x={cmpTabMenu.x} y={cmpTabMenu.y} minW={160} onClose={() => setCmpTabMenu(null)}>
          {(() => {
            const key = cmpTabMenu.key;
            const tab = compareTabs.find((x) => x.key === key);
            const items: [string, () => void][] = [];
            if (tab) items.push([t("複製分頁"), () => openCompareTab({ mode: tab.mode, left: tab.left, right: tab.right, title: tab.title, folder: tab.folder, savedId: tab.savedId })]);
            items.push([t("重新命名…"), () => {
              void uiPrompt(t("分頁名稱"), { title: t("重新命名分頁"), defaultValue: tab?.title ?? "" }).then((v) => { if (v?.trim()) updateCompareTab(key, { title: v.trim() }); });
            }]);
            items.push([t("關閉"), () => closeCompareTab(key)]);
            if (compareTabs.length > 1) {
              items.push([t("關閉其他比對"), () => closeOtherCompareTabs(key)]);
              items.push([t("全部關閉比對"), () => closeAllCompareTabs()]);
            }
            if (tabs.length + queryTabs.length + sshTabs.length + rdTabs.length > 0) {
              items.push([t("關閉其他分頁"), () => closeAllTabsExcept(key)]);
              items.push([t("全部關閉"), () => closeAllTabsExcept(null)]);
            }
            return items.map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setCmpTabMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ));
          })()}
        </MenuPanel>
      )}

      {rdTabMenu && (
        <MenuPanel x={rdTabMenu.x} y={rdTabMenu.y} minW={160} onClose={() => setRdTabMenu(null)}>
          {(() => {
            const key = rdTabMenu.key;
            const tab = rdTabs.find((x) => x.key === key);
            const items: [string, () => void][] = [];
            if (rdIsLive(useRdStatus.getState().rt[key])) items.push([t("中斷連線"), () => sendRdCommand(key, "disconnect")]);
            else items.push([t("重新連線"), () => sendRdCommand(key, "reconnect")]);
            if (tab) items.push([t("複製分頁"), () => openRdTab({ target: tab.target, protocol: tab.protocol, title: tab.title, sessionId: tab.sessionId })]);
            items.push([t("重新命名…"), () => {
              void uiPrompt(t("分頁名稱"), { title: t("重新命名分頁"), defaultValue: tab?.title ?? "" }).then((v) => { if (v?.trim()) renameRdTab(key, v.trim()); });
            }]);
            items.push([t("關閉"), () => closeRdTab(key)]);
            if (rdTabs.length > 1) {
              items.push([t("關閉其他遠端桌面"), () => closeOtherRdTabs(key)]);
              items.push([t("全部關閉遠端桌面"), () => closeAllRdTabs()]);
            }
            if (tabs.length + queryTabs.length + sshTabs.length + compareTabs.length > 0) {
              items.push([t("關閉其他分頁"), () => closeAllTabsExcept(key)]);
              items.push([t("全部關閉"), () => closeAllTabsExcept(null)]);
            }
            return items.map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setRdTabMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ));
          })()}
        </MenuPanel>
      )}

      {tabMenu && (
        <MenuPanel x={tabMenu.x} y={tabMenu.y} minW={140} onClose={() => setTabMenu(null)}>
          {(
            [
              [t("關閉"), () => closeTab(tabMenu.key)],
              // 「其他 / 全部」= 表、查詢、終端機三種分頁一起算（以前只關表分頁，看起來像按了沒反應）。
              [t("關閉其他"), () => closeAllTabsExcept(tabMenu.key)],
              [t("全部關閉"), () => closeAllTabsExcept(null)],
            ] as [string, () => void][]
          ).map(([label, fn]) => (
            <button key={label} type="button"
              onClick={() => { setTabMenu(null); fn(); }}
              className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
              {label}
            </button>
          ))}
        </MenuPanel>
      )}

      {queryTabMenu && (
        <MenuPanel x={queryTabMenu.x} y={queryTabMenu.y} minW={140} onClose={() => setQueryTabMenu(null)}>
          {(() => {
            const qid = queryTabMenu.id;
            // 任一查詢分頁（含第一個「查詢」）皆可關，可一路關到零。
            // 只剩一個時「關閉其他 / 全部關閉」無意義，僅留「關閉查詢」。
            const items: [string, () => void][] = [[t("關閉查詢"), () => closeQueryTab(qid)]];
            if (queryTabs.length > 1) {
              items.push([t("關閉其他查詢"), () => closeOtherQueryTabs(qid)]);
              items.push([t("全部關閉查詢"), () => closeAllQueryTabs()]);
            }
            // 還開著表分頁或終端機：另給一組三種分頁一起算的（上面兩項只動查詢分頁）。
            if (tabs.length + sshTabs.length > 0) {
              items.push([t("關閉其他分頁"), () => closeAllTabsExcept(qid)]);
              items.push([t("全部關閉"), () => closeAllTabsExcept(null)]);
            }
            return items.map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setQueryTabMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ));
          })()}
        </MenuPanel>
      )}

      {sshTabMenu && (
        <MenuPanel x={sshTabMenu.x} y={sshTabMenu.y} minW={160} onClose={() => setSshTabMenu(null)}>
          {(() => {
            const key = sshTabMenu.key;
            const tab = sshTabs.find((x) => x.key === key);
            const st = sshStatusOf.get(key);
            const items: [string, () => void][] = [];
            if (!tab?.ftp && (st === "disconnected" || st === "error")) items.push([t("重新連線"), () => useSshTerminals.getState().rt[key] && termReconnect(key)]);
            if (tab) items.push([t("複製分頁"), () => openSshTab({ target: tab.target, title: tab.title, connId: tab.connId, sessionId: tab.sessionId, ftp: tab.ftp })]);
            items.push([t("重新命名…"), () => {
              void uiPrompt(t("分頁名稱"), { title: t("重新命名分頁"), defaultValue: tab?.title ?? "" }).then((v) => { if (v?.trim()) renameSshTab(key, v.trim()); });
            }]);
            if (!tab?.ftp) items.push([t("開啟 SFTP"), () => useSshTerminals.getState().patch(key, { sftpOpen: true })]);
            items.push([t("關閉"), () => closeSshTab(key)]);
            if (sshTabs.length > 1) {
              items.push([t("關閉其他終端機"), () => closeOtherSshTabs(key)]);
              items.push([t("全部關閉終端機"), () => closeAllSshTabs()]);
            }
            if (tabs.length + queryTabs.length + localTabs.length + rdTabs.length + compareTabs.length > 0) {
              items.push([t("關閉其他分頁"), () => closeAllTabsExcept(key)]);
              items.push([t("全部關閉"), () => closeAllTabsExcept(null)]);
            }
            return items.map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setSshTabMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ));
          })()}
        </MenuPanel>
      )}

      {localTabMenu && (
        <MenuPanel x={localTabMenu.x} y={localTabMenu.y} minW={160} onClose={() => setLocalTabMenu(null)}>
          {(() => {
            const key = localTabMenu.key;
            const tab = localTabs.find((x) => x.key === key);
            const items: [string, () => void][] = [];
            items.push([t("複製分頁"), () => openLocalTab({ title: tab?.title ?? t("本機終端機"), shell: tab?.shell })]);
            items.push([t("重新命名…"), () => {
              void uiPrompt(t("分頁名稱"), { title: t("重新命名分頁"), defaultValue: tab?.title ?? "" }).then((v) => { if (v?.trim()) renameLocalTab(key, v.trim()); });
            }]);
            items.push([t("關閉"), () => closeLocalTab(key)]);
            if (localTabs.length > 1) {
              items.push([t("關閉其他終端機"), () => closeOtherLocalTabs(key)]);
              items.push([t("全部關閉終端機"), () => closeAllLocalTabs()]);
            }
            if (tabs.length + queryTabs.length + sshTabs.length + rdTabs.length + compareTabs.length > 0) {
              items.push([t("關閉其他分頁"), () => closeAllTabsExcept(key)]);
              items.push([t("全部關閉"), () => closeAllTabsExcept(null)]);
            }
            return items.map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setLocalTabMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ));
          })()}
        </MenuPanel>
      )}

      {sshPicker && (
        <MenuPanel x={sshPicker.x} y={sshPicker.y} minW={200} onClose={() => setSshPicker(null)}>
          <button type="button"
            onClick={() => { setSshPicker(null); onNewLocalTerminal(); }}
            className="flex items-center gap-2 w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
            <Icon icon={SquareTerminal} size={12} className="text-sky-300/80 shrink-0" />
            <span className="truncate">{t("本機終端機")}</span>
          </button>
          {sshSessions.length > 0 && <div className="border-t border-fg/10 my-1" />}
          {sshSessions.map((s) => (
            <button key={s.id} type="button"
              onClick={() => {
                setSshPicker(null);
                openSshTab({ target: { kind: "session", id: s.id }, title: sessionLabel(s), sessionId: s.id, openSftp: s.options.ui?.open_sftp === "1" || undefined });
              }}
              className="flex items-center gap-2 w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
              <Icon icon={SquareTerminal} size={12} className="text-emerald-300/80 shrink-0" />
              <span className="truncate">{sessionLabel(s)}</span>
              <span className="ml-auto text-[10px] text-fg/35 mono truncate max-w-[120px]">{s.username}@{s.host}</span>
            </button>
          ))}
          <div className="border-t border-fg/10 my-1" />
          <button type="button" onClick={() => { setSshPicker(null); onNewSshSession(); }}
            className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/60">
            {t("新增 SSH 主機…")}
          </button>
        </MenuPanel>
      )}
    </div>
  );
}

/** 開一個已存遠端桌面主機的分頁（側欄雙擊、對話框「儲存並連線」、分頁列選單）。 */
function openRdSessionTab(s: RdSession, fullscreen?: boolean) {
  useStore.getState().openRdTab({
    target: { kind: "session", id: s.id },
    protocol: s.protocol,
    title: rdSessionLabel(s),
    sessionId: s.id,
    fullscreen: fullscreen || s.options.ui?.fullscreen === "1" || undefined,
  });
}

/** 匯入 .rdp 連線檔：選檔 → 後端讀位元組（mstsc 存成 UTF-16LE）→ 前端解析 → 帶進遠端桌面主機對話框。 */
async function importRdpFile(open: (prefill: ParsedRd) => void) {
  const path = await pickOpenFile([{ name: t("遠端桌面連線檔"), extensions: ["rdp"] }]);
  if (!path) return;
  try {
    const bytes = await api.rdReadRdpFile(path);
    const parsed = parseRdpFile(decodeRdpFileBytes(new Uint8Array(bytes)));
    if (!parsed) {
      toast.error(t("這不是可以匯入的 .rdp 連線檔（找不到 full address）"));
      return;
    }
    open(parsed);
  } catch (e) {
    toast.error((e as Error)?.message ?? String(e));
  }
}

/** 分頁右鍵「重新連線」：透過 termRegistry 叫該分頁的 pane 重連（pane 自己持有 xterm 與連線）。 */
function termReconnect(tabKey: string) {
  termRegistry.get(tabKey)?.reconnect();
}

// 單一查詢分頁鈕（受控）：closable 時顯示關閉鈕，中鍵亦可關。任一分頁（含第一個 home「查詢」）皆可關。
// 右鍵選單由呼叫端提供（onContextMenu 掛在外框，含關閉鈕區域）。
function QueryTabButton({ label, active, closable, onActivate, onClose, onContextMenu, btnRef }: {
  label: string;
  active: boolean;
  closable: boolean;
  onActivate: () => void;
  onClose: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  btnRef?: React.Ref<HTMLButtonElement>;
}) {
  const t = useT();
  return (
    <div
      onContextMenu={onContextMenu}
      className={`group flex items-center border-r border-fg/10 shrink-0 ${
        active ? "bg-app text-fg shadow-[inset_0_-2px_0_rgb(var(--c-accent))]" : "text-fg/50 hover:bg-fg/5"
      }`}
    >
      <button
        ref={btnRef}
        type="button"
        onClick={onActivate}
        onAuxClick={(e) => { if (e.button === 1 && closable) { e.preventDefault(); onClose(); } }}
        title={closable ? t("{label}（中鍵關閉）", { label }) : label}
        className={`flex items-center gap-1.5 ${closable ? "pl-3 pr-1.5" : "px-3"} py-1.5 text-xs`}
      >
        <Icon icon={FileCode2} size={14} className="text-blue-300/80" />{label}
      </button>
      {closable && (
        <button
          type="button"
          aria-label={t("關閉 {label}", { label })}
          title={t("關閉查詢分頁")}
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="mr-1 w-5 h-5 flex items-center justify-center rounded hover:bg-fg/15 text-fg/40 hover:text-fg/80"
        >
          <Icon icon={X} size={12} />
        </button>
      )}
    </div>
  );
}

// 各資料庫的查詢預設值 / 提示語法（SQL 與鍵值/文件型語法不同）。
// 註：對 Redis 而言 "SELECT 1" 是「切換到 DB 1」的真實指令，不可拿來當通用預設。
const QUERY_DEFAULTS: Record<DbKind, string> = {
  mysql: "SELECT 1",
  mariadb: "SELECT 1",
  postgres: "SELECT 1",
  sqlite: "SELECT 1",
  mssql: "SELECT 1",
  oracle: "SELECT 1 FROM DUAL",
  mongo: '{ "db": "", "collection": "", "filter": {} }',
  redis: "PING",
  kafka: "", // Kafka 無查詢編輯器
  elastic: '{ "index": "", "query": { "match_all": {} }, "size": 200 }',
  rabbitmq: "", // RabbitMQ 無查詢編輯器（走專屬佇列瀏覽 / 發布面板）
  docker: "", // 容器類無查詢編輯器（走專屬容器 / 映像面板）
  registry: "",
  harbor: "",
  kubernetes: "",
  external: "SELECT 1",
};
// 僅關聯式資料庫支援 EXPLAIN 查詢計畫分析（MSSQL 回 SHOWPLAN XML，於結果格顯示、不走 JSON 視覺樹）。
// oracle 一併納入：除了 explain 表格（EXPLAIN PLAN + DBMS_XPLAN 文字 grid），也讓 Oracle
// 走 SQL 編輯器與 `;` 多語句切割（Oracle 單次 execute 不接受多語句）。
const EXPLAIN_KINDS: DbKind[] = ["mysql", "mariadb", "postgres", "sqlite", "mssql", "oracle"];

// 支援查詢面板「目前資料庫」選擇器（以 USE / search_path 把查詢限定到所選庫）的連線類型：
// 關聯式多庫（MySQL / PostgreSQL）＋ 外部 gateway（driver 以 strip_leading_use 切站）。
// SQLite 為單檔無多庫；Mongo / Redis 的資料庫切換走各自指令，不在此列。
const DB_SELECT_KINDS: DbKind[] = ["mysql", "mariadb", "postgres", "external", "mssql"];

// 查詢結果可否就地寫回（後端 update_cell 有實作的驅動）。
// external（gateway）列入：驅動端只開放「以主鍵定位的單格更新」，其餘寫入仍拒絕。
// db-kit 本體的 external stub 連線都建不起來，列進來對開源版沒有副作用。
const RESULT_EDIT_KINDS: DbKind[] = ["mysql", "mariadb", "postgres", "sqlite", "mssql", "oracle", "external"];

// 查詢編輯器內容 per-連線 × per-分頁 持久化（重開 / 切換連線後沿用上次的查詢）：鍵見 queryDrafts.ts 的
// sqlStoreKey。分頁關閉時 store 會把該分頁在所有連線下的草稿清掉（見 store.ts），新分頁才不會撿到舊內容。
// 「目前資料庫」選擇 per-連線 持久化（切換連線 / 重開後沿用上次選的庫）。
const queryDbStoreKey = (id: string) => `db-kit:queryDb:${id}`;
// 「跨庫」預載清單 per-連線 持久化：常態跨庫的人一次選好，開檔即有 `other_db.` 的提示。
// 沒選也不影響——打 `other_db.`、或語句裡寫了 `other_db.表` 都會按需載入
// （見 SqlEditor 的 cross.onNeedDatabase）。
const queryExtraDbsStoreKey = (id: string) => `db-kit:queryExtraDbs:${id}`;
// 查詢工具列「左組」（「查詢」/「跨庫」兩個文字標籤）在外層列窄於此寬度時只留圖示與下拉。
// 判準是**外層列寬**而不是 barTier —— 理由見 rowNarrow 的註解（綁 barTier 會炸整個 app）。
const QUERY_ROW_LABEL_MIN_W = 720;
function loadPersistedSql(id: string | null | undefined, kind: DbKind | undefined, tabId = "__query__"): string {
  if (id) {
    try {
      const s = localStorage.getItem(sqlStoreKey(id, tabId));
      if (s != null) return s;
    } catch {
      /* 忽略讀取失敗 */
    }
  }
  return kind ? QUERY_DEFAULTS[kind] : "SELECT 1";
}

// 一次執行的每條語句結果（供「摘要」面板逐條列出，致敬 Navicat 摘要分頁）。
interface StmtRun { sql: string; ok: boolean; message: string; ms: number; }
interface RunSummary { startedAt: number; finishedAt: number; total: number; processed: number; success: number; errors: number; statements: StmtRun[]; }
// 單一結果集（SSMS 風格）：多語句批次中每條有回傳結果集的語句各佔一格；sql=產生它的原語句（不含注入的 USE 前綴）、ms=該語句耗時。
// sent：實際送到後端的語句（含 USE / search_path 前綴），供匯出完整結果時原樣重跑；
// sql 為使用者原語句（顯示 / 摘要用，不含注入前綴）。
// setIdx：本格在該次 run_query_multi 回傳陣列中的索引（含無欄位的 DML 結果）；
// 匯出重跑後取同位結果集。單結果集呼叫恆為 0。
interface ResultSetEntry { res: QueryResult; sql: string; ms: number; sent?: string; setIdx?: number; }

// 查詢分頁的「結果區」記憶（模組層，僅本次執行期間有效）。
// QueryPane 以 key={activeQueryId} 掛載——切走查詢分頁必然整個卸載，結果集只活在元件 state
// 的話回來就只剩空結果區，得重跑一次查詢。編輯器內容早已 per-分頁 持久化（sqlStoreKey），
// 結果卻沒有，兩者對不上。這裡把結果區整組記下來，切回同一分頁時原樣還原。
// 只放記憶體、不進 localStorage：結果集動輒數萬列，且可能含敏感資料。
interface PaneResultState {
  // 產生這批結果的連線。查詢分頁沒有自己的連線（activeId 是全域的），換連線後舊結果就對不上了，
  // 故還原前先比對——不同連線一律不還原，寧可空著也不要拿 A 庫的資料冒充 B 庫。
  connId: string | null;
  resultSets: ResultSetEntry[];
  activeResult: number;
  collapsedSets: Record<number, boolean>;
  err: string | null;
  errSql: string | null;
  errStmt: string | null;
  elapsed: number | null;
  bottomTab: "result" | "summary" | "explain" | "review";
  summary: RunSummary | null;
  plan: PlanNode | null;
  planErr: string | null;
  planRaw: string | null;
  mongoPlan: { model: MongoExplainModel; raw: string } | null;
}
const paneResults = new Map<string, PaneResultState>();
// 分頁關閉後丟掉它的快取：分頁 id 會被回收（全部關光再開又是 __query__），
// 留著會讓新開的分頁一掛上就掛著上一輪的結果。
/** 視覺化解釋要送的語句：SQLite 是 EXPLAIN QUERY PLAN、SQL Server 是原查詢（交給後端 SHOWPLAN_XML），其餘是 JSON 計畫。 */
function visualExplainSql(kind: DbKind, base: string): string | null {
  const bare = base.replace(/;\s*$/, "");
  if (kind === "sqlite") return `EXPLAIN QUERY PLAN ${bare}`;
  if (kind === "mssql") return bare;
  return buildExplainJsonSql(kind, base);
}

/** 依引擎取回並解析執行計畫；res 給「解析失敗時把原始輸出放到結果分頁」用。 */
async function fetchVisualPlan(kind: DbKind, connId: string, explainSql: string, usePrefix: string | null):
  Promise<{ node: PlanNode | null; raw: string | null; res?: QueryResult }> {
  if (kind === "mssql") {
    const xml = await api.mssqlShowplan(connId, explainSql);
    return { node: parseMssqlShowplan(xml), raw: xml };
  }
  const res = await api.runQuery(connId, usePrefix ? `${usePrefix};\n${explainSql}` : explainSql);
  if (kind === "sqlite") return { node: parseSqlitePlan(res.rows ?? []), raw: null, res };
  const cell = res.rows?.[0]?.[0] ?? null;
  return { node: cell ? parseExplainPlan(kind, cell) : null, raw: cell, res };
}

function pruneQueryPaneResults(liveTabIds: string[]) {
  for (const id of [...paneResults.keys()]) if (!liveTabIds.includes(id)) paneResults.delete(id);
}

// 毫秒時間戳 → 本地「YYYY-MM-DD HH:mm:ss」（摘要面板的開始 / 結束時間）。
function fmtClock(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// 「摘要」面板：執行統計（處理數 / 成功 / 錯誤 / 起訖時間 / 總耗時）＋逐條語句結果表。
function RunSummaryView({ summary }: { summary: RunSummary }) {
  const t = useT();
  const total = summary.finishedAt - summary.startedAt;
  return (
    <div className="p-3 text-xs">
      <div className="grid grid-cols-2 gap-x-8 gap-y-1 max-w-2xl mb-3">
        <div className="flex justify-between"><span className="text-fg/50">{t("已處理的查詢")}</span><span className="text-fg/80">{summary.processed < summary.total ? t("{processed} / {total}（其餘已略過）", { processed: summary.processed, total: summary.total }) : summary.processed}</span></div>
        <div className="flex justify-between"><span className="text-fg/50">{t("開始時間")}</span><span className="text-fg/80">{fmtClock(summary.startedAt)}</span></div>
        <div className="flex justify-between"><span className="text-fg/50">{t("成功")}</span><span className="text-emerald-400">{summary.success}</span></div>
        <div className="flex justify-between"><span className="text-fg/50">{t("結束時間")}</span><span className="text-fg/80">{fmtClock(summary.finishedAt)}</span></div>
        <div className="flex justify-between"><span className="text-fg/50">{t("錯誤")}</span><span className={summary.errors ? "text-red-400" : "text-fg/80"}>{summary.errors}</span></div>
        <div className="flex justify-between"><span className="text-fg/50">{t("運行時間")}</span><span className="text-fg/80">{fmtElapsed(total)}</span></div>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-left text-fg/40 border-b border-fg/10">
            <th className="py-1 pr-3 font-medium">{t("查詢")}</th>
            <th className="py-1 pr-3 font-medium">{t("訊息")}</th>
            <th className="py-1 pr-3 font-medium w-24">{t("查詢時間")}</th>
          </tr>
        </thead>
        <tbody>
          {summary.statements.map((s, i) => (
            <tr key={i} className="border-b border-fg/5 align-top">
              <td className="py-1 pr-3 mono text-fg/70 max-w-[40ch] truncate" title={s.sql}>{s.sql}</td>
              <td className={`py-1 pr-3 whitespace-pre-wrap break-words ${s.ok ? "text-emerald-400" : "text-red-400"}`}>{s.message}</td>
              <td className="py-1 pr-3 text-fg/60">{fmtElapsed(s.ms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---- 查詢面板：上 SQL、下結果（F6 執行） ----
function QueryPane({ tabId = "__query__" }: { tabId?: string }) {
  const t = useT();
  const { activeId } = useStore();
  // 目前連線是否唯讀（反應式）：供工具列徽章與寫入提示。
  const activeReadonly = useStore((s) => !!s.activeId && s.readonlyConns[s.activeId] === true);
  const kind = useStore((s) => s.connections.find((c) => c.id === activeId)?.kind);
  // 連線選擇器：列出已連線的連線供查詢面板直接切換目標（致敬 Navicat 連線下拉）。
  const connections = useStore((s) => s.connections);
  const connectedIds = useStore((s) => s.connectedIds);
  const supportsExplain = !!kind && EXPLAIN_KINDS.includes(kind);
  // 編輯器選擇與選取追蹤：SQL-like 連線（含 external gateway，講 MySQL 方言）用 CodeMirror SqlEditor。
  // 與 supportsExplain（EXPLAIN 查詢計畫能力）是兩個關注點——external 走 gateway、
  // 不進 EXPLAIN_KINDS（那會誤開前端多語句切分），視覺化解釋另有 supportsVisualExplain gate。
  const supportsSqlEditor = supportsExplain || kind === "external";
  // Kafka / RabbitMQ 沒有查詢語言（driver 的 query() 一律回 Unsupported）：不給可打字的編輯器與「執行」鈕，
  // 改在編輯器位置放導引卡（開主題 / 佇列瀏覽器、叢集總覽、發布訊息），避免呈現一個按了必錯的輸入框。
  const supportsQueryEditor = supportsQueryEditorKind(kind);
  // 視覺化解釋（解釋分頁）支援的類型：能取得 JSON 執行計畫者（MySQL / PostgreSQL / 外部 gateway；SQLite 無）。
  // SQLite 走 EXPLAIN QUERY PLAN（列 → 樹）；SQL Server 走 SHOWPLAN_XML（後端專屬連線，不執行查詢）。
  const supportsVisualExplain = !!kind && (isMysqlFamily(kind) || kind === "postgres" || kind === "external" || kind === "sqlite" || kind === "mssql");
  // Mongo explain：獨立 gate —— 不可把 mongo 加進 EXPLAIN_KINDS（那同時 gate SQL 切割 / 參數 / 編輯器選擇）。
  const supportsMongoExplain = kind === "mongo";
  // 壓力測試：後端 runner 走 manager.query_capped，只對「SQL 家族」有意義（Mongo 的 DSL 與 Redis 的
  // 指令雖然也能執行，但延遲分佈的解讀方式完全不同，另做才誠實）。與 supportsSqlEditor 同一組 kind。
  const supportsStress = supportsSqlEditor;
  // 「目前資料庫」選擇器：把查詢以 USE / search_path 限定到所選庫（MySQL / PostgreSQL / 外部 gateway）。
  const supportsDbSelect = !!kind && DB_SELECT_KINDS.includes(kind);
  const [dbList, setDbList] = useState<string[]>([]);
  const [queryDb, setQueryDb] = useState<string>("");
  // 自動完成 schema（僅關聯式）；SQL 編輯器目前選取段（供 queryToRun 只跑選取段）。
  // 把工具列選的「目前資料庫」帶進去當 databaseOverride，讓自動完成對準目前選的庫（如 Siebog），
  // 與實際 USE / SET search_path 執行一致；未選（空字串）→ undefined → 由 useSqlSchema 決定退路。
  //
  // 這裡涵蓋**全部** DB_SELECT_KINDS，包含 postgres。先前 postgres 被排除在外，理由寫的是
  // 「queryDb 是 schema 非 DB」——但那正是該傳的東西：PG 的 list_databases / list_tables /
  // schema_columns 三者吃的都是 schema，選擇器的值與它們同一個層級。排除它的結果是選了 schema
  // 補全卻不會跟著換（而且退路還會拿 PG 的資料庫名去查 schema，一張表都補不到）。
  const schemaDb = supportsDbSelect ? (queryDb || undefined) : undefined;
  // 跨庫：使用者明示要預載結構的其他資料庫 / schema（同一連線）。
  const [extraDbs, setExtraDbs] = useState<string[]>([]);
  const [showExtraDbs, setShowExtraDbs] = useState(false);
  const schemaState = useSqlSchemaState(activeId, kind, schemaDb, extraDbs);
  const schema = schemaState.schema;
  // 交給編輯器的跨庫設定：dbList 用來認出 `xxx.` 的 xxx 是不是一個庫，
  // ensureDatabase 則在它還沒載入時當場抓進來（有磁碟快取就是零往返）。
  // JOIN 條件補全用的外鍵：每個連線 + 庫只抓一次（er_model），抓不到就讓補全只靠欄名推測。
  const relCacheRef = useRef(new Map<string, Promise<ErRelation[]>>());
  const loadRelations = useCallback(() => {
    if (!activeId || !kind || !schemaState.database) return Promise.resolve([] as ErRelation[]);
    if (!(isMysqlFamily(kind) || kind === "postgres" || kind === "sqlite" || kind === "mssql" || kind === "oracle")) return Promise.resolve([] as ErRelation[]);
    const key = `${activeId}:${schemaState.database}`;
    let p = relCacheRef.current.get(key);
    if (!p) {
      p = api.erModel(activeId, schemaState.database).then((m) => m.relations).catch(() => [] as ErRelation[]);
      relCacheRef.current.set(key, p);
    }
    return p;
  }, [activeId, kind, schemaState.database]);
  const crossDb = useMemo(
    () => ({
      databases: dbList,
      loaded: schemaState.databases,
      currentDb: schemaState.database,
      onNeedDatabase: schemaState.ensureDatabase,
    }),
    [dbList, schemaState.databases, schemaState.database, schemaState.ensureDatabase],
  );
  // AI 審查 / 調校 / NL→SQL 的目標資料庫。**不能直接用 queryDb**：使用者沒在工具列選庫時
  // 它是空字串，拿去 list_tables 回零張表，於是 AI 完全看不到結構卻不會有任何錯誤訊息。
  // 結構快取已經解析過「實際是哪個庫」（連線預設庫 / 第一個非系統庫），沿用同一個答案。
  const schemaTargetDb = queryDb || schemaState.database || "";
  // 結果集的「可定位目標連線」：單表 SELECT 要對得回原始列，需要連線 + 驅動支援。
  // **不含唯讀判斷**——唯讀連線同樣要能「產生 UPDATE 腳本」（自己不能改才更需要一份 SQL 交出去），
  // 只是不能就地編輯。就地編輯的那道關卡改由 writable 傳下去。
  // 交給 ResultTable 當 effect 相依，故必須 memo。
  const resultConn = useMemo(
    () =>
      activeId && kind && RESULT_EDIT_KINDS.includes(kind)
        ? { connId: activeId, database: schemaTargetDb, kind }
        : null,
    [activeId, kind, schemaTargetDb],
  );
  const [editorSel, setEditorSel] = useState<string | null>(null);
  const [sql, setSql] = useState(() => loadPersistedSql(activeId, kind, tabId));
  // 具名參數數量（記憶化，避免每次 render 重新 tokenize SQL）。
  const paramCount = useMemo(() => (supportsSqlEditor ? extractNamedParams(sql, kind ?? undefined).length : 0), [supportsSqlEditor, sql, kind]);
  // 靜態審查（規則引擎）：純前端、不需執行查詢也不需要 AI，故隨打字即時更新。
  // 超過上限時 lintSql 會回空陣列（避免貼一份巨大腳本讓每次按鍵都卡住），
  // 但「沒問題」與「太長沒審」對使用者是兩件事，所以在這裡分開判並各自顯示。
  const lintSkipped = supportsSqlEditor && sql.length > LINT_MAX_CHARS;
  const findings = useMemo(
    () => (supportsSqlEditor && kind && !lintSkipped ? lintSql(kind, sql) : []),
    [supportsSqlEditor, kind, sql, lintSkipped],
  );
  const findingErrors = findings.filter((f) => f.severity === "error").length;
  // 結果集清單（SSMS 風格）：多語句批次中每條有回傳結果集的語句各佔一格、堆疊「同時」顯示；
  // 單語句 / 純 DML / 分析模式只有一筆。activeResult 標記工具列（複製 / 匯出 / 問 AI）作用的結果集。
  // 切回本分頁時的還原來源（見 paneResults）。只在掛載當下取一次，之後由下方的同步 effect 寫回。
  const [restored] = useState(() => {
    const cached = paneResults.get(tabId);
    return cached && cached.connId === (activeId ?? null) ? cached : undefined;
  });
  const [resultSets, setResultSets] = useState<ResultSetEntry[]>(() => restored?.resultSets ?? []);
  const [activeResult, setActiveResult] = useState(() => restored?.activeResult ?? 0);
  const activeIdx = resultSets.length > 0 ? Math.min(activeResult, resultSets.length - 1) : 0;
  const result = resultSets[activeIdx]?.res ?? null;
  // 以單一結果覆蓋結果區（分析模式 / 視覺化解釋回退 / 清空等單結果路徑）；null = 清空。
  const setResult = useCallback((res: QueryResult | null, sql = "") => {
    setResultSets(res ? [{ res, sql, ms: 0 }] : []);
    setActiveResult(0);
  }, []);
  // 執行序號：每次成功寫入新結果集時遞增。多結果格以「序號-索引」為 key，
  // 重跑同形狀批次時整格重掛（重置各格的捲動位置 / 排序 / 篩選，避免新結果停在舊捲動深處像缺列）。
  const [runSeq, setRunSeq] = useState(0);
  // 各結果格摺疊狀態（多結果集時）：摺疊只藏內容不卸載，保留該格排序 / 篩選；新批次到達時重置。
  const [collapsedSets, setCollapsedSets] = useState<Record<number, boolean>>(() => restored?.collapsedSets ?? {});
  // 寫入一批新結果集（執行成功、或中途失敗但已有部分結果）：作用中重設為第一格、重置摺疊、遞增序號。
  const applyResultSets = useCallback((sets: ResultSetEntry[]) => {
    setResultSets(sets);
    setActiveResult(0);
    setCollapsedSets({});
    setRunSeq((n) => n + 1);
  }, []);
  // 結果表格目前的可視列（排序 + 篩選後）；複製 / 匯出依此而非原始 result，使輸出與所見一致。
  // 多結果集時只綁「作用中」那格的表格回報。
  const [resultView, setResultView] = useState<(string | null)[][] | null>(null);
  const [err, setErr] = useState<string | null>(() => restored?.err ?? null);
  // 發生錯誤時實際送出的語句（供「AI 分析修正」帶進助手；queryToRun() 之後可能因選取改變而不同）。
  const [errSql, setErrSql] = useState<string | null>(() => restored?.errSql ?? null);
  // 多語句批次中實際出錯的那一條（單句時為 null）；供 AI prompt 與「第 N 條」錯誤訊息對位。
  const [errStmt, setErrStmt] = useState<string | null>(() => restored?.errStmt ?? null);
  const [running, setRunning] = useState(false);
  const [nlOpen, setNlOpen] = useState(false);
  const [elapsed, setElapsed] = useState<number | null>(() => restored?.elapsed ?? null);
  // 執行中的即時回饋：經過時間（250ms 更新）與多語句進度「第 N/M 條」。
  const [liveMs, setLiveMs] = useState<number | null>(null);
  const [runProgress, setRunProgress] = useState<{ done: number; total: number } | null>(null);
  // 「停止」旗標：多語句批次據此在語句邊界中止（已完成的結果保留），
  // 且讓取消造成的 DB 錯誤（MySQL 1317 / PG 57014）不被當成查詢失敗顯示成紅色橫幅。
  const cancelRef = useRef(false);
  // 執行序號：每次執行遞增。進行中的那輪把自己的序號記在閉包裡，
  // 每個 await 之後比對——序號已被後續執行蓋掉（stale）就不再寫任何 state，
  // 避免「停止後馬上跑下一條」時舊查詢遲到的結果覆蓋新結果。
  const runSeqRef = useRef(0);
  // 停止：① 請後端做伺服器端真取消（MySQL KILL QUERY / PG pg_cancel_backend / SQL Server KILL /
  //   Oracle OCIBreak / SQLite progress handler 中斷）；
  // ② 不論後端支不支援，都立刻結束本端等待讓 UI 回到閒置。
  // 舊做法只設 cancelRef 旗標，而旗標只在多語句迴圈的語句邊界被檢查 —— 單條長查詢
  //（external gateway 更是不做前端切分、永遠只有一條）按下去完全沒有反應。
  const stopRun = useCallback(() => {
    cancelRef.current = true;
    setRunning(false);
    setRunProgress(null);
    if (!activeId) return;
    api.cancelQuery(activeId)
      .then((n) => {
        if (n > 0) toast.success(t("已送出取消，伺服器端查詢已中止"));
        else toast.info(t("已停止等待（查詢已結束或尚未送達伺服器）"));
      })
      .catch((e: any) => {
        // ERR_UNSUPPORTED＝此驅動沒有旁路取消通道（Redis / MongoDB / 外部 gateway…）。
        // 其他錯誤（如連線池被長查詢佔滿、取不到連線送 KILL）要照實說，別誤報成「不支援」。
        // 兩種情況本端都已停等，但伺服器端可能還在跑 → 導引使用者用行程清單手動終止。
        if (e?.code === "ERR_UNSUPPORTED") toast.info(t("已停止等待；此連線不支援伺服器端取消，查詢可能仍在執行（可用行程清單終止）"));
        else toast.error(t("已停止等待，但送出取消失敗：{msg}；查詢可能仍在執行（可用行程清單終止）", { msg: e?.message ?? String(e) }));
      });
  }, [activeId, t]);
  useEffect(() => {
    if (!running) { setLiveMs(null); return; }
    const t0 = performance.now();
    setLiveMs(0);
    const timer = window.setInterval(() => setLiveMs(performance.now() - t0), 250);
    return () => window.clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (!running) return;
    // 編輯器聚焦時 Esc 也會冒泡到 window：執行中按 Esc = 停止（與紅色停止鈕同一條路徑）。
    const onKey = (e: KeyboardEvent) => {
      // 對話框（Export / Import / 確認框…）打開時 Esc 是關對話框，不該順手取消查詢。
      if (document.body.dataset.modalCount) return;
      if (e.key === "Escape") stopRun();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, stopRun]);
  const [history, setHistory] = useState<QueryHistoryEntry[]>(loadQueryHistory);
  const [showHistory, setShowHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("");
  // 收藏查詢 / SQL 片段：反應式 store slice（側欄、各查詢分頁、匯入後皆即時同步）。
  const saved = useStore((s) => s.savedQueries);
  const [showSaved, setShowSaved] = useState(false);
  const snippets = useStore((s) => s.snippets);
  const [showSnippets, setShowSnippets] = useState(false);
  // 工具列「更多」溢位選單：收納次要動作（開啟 / 另存 / 收藏 / 壓縮 / 大小寫 / 分析 / 視覺化解釋），讓主列不擁擠。
  const [showMore, setShowMore] = useState(false);
  // 壓力測試對話框（對標 SQLQueryStress）：帶目前編輯器內容進去，開窗後與查詢面板互不干擾。
  const [stressOpen, setStressOpen] = useState(false);
  // 影響列預覽（不執行）：記下送出當下的連線 / 庫 / 語句，對話框開著時編輯器再改也不影響。
  const [dmlPreview, setDmlPreview] = useState<{ connId: string; database: string; sql: string } | null>(null);
  // 工具列寬度自適應（三段）：0 圖示+文字 → 1 次要鈕只留圖示 → 2 無下拉的次要鈕整顆折進「更多」。
  //
  // 為何量測而非寫死斷點：標籤寬度取決於語言與連線種類（Kibana / AI 生成 等按鈕按 kind 出現），
  // 固定 px 斷點對哪一組都不會剛好 —— 與標題列 Toolbar 同一個理由、同一套做法。
  //
  // 遲滯：降階後 scrollWidth 會縮小，直接拿它判斷會在臨界點來回震盪。故記住「該階所需的完整寬度」，
  // 只有可用寬度重新超過前一階的需求才升回去。
  const tbRef = useRef<HTMLDivElement>(null);
  const [barTier, setBarTier] = useState(0);
  const tierNeedRef = useRef<[number, number]>([0, 0]);
  // 震盪保險（見下方 measure 的 flipRef 註解）。
  const flipRef = useRef(0);
  // 換語言 / 換連線種類 → 按鈕組成與標籤長度都變了，先前記住的需求寬度失效，重量一次。
  useLayoutEffect(() => { tierNeedRef.current = [0, 0]; setBarTier(0); }, [t, kind]);
  useLayoutEffect(() => {
    const el = tbRef.current;
    if (!el) return;
    const measure = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      if (!kids.length) return;
      // 以「有沒有換行」判斷放不放得下，而不是 scrollWidth > clientWidth：後者要配 nowrap +
      // overflow-hidden，而 justify-end 的溢位是往「左邊」擠 —— 放不下時會把最左邊的
      // 新查詢 / 歷史 / 收藏星星整個裁掉，既看不到也點不到（比換行糟得多）。
      // 保留 flex-wrap，最壞情況只是退回換行。
      // 容差 12px：分隔線有 my-1，offsetTop 天生比按鈕差 4px，真正換行則差一整個列高（≈26px）。
      const tops = kids.map((k) => k.offsetTop);
      const wrapped = Math.max(...tops) - Math.min(...tops) > 12;
      // 震盪保險：連續 8 次量測都在改階就停手。正常情況一次縮放最多跨一兩階，而且中間必然
      // 夾著「這次不用改」的量測（每改一階本效果就重跑一次）→ 計數歸零，這道保險不會誤觸。
      // 唯一會撞上限的情形是「階數反過來影響本組可用寬度」的餵食迴圈（rowNarrow 的註解講的
      // 就是這件事）。那時寧可停在某一階、版面稍微不理想，也不要把 React 撞上 nested update
      // 上限（Minified React error #185）讓整個 app 死在錯誤邊界上。
      const bump = () => (flipRef.current += 1) <= 8;
      if (wrapped && barTier < 2) {
        if (!bump()) return;
        tierNeedRef.current[barTier] = el.clientWidth; // 這個寬度裝不下本階
        setBarTier((n) => Math.min(2, n + 1));
      } else if (!wrapped && barTier > 0) {
        const need = tierNeedRef.current[barTier - 1];
        // 嚴格大於：等於當初裝不下的寬度就升回去會立刻再降，卡在震盪。
        if (need && el.clientWidth > need) {
          if (!bump()) return;
          setBarTier((n) => Math.max(0, n - 1));
        } else {
          flipRef.current = 0;
        }
      } else {
        flipRef.current = 0; // 這次量測不用改階＝版面已穩定
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [barTier, t, kind]);
  // 左組（「查詢」/「跨庫」文字標籤）的收放**不可以**綁 barTier。
  //
  // barTier 是「右組有沒有換行」的量測結果，而左右兩組在同一個 flex 列裡搶同一份寬度：
  // 收掉左組的兩個標籤 → 右組多拿約 66px → 不再換行 → 升回上一階 → 標籤又出現 → 又換行…
  // 兩個 layout effect 互相餵食，同步巢狀更新一路累積到 React 的上限，整頁掛在錯誤邊界上
  // （Minified React error #185：Maximum update depth exceeded）。實測面板寬約 1180px 時
  // 每次選連線都必炸。
  //
  // 改以「外層列的寬度」為判準：它由面板寬度（側欄 / AI 助手 / 視窗）決定，與 barTier 無關，
  // 迴圈從結構上就不存在；而且 setRowNarrow 存的是布林值，值沒變 React 直接 bail out。
  const rowRef = useRef<HTMLDivElement>(null);
  const [rowNarrow, setRowNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const measure = () => setRowNarrow(el.clientWidth < QUERY_ROW_LABEL_MIN_W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // dense：次要按鈕的文字標籤退到 title tooltip；folded：沒有下拉面板的次要按鈕整顆折進「更多」。
  // 擁有下拉面板者（歷史 / 收藏 / 片段）不折 —— 把一整片面板塞進選單項只會更難用。
  const dense = barTier >= 1;
  const folded = barTier >= 2;
  // 結果列的「複製 ▾」「匯出 ▾」溢位選單：四種複製格式 + 全部結果集動作都收進下拉，主列只留三顆。
  const [showCopyMenu, setShowCopyMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const editorRef = useRef<SqlEditorHandle>(null);
  // 下方分頁（致敬 Navicat 結果 / 摘要 / 解釋）：result=結果表格、summary=執行摘要、
  // explain=視覺化執行計畫、review=靜態審查（規則引擎，不需執行也不需 AI）。
  const [bottomTab, setBottomTab] = useState<"result" | "summary" | "explain" | "review">(() => restored?.bottomTab ?? "result");
  const [summary, setSummary] = useState<RunSummary | null>(() => restored?.summary ?? null);
  const [plan, setPlan] = useState<PlanNode | null>(() => restored?.plan ?? null);
  const [planErr, setPlanErr] = useState<string | null>(() => restored?.planErr ?? null);
  // 計畫的原始 JSON：AI 調校要看的是完整計畫（成本 / 列數 / 存取方式），
  // 而 PlanNode 樹是為了畫圖而正規化過的，回頭序列化會丟掉方言特有欄位。
  const [planRaw, setPlanRaw] = useState<string | null>(() => restored?.planRaw ?? null);
  // AI 審查 / 調校進行中（要先打幾支 api 抓結構，不是瞬間完成）。
  const [aiBusy, setAiBusy] = useState(false);
  // ---- 編輯器 AI 動作 ----
  // 右鍵選單座標 / 快選面板 / Ctrl+I 浮動輸入框 / 差異預覽工作階段。
  const [aiMenu, setAiMenu] = useState<{ x: number; y: number } | null>(null);
  const [aiPickOpen, setAiPickOpen] = useState(false);
  const [aiInline, setAiInline] = useState<{ anchor: { left: number; top: number } | null; target: AiTarget } | null>(null);
  const [aiEdit, setAiEdit] = useState<{
    title: string;
    target: AiTarget;
    /** 送出當下的整份文件：接受前用它確認那段文字還在原位（見 AiDiffDialog.isStale）。 */
    baseDoc: string;
    prompt: string;
    /** 已有的改寫（DBA 審查回覆裡的修正 SQL）：直接做差異預覽，不再呼叫模型。 */
    proposal?: string | null;
  } | null>(null);
  // DBA 審查：值一變就讓審查面板送出一次；審查當下的目標範圍留著給「套用修正」用。
  const [dbaKey, setDbaKey] = useState<number | null>(null);
  const dbaTargetRef = useRef<AiTarget | null>(null);
  // Mongo 執行計畫（與 SQL 的 plan 分開：階段指標與成本模型不同，各自渲染器）。
  const [mongoPlan, setMongoPlan] = useState<{ model: MongoExplainModel; raw: string } | null>(() => restored?.mongoPlan ?? null);
  // 結果區狀態同步進快取：切走時 QueryPane 被卸載，來不及在 unmount 時收集，故隨改隨寫。
  useEffect(() => {
    paneResults.set(tabId, {
      connId: activeId ?? null,
      resultSets, activeResult, collapsedSets, err, errSql, errStmt, elapsed,
      bottomTab, summary, plan, planErr, planRaw, mongoPlan,
    });
  }, [tabId, activeId, resultSets, activeResult, collapsedSets, err, errSql, errStmt, elapsed,
      bottomTab, summary, plan, planErr, planRaw, mongoPlan]);
  // 把編輯器現況發佈給 AI 助手，讓對話能用 `@query` / `@result` / `@error` 與 /explain、/fix。
  // 只存參照不複製資料列；過期與否由消費端以 connId 判斷（見 chatTypes.EditorSnapshot）。
  useEffect(() => {
    useAssistant.getState().publishEditor({
      tabId,
      connId: activeId ?? null,
      kind,
      db: schemaTargetDb,
      sql,
      selection: editorSel,
      result,
      resultSql: resultSets[activeIdx]?.sql ?? null,
      error: err ? { message: err, sql: errStmt ?? errSql ?? sql } : null,
      updatedAt: Date.now(),
    });
  }, [tabId, activeId, kind, schemaTargetDb, sql, editorSel, result, resultSets, activeIdx, err, errStmt, errSql]);
  // executionStats 會「實際執行」查詢；queryPlanner 只做計畫（便宜），供昂貴管線選用。
  const [mongoVerbosity, setMongoVerbosity] = useState<"queryPlanner" | "executionStats" | "allPlansExecution">("executionStats");
  const mongoEditorRef = useRef<MongoQueryEditorHandle>(null);
  const elasticEditorRef = useRef<ElasticQueryEditorHandle>(null);
  // 視覺化查詢建構器（致敬 Navicat SQL Builder）：僅關聯式（mysql/postgres/sqlite）。
  const [builderOpen, setBuilderOpen] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  // 編輯器高度：可拖曳分隔線調整（編輯器 ↔ 結果），記憶於 localStorage。
  const editor = useResizable({
    storageKey: "dbkit:editorHeight",
    initial: 176, // 對應原本 h-44
    min: 100,
    max: () => Math.max(160, window.innerHeight * 0.7),
    axis: "y",
  });

  // Esc 關閉歷史 / 收藏 / 更多 / 複製 / 匯出下拉（與選單 / 對話框一致）。
  useEffect(() => {
    if (!showHistory && !showSaved && !showSnippets && !showMore && !showCopyMenu && !showExportMenu) return;
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShowHistory(false); setShowSaved(false); setShowSnippets(false);
      setShowMore(false); setShowCopyMenu(false); setShowExportMenu(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [showHistory, showSaved, showSnippets, showMore, showCopyMenu, showExportMenu]);

  // 更新並持久化目前連線的查詢內容（使用者輸入 / 載入歷史 / Tab 縮排都走這裡）。
  // 空字串改用 removeItem（而非存 ""）：否則 loadPersistedSql 會把 "" 當「上次內容」回傳，
  // 使該連線永遠開成空白（吃不到預設起手式）。
  const persistSql = (v: string) => {
    setSql(v);
    if (activeId) {
      try {
        if (v) localStorage.setItem(sqlStoreKey(activeId, tabId), v);
        else localStorage.removeItem(sqlStoreKey(activeId, tabId));
      } catch { /* 忽略 */ }
    }
  };

  // AI 生成查詢：SQL 編輯器類型與 Elasticsearch 支援；用本機 claude / codex CLI 把自然語言轉成語句。
  const supportsNlQuery = supportsSqlEditor || kind === "elastic";
  const nlLang: "sql" | "json" = kind === "elastic" ? "json" : "sql";

  // ---- Kibana Discover 連結（elastic 且連線設了 es_kibana_url 才出現）----
  const esOpts = useStore((s) => s.connections.find((c) => c.id === activeId)?.options);
  const kibanaUrl = kind === "elastic" ? (esOpts?.es_kibana_url ?? "") : "";
  const [kibanaBusy, setKibanaBusy] = useState(false);

  /**
   * 把編輯器裡的 DSL 轉成 Discover 連結並複製。
   *
   * 走的是編輯器現有內容而非上一次的執行結果：使用者常改完條件想「拿這個去 Kibana 看」，
   * 要求先執行一次才給連結是多餘的。
   */
  const copyKibanaLink = async () => {
    let dsl: Record<string, unknown>;
    try {
      dsl = JSON.parse(sql);
    } catch {
      toast.error(t("查詢不是合法 JSON，無法產生 Kibana 連結。"));
      return;
    }
    const index = typeof dsl.index === "string" ? dsl.index.trim() : "";
    if (!index) {
      toast.error(t("查詢的頂層缺少 \"index\"，無法決定要開哪個 data view。"));
      return;
    }
    setKibanaBusy(true);
    try {
      const dataViewId = await api.esDataViewId(activeId!, index);
      const timeField = esOpts?.es_time_field || undefined;
      const url = buildDiscoverUrl({ kibanaUrl, dataViewId, dsl, timeField });
      await copyToClipboard(url, t("Kibana 連結已複製"));
      // 轉不成原生 filter 的條件會包成 raw DSL filter —— 結果集不變，但 Kibana 上會多一顆
      // 看不懂的 pill，先講清楚比讓使用者自己困惑好。
      const raw = countRawClauses(dsl, timeField ?? "@timestamp");
      if (raw > 0) {
        toast.info(t("有 {n} 個條件無法轉成 Kibana 篩選器，已原樣保留為 raw DSL filter（查詢結果相同）。", { n: raw }));
      }
    } catch (e) {
      toast.error(String(e));
    } finally {
      setKibanaBusy(false);
    }
  };

  // 消費側欄「查詢 log」的一次性自動展開請求（比照下方 pendingSql 消費慣例）。
  // key={activeQueryId} 使 QueryPane 每次切換查詢分頁都是全新掛載，nlOpen 必為初始 false，
  // 故用「掛載時讀一次」而非訂閱式 useStore((s)=>s.pendingNlOpen)，避免其他分頁的旗標誤觸發。
  useEffect(() => {
    if (useStore.getState().pendingNlOpen && supportsNlQuery) {
      useStore.getState().clearPendingNlOpen();
      setNlOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 消費命令面板派來的 AI 動作。與 pendingNlOpen 不同的是它可能在分頁已掛載時才發生
  //（使用者在查詢分頁上按 Ctrl+K），故走訂閱式。
  const pendingAiAction = useStore((s) => s.pendingAiAction);
  useEffect(() => {
    if (!pendingAiAction) return;
    useStore.getState().clearPendingAiAction();
    if (pendingAiAction === "inline") openAiInline();
    else void runAiAction(pendingAiAction as AiActionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAiAction]);
  // 生成用 prompt：注入 schema（SQL）或 mapping（ES）。選中表 / index 取自側欄節點。
  const buildNlPrompt = async (nlText: string): Promise<string> => {
    const uiLang = useLang.getState().lang;
    const node = useStore.getState().selectedNode;
    if (kind === "elastic") {
      const targetIndex = node && node.type === "table" && node.kind === "elastic" ? node.table : null;
      return buildEsNlPrompt({ connId: activeId!, nl: nlText, targetIndex, uiLang });
    }
    const db = schemaTargetDb;
    const selectedTable = node && node.type === "table" ? node.table : null;
    // 跨庫：把使用者已宣告 / 已載入的其他庫一併告訴模型，否則它不知道那些庫存在，
    // 再怎麼描述需求也生不出 `其他庫.表` 的語句。
    const crossDbs = schemaState.databases.filter((d) => d !== db);
    return buildSqlNlPrompt({ connId: activeId!, kind: kind!, db, nl: nlText, selectedTable, uiLang, crossDbs });
  };
  // 套用生成語句：原草稿非空先存入查詢歷史（同 Ctrl+N 路徑），再填入編輯器。
  const applyNlStatement = (code: string) => {
    if (sql.trim()) setHistory((h) => pushQueryHistory(h, sql, connections.find((c) => c.id === activeId)?.name));
    persistSql(code);
    toast.success(t("已帶入編輯器（原內容已存入歷史）"));
    (kind === "elastic" ? elasticEditorRef : editorRef).current?.focus?.();
  };

  // 切換連線：載入該連線上次的查詢內容（或該類型預設），並清掉殘留結果。
  // 用 raw setSql（非 persistSql），避免把載入動作又寫回 localStorage。
  //
  // 掛載那一次不算「切換連線」——切回查詢分頁時 QueryPane 是重新掛載的，讓它跑就會把剛從
  // paneResults 還原的結果集又清成空的。掛載時 sql 的 useState 初值本來就是同一個
  // loadPersistedSql(...)，其餘清空對象也都還是初始值，跳過這一次不改變任何結果。
  const connSwitched = useRef(false);
  useEffect(() => {
    if (!connSwitched.current) { connSwitched.current = true; return; }
    setSql(loadPersistedSql(activeId, kind, tabId));
    setResult(null);
    setErr(null);
    setErrSql(null);
    setErrStmt(null);
    setElapsed(null);
    setEditorSel(null); // 清掉前一個連線殘留的選取，避免執行時誤跑舊片段
    // 清掉前一個連線殘留的摘要 / 執行計畫，並退回「結果」分頁（新連線可能不支援解釋分頁）。
    setSummary(null);
    setPlan(null);
    setPlanErr(null);
    // Mongo 的視覺化計畫也要清，否則會被當成新連線的 explain 顯示（連 explain 綠點都還亮著）。
    setMongoPlan(null);
    setBottomTab("result");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // 切換連線：載入「目前資料庫」清單供選擇器使用，並還原上次的選擇（無則用連線設定的預設 database）。
  useEffect(() => {
    if (!activeId || !supportsDbSelect) { setDbList([]); setQueryDb(""); return; }
    let alive = true;
    const conn = useStore.getState().connections.find((c) => c.id === activeId);
    let restored = "";
    try { restored = localStorage.getItem(queryDbStoreKey(activeId)) || ""; } catch { /* 忽略 */ }
    // PostgreSQL 的選擇器是 schema（list_databases 回 schema 名），conn.database 卻是「資料庫」名，
    // 不可拿來當 search_path 預設（會選到不存在的 schema）→ PG 預設留空（伺服器預設 search_path）。
    const fallback = kind === "postgres" ? "" : (conn?.database || "");
    setQueryDb(restored || fallback);
    api.listDatabases(activeId)
      .then((dbs) => { if (alive) setDbList(dbs); })
      .catch(() => { if (alive) setDbList([]); });
    return () => { alive = false; };
  }, [activeId, supportsDbSelect, kind]);

  // 變更「目前資料庫」並持久化（per 連線）。
  const changeQueryDb = (db: string) => {
    setQueryDb(db);
    if (activeId) { try { localStorage.setItem(queryDbStoreKey(activeId), db); } catch { /* 忽略 */ } }
  };

  // 切換連線：還原上次勾選的跨庫清單（庫名只在單一連線內有意義，故 per 連線各存一份）。
  useEffect(() => {
    if (!activeId || !supportsDbSelect) { setExtraDbs([]); return; }
    let restored: string[] = [];
    try {
      const raw = localStorage.getItem(queryExtraDbsStoreKey(activeId));
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) restored = parsed.filter((d): d is string => typeof d === "string" && !!d);
    } catch { /* 壞掉的偏好只該讓人少一份預載，不該讓查詢分頁開不起來 */ }
    setExtraDbs(restored);
    setShowExtraDbs(false);
  }, [activeId, supportsDbSelect]);

  // 勾 / 取消勾一個跨庫並持久化（per 連線）。
  const toggleExtraDb = (db: string) => {
    setExtraDbs((prev) => {
      const next = prev.includes(db) ? prev.filter((d) => d !== db) : [...prev, db];
      if (activeId) {
        try { localStorage.setItem(queryExtraDbsStoreKey(activeId), JSON.stringify(next)); } catch { /* 忽略 */ }
      }
      return next;
    });
  };

  // 消費側欄「產生 SQL」送來的待載入語句（在 activeId 載入之後執行，故會覆蓋之）。
  // 空字串 = Ctrl+N 開新查詢：清空前先把目前草稿存進歷史（可從「歷史」救回），避免誤觸永久遺失。
  const pendingSql = useStore((s) => s.pendingSql);
  useEffect(() => {
    if (pendingSql != null) {
      // 空字串＝Ctrl+N / 工具列「新查詢」：清空編輯器、把原草稿存進歷史，並給可見回饋（避免被誤以為沒作用）。
      if (pendingSql === "") {
        const had = sql.trim().length > 0;
        if (had) setHistory((h) => pushQueryHistory(h, sql));
        persistSql("");
        // 開新查詢＝全新起點：一併清掉上一輪的結果 / 錯誤 / 耗時，結果區不殘留舊資料。
        setResult(null); setResultView(null); setErr(null); setErrSql(null); setErrStmt(null); setElapsed(null);
        toast.success(had ? t("已開新查詢（原內容已存入歷史）") : t("已開新查詢"));
        setTimeout(() => editorRef.current?.focus(), 0);
      } else {
        persistSql(pendingSql);
      }
      useStore.getState().clearPendingSql();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSql]);

  // 取得要執行的語句：若編輯器有反白選取，只跑選取段（致敬 DataGrip / DBeaver）。
  // SQL 編輯器（CodeMirror）的選取走 editorSel；mongo/redis textarea 走 taRef。
  const queryToRun = () => {
    if (supportsSqlEditor) {
      if (editorSel?.trim()) return editorSel;
      return sql;
    }
    const ta = taRef.current;
    if (ta && ta.selectionStart !== ta.selectionEnd) {
      const sel = sql.slice(ta.selectionStart, ta.selectionEnd).trim();
      if (sel) return sel;
    }
    return sql;
  };

  // 參數化查詢（致敬 Navicat）：偵測 `:name` 參數，逐一提示輸入後代入（SQL-like 連線）。
  // 回傳 null = 使用者取消。執行與「審查並執行」共用，兩個入口代入的結果必須一致。
  const substituteParamsInteractively = async (q: string): Promise<string | null> => {
    if (!kind || !(EXPLAIN_KINDS.includes(kind) || kind === "external" || kind === "mssql")) return q;
    const params = extractNamedParams(q, kind);
    if (!params.length) return q;
    const values: Record<string, string> = {};
    for (const p of params) {
      const v = await uiPrompt(t("參數 {p} 的值", { p: paramLabel(p) }), { title: t("參數化查詢"), placeholder: paramLabel(p), confirmText: t("確定") });
      if (v === null) return null; // 任一取消 → 中止整次執行
      values[p] = v;
    }
    return substituteNamedParams(kind, q, values);
  };

  // 審查並執行：選取段（或整段）交給對話框——AI 審查、逐句備份前後像、產生回滾腳本後才執行。
  const openReviewRun = async () => {
    if (!activeId || !kind || running) return;
    const raw = queryToRun();
    if (!raw.trim()) {
      toast.info(t("沒有可執行的語句。"));
      return;
    }
    const q = await substituteParamsInteractively(raw);
    if (q === null) return;
    // 與查詢分頁送出語句一致：有選擇目前資料庫才帶（MySQL / PG 以前綴切換）；其餘由後端依連線判斷。
    useStore.getState().openReviewRun({ connId: activeId, database: supportsDbSelect ? queryDb : "", sql: q, origin: "query" });
  };
  const openDmlPreview = async () => {
    if (!activeId || !kind) return;
    const raw = queryToRun();
    if (!raw.trim()) {
      toast.info(t("沒有可執行的語句。"));
      return;
    }
    const q = await substituteParamsInteractively(raw);
    if (q === null) return;
    setDmlPreview({ connId: activeId, database: supportsDbSelect ? queryDb : "", sql: q });
  };

  // SQL 編輯器送出：有選取→跑選取；F6→整段；否則→跑游標所在語句（Ctrl+Enter）。
  const onEditorSubmit = (s: SqlSubmit) => {
    if (running) return;
    const q = s.selection?.trim() ? s.selection : s.runAll ? sql
      : (kind === "mssql" ? tsqlStatementAtOffset(sql, s.cursorOffset) : statementAtOffset(sql, s.cursorOffset)) ?? sql;
    execute("run", q);
  };

  const execute = async (mode: "run" | "analyze", overrideQuery?: string) => {
    if (!activeId || running) return;
    const raw = overrideQuery && overrideQuery.trim() ? overrideQuery : queryToRun();
    if (!raw.trim()) return;
    const substituted = await substituteParamsInteractively(raw);
    if (substituted === null) return;
    const q = substituted;
    setErr(null);
    setErrSql(null);
    setErrStmt(null);
    setPlan(null); // 新查詢使先前的視覺化執行計畫失效
    setPlanErr(null);
    setSummary(null); // 清掉前一次的摘要（避免早退路徑殘留舊統計 / 紅色錯誤數）
    setBottomTab("result");
    cancelRef.current = false;
    setRunProgress(null);
    setRunning(true);
    // 本輪的執行序號；每個 await 之後以 stale() 檢查是否已被後續執行蓋掉
    //（按「停止」會立刻解鎖執行鈕，使用者可能在舊查詢還沒回來時就跑下一條）。
    const myRun = ++runSeqRef.current;
    const stale = () => runSeqRef.current !== myRun;
    const t0 = performance.now();
    try {
      if (mode === "analyze") {
        // 分析模式不是唯讀的免死金牌：後端是 `EXPLAIN {使用者輸入}`，
        // PG/MySQL 的 `EXPLAIN ANALYZE DELETE …` / `EXPLAIN (ANALYZE) UPDATE …` 會真的執行 DML。
        // 先前這裡直接 return 跳過下面所有守門，唯讀 / 正式環境連線都能被繞過。
        const analyzeSql = !!kind && (EXPLAIN_KINDS.includes(kind) || kind === "mssql" || kind === "external");
        if (analyzeSql) {
          const analyzeStatements = splitForGuard(q, kind);
          if (analyzeStatements.some((s) => isExplainWithWrite(s, kind ?? undefined))) {
            toast.error(t("分析模式只放行唯讀語句；EXPLAIN ANALYZE 搭配 INSERT / UPDATE / DELETE 會真的修改資料，請改用一般執行模式。"));
            return;
          }
          const roState = useStore.getState();
          if (roState.activeId && roState.readonlyConns[roState.activeId] === true) {
            toast.error(t("此連線為唯讀，分析模式已擋下寫入語句。可在連線右鍵關閉「唯讀模式」。"));
            return;
          }
          const runConn = roState.connections.find((c) => c.id === roState.activeId);
          if (runConn && isProdConn(runConn)) {
            const ok = await uiConfirm(
              t("「{name}」是正式環境（production）連線。確定執行分析？", { name: runConn.name }),
              { title: t("正式環境確認"), danger: true, confirmText: t("執行") },
            );
            if (!ok) return;
          }
        }
        // 開跑即清掉上次結果：執行期間顯示 loading 空狀態，避免舊資料被誤認為本次結果。
        setResult(null);
        setResultView(null);
        const analyzed = await api.explainQuery(activeId, q);
        if (stale()) return;
        setResult(analyzed);
      } else {
        // SQL：拆成多條語句依序執行（sqlx 不允許單次多語句）。
        // 非 SQL（Mongo / Redis）維持單一指令。純註解 / 空白片段已於切分時濾除。
        const isSql = !!kind && (EXPLAIN_KINDS.includes(kind) || kind === "mssql");
        const isSqlLike = isSql || kind === "external"; // external（gateway）也講 SQL，但不走前端切分
        // MSSQL 依 GO 切批次整段送出（變數 / 暫存表 / 程序本體都要在同一個批次裡），其餘方言依分號切。
        const userStatements = kind === "mssql" ? splitTsqlBatches(q) : isSql ? splitSqlStatements(q) : [q];
        // 守門掃描的單位與「送出」的單位刻意分開：external 整批送（gateway 自己會拆，前端切了
        // 會破壞它的多結果集對位），但檢查一定要看切分後的每一條。isWriteStatement 只認語句的
        // **第一個**關鍵字，拿整批去問等於只檢查了第一句——`SELECT 1; DROP TABLE users` 會就這樣
        // 從唯讀連線的閘門底下過去。
        const scanStatements = isSqlLike ? splitForGuard(q, kind) : userStatements;
        // 純註解 / 空白（如尾端 `-- 註記`）不是可執行語句 → 不送 DB，避免「Query was empty」類錯誤。
        if (isSqlLike && scanStatements.every((s) => !hasExecutableSql(s))) {
          toast.info(t("僅含註解，無可執行語句"));
          return;
        }
        // 唯讀連線：擋下任何寫入 / DDL 語句（INSERT/UPDATE/DELETE/CREATE/ALTER/DROP… 與交易控制）。
        const roState = useStore.getState();
        if (isSqlLike && roState.activeId && roState.readonlyConns[roState.activeId] === true && scanStatements.some((s) => isWriteStatement(s, kind ?? undefined))) {
          toast.error(t("此連線為唯讀，已擋下寫入 / DDL 語句。可在連線右鍵關閉「唯讀模式」。"));
          return;
        }
        // 「目前資料庫」選擇器：把所選庫以 USE / search_path 前綴併入「每一條」語句一起送出。
        // mysql/postgres driver 會偵測開頭 USE / SET search_path，在「同一條」連線先切庫再執行
        // （避免 USE 與查詢落在 pool 不同連線而失效）；external 由 gateway strip_leading_use 處理。
        // 使用者查詢若已自帶開頭 USE / SET search_path（側欄「新增查詢」）則不重複加。
        const usePrefix =
          supportsDbSelect && queryDb && !hasLeadingDbSwitch(q)
            ? buildUseDatabase(kind!, queryDb)
            : null;
        // MSSQL：逐批次帶入目前所在的庫，批次自己 USE 了別的庫就讓後面的批次沿用（見 scopeTsqlBatches）。
        const mssqlScope = kind === "mssql" && supportsDbSelect ? scopeTsqlBatches(userStatements, queryDb) : null;
        const sentStatements = mssqlScope
          ? mssqlScope.sent
          : usePrefix ? userStatements.map((s) => `${usePrefix};\n${s}`) : userStatements;
        // 正式環境連線：每次執行都先確認。這裡是手滑成本最高的入口（任意語句通道），
        // 所以不分讀寫一律問；讀取型語句按 Enter 就過，寫入型再被下面的危險操作確認擋第二道。
        const runConn = roState.connections.find((c) => c.id === roState.activeId);
        if (runConn && isProdConn(runConn)) {
          const trimmed = q.trim();
          const ok = await uiConfirm(
            t("「{name}」是正式環境（production）連線。\n\n即將執行：\n{preview}\n\n確定執行？", {
              name: runConn.name,
              preview: trimmed.length > 300 ? `${trimmed.slice(0, 300)}…` : trimmed,
            }),
            { title: t("正式環境確認"), danger: true, confirmText: t("執行") },
          );
          if (!ok) return;
        }
        // 防手滑：無 WHERE 的 UPDATE/DELETE、MERGE 或 TRUNCATE 會影響整張表，先確認（external 亦講 MySQL，需納入）。
        // 同樣掃切分後的版本（見上）：external 整批只會算出 0 或 1，第二條之後的 TRUNCATE 數不到。
        const dangerCount = isSqlLike ? scanStatements.filter((s) => isDangerousStatement(s)).length : 0;
        if (dangerCount > 0) {
          const ok = await uiConfirm(
            t("偵測到 {dangerCount} 條高風險語句（無 WHERE 的 UPDATE / DELETE、MERGE 或 TRUNCATE），將影響整張表的所有資料列。確定執行？", { dangerCount }),
            { title: t("危險操作確認"), danger: true, confirmText: t("仍要執行") },
          );
          if (!ok) return; // finally 會還原 running 狀態
        }
        // 唯讀連線 + Redis：查詢分頁同樣是任意指令通道，只放行白名單內的讀取指令
        //（上面的 isWriteStatement 檢查只適用 SQL 方言，對 Redis 指令無效）。
        if (kind === "redis" && roState.activeId && roState.readonlyConns[roState.activeId] === true
            && !isReadOnlyRedisCommand(q)) {
          toast.error(t("此連線為唯讀，已擋下非讀取指令。可在連線右鍵關閉「唯讀模式」。"));
          return;
        }
        // 唯讀連線 + MongoDB：DSL 的 insert / update / delete 與聚合 $out / $merge 都會寫入，
        // 但 isWriteStatement 只認 SQL，MongoDB 之前完全沒被擋。
        if (kind === "mongo" && roState.activeId && roState.readonlyConns[roState.activeId] === true
            && isMongoWriteDsl(q)) {
          toast.error(t("此連線為唯讀，已擋下 MongoDB 寫入指令（insert / update / delete / $out / $merge）。可在連線右鍵關閉「唯讀模式」。"));
          return;
        }
        // Redis：FLUSHALL / FLUSHDB 會清空資料且無法復原，先確認。
        if (kind === "redis" && isDangerousRedisCommand(q)) {
          const ok = await uiConfirm(
            t("FLUSHALL / FLUSHDB 會清空資料庫且無法復原。確定執行？"),
            { title: t("危險指令確認"), danger: true, confirmText: t("仍要執行") },
          );
          if (!ok) return;
        }
        // 守門全數通過、真正開跑 → 先清掉上次的查詢結果（執行期間顯示 loading 空狀態，
        // 舊資料不再殘留被誤認為本次結果）。提前 return 的路徑（純註解 / 唯讀 / 取消確認）不清。
        setResult(null);
        setResultView(null);
        const sets: ResultSetEntry[] = []; // 每條有結果集（columns>0）的語句各收一格（SSMS 風格堆疊顯示）
        let affected = 0;
        const runs: StmtRun[] = []; // 逐條語句結果（供「摘要」面板；記錄使用者原語句，不含注入的 USE 前綴）
        const startedAt = Date.now();
        const snapshot = (): RunSummary => ({
          startedAt,
          finishedAt: Date.now(),
          // external 整批多結果集對位展開後，摘要列數可能多於語句數（一句 CALL 展成 K 列）。
          total: Math.max(userStatements.length, runs.length),
          processed: runs.length,
          success: runs.filter((r) => r.ok).length,
          errors: runs.filter((r) => !r.ok).length,
          statements: runs.slice(),
        });
        for (let si = 0; si < sentStatements.length; si++) {
          // 軟取消：語句邊界檢查（已完成的結果集保留顯示；停在正在跑的那條之前）。
          if (cancelRef.current) {
            toast.info(t("已在第 {si} 條語句後停止（先前結果已保留）", { si }));
            break;
          }
          if (sentStatements.length > 1) setRunProgress({ done: si, total: sentStatements.length });
          const tStmt = performance.now();
          let resArr: QueryResult[];
          try {
            // 多結果集入口：單結果集驅動回單元素陣列（行為同 runQuery）；
            // external（gateway）整批一次呼叫、MSSQL 的 EXEC 多結果集則回多元素。
            resArr = await api.runQueryMulti(activeId, sentStatements[si]);
            if (stale()) return;
          } catch (e: any) {
            if (stale()) return;
            // 使用者按了「停止」→ 這個錯誤是伺服器端取消造成的（MySQL 1317 / PG 57014），
            // 不是查詢失敗：安靜跳出迴圈，前面已完成的結果集照常顯示（停止的 toast 已在 stopRun 發過）。
            if (cancelRef.current) break;
            const msg = e?.message ?? String(e);
            runs.push({ sql: userStatements[si], ok: false, message: msg, ms: performance.now() - tStmt });
            setSummary(snapshot());
            // SSMS 行為：失敗前已取回的結果集照樣顯示（錯誤橫幅在上、部分結果在下），不必重跑前面的 SELECT。
            if (sets.length > 0) applyResultSets(sets);
            const wrapped = new Error(
              userStatements.length > 1 ? t("第 {n} 條語句失敗：{msg}", { n: si + 1, msg }) : msg,
            );
            // 多語句批次：記住「出錯的那一條」，供 AI 分析修正對位（整批仍存在 errSql）。
            (wrapped as any).failedSql = userStatements[si];
            // 告知外層 catch 已寫入部分結果，別再清空。
            (wrapped as any).keepResults = sets.length > 0;
            throw wrapped;
          }
          const ms = performance.now() - tStmt;
          // 逐集開格：有欄位的結果集各佔一格；無欄位者（DML）累計影響列數。
          // setIdx 記回傳陣列原始索引（含 DML 元素），匯出重跑後取同位。
          const grids: { res: QueryResult; setIdx: number }[] = [];
          let stmtAffected = 0;
          resArr.forEach((r, k) => {
            if (r.columns.length > 0) grids.push({ res: r, setIdx: k });
            else stmtAffected += r.rows_affected;
          });
          affected += stmtAffected;
          // external 整批送出：嘗試以 client 端切分對位各格標籤（僅當語句數 === 結果集數）；
          // 不符（批內含 DML / 一句 CALL 展多集）則各格標整批原文，靠「結果 N」序號區分。
          const stmtLabels =
            (kind === "external" || kind === "mssql") && grids.length > 1
              ? (() => {
                  const spans = splitSqlStatementsWithRanges(userStatements[si]);
                  return spans.length === grids.length ? spans.map((x) => x.text) : null;
                })()
              : null;
          // gateway 整批為單一呼叫，無逐句耗時 → 各格（與摘要各列）標整批耗時。
          for (let gi = 0; gi < grids.length; gi++) {
            sets.push({
              res: grids[gi].res,
              sql: stmtLabels ? stmtLabels[gi] : userStatements[si],
              ms,
              sent: sentStatements[si],
              setIdx: grids[gi].setIdx,
            });
          }
          if (stmtLabels) {
            for (let gi = 0; gi < grids.length; gi++) {
              runs.push({ sql: stmtLabels[gi], ok: true, message: t("{length} 列", { length: grids[gi].res.rows.length }), ms });
            }
          } else {
            runs.push({
              sql: userStatements[si],
              ok: true,
              message:
                grids.length > 1
                  ? t("{length} 個結果集", { length: grids.length })
                  : grids.length === 1
                    ? t("{length} 列", { length: grids[0].res.rows.length })
                    : t("OK（影響 {stmtAffected} 列）", { stmtAffected }),
              ms,
            });
          }
        }
        // 有任何結果集 → 全部「同時」顯示（SSMS 風格，多個時堆疊）；否則顯示累計影響列數。
        // 被停止且一條都沒跑完時不寫「影響 0 列」的假結果（會被誤讀為查詢真的回了 0 列）。
        if (sets.length > 0) applyResultSets(sets);
        else if (!cancelRef.current) setResult({ columns: [], rows: [], rows_affected: affected }, q);
        setSummary(snapshot());
        // 跟 SSMS 一樣：執行了 USE 之後，工具列的「目前資料庫」跟著換過去。
        if (mssqlScope && !cancelRef.current && mssqlScope.lastDb && mssqlScope.lastDb !== queryDb) changeQueryDb(mssqlScope.lastDb);
        if (!cancelRef.current && userStatements.length > 1) toast.success(t("已執行 {length} 條語句", { length: userStatements.length }));
      }
      setElapsed(performance.now() - t0);
      setHistory((h) => pushQueryHistory(h, q, connections.find((c) => c.id === activeId)?.name));
    } catch (e: any) {
      if (stale()) return;
      setElapsed(performance.now() - t0);
      setErr(e?.message ?? (mode === "analyze" ? t("分析失敗") : t("查詢失敗")));
      setErrSql(q); // 整批（完整編輯器內容）—供安全一鍵貼回
      setErrStmt((e?.failedSql as string | undefined) ?? null); // 多語句時的失敗單句
      // 中途失敗但已寫入部分結果集（keepResults）→ 保留顯示；其餘照舊清空。
      if (!e?.keepResults) setResult(null);
    } finally {
      // 已被後續執行蓋掉 → 執行狀態屬於新的那一輪，別把它的 running 關掉。
      if (!stale()) {
        setRunning(false);
        setRunProgress(null);
      }
    }
  };

  // 視覺化解釋：跑 EXPLAIN FORMAT=JSON（PG：(FORMAT JSON)），解析成計畫樹後切到「解釋」分頁。
  // 一次只解析「單一語句」：有反白用反白、否則用編輯器內容；多於一條則請使用者反白要解釋的語句。
  const runVisualExplain = async () => {
    if (!activeId || running || !supportsVisualExplain) return;
    const stmts = explainStatements(kind!, editorSel?.trim() ? editorSel : sql);
    if (stmts.length > 1) { toast.info(t("視覺化解釋一次只能解析一條語句，請反白要解釋的語句")); return; }
    const base = (stmts[0] ?? "").trim();
    if (!base) { toast.info(t("沒有可解釋的語句")); return; }
    const explainSql = kind ? visualExplainSql(kind, base) : null;
    if (!explainSql) { toast.info(t("此查詢無法產生執行計畫")); return; }
    setRunning(true);
    setPlan(null); // 清掉舊計畫，讓「解釋中…」狀態顯示，避免誤讀前一次的計畫
    setPlanErr(null);
    setErr(null); setErrSql(null); setErrStmt(null); // 清掉前一次查詢的錯誤橫幅，保持分頁一致
    setBottomTab("explain");
    const t0 = performance.now();
    try {
      // 「目前資料庫」前綴併入同段送出（mysql/postgres driver 同連線切庫；external 由 gateway 處理）。
      const usePrefix =
        supportsDbSelect && queryDb && !hasLeadingDbSwitch(base)
          ? buildUseDatabase(kind!, queryDb)
          : null;
      const { node, raw, res } = await fetchVisualPlan(kind!, activeId, explainSql, usePrefix);
      if (node) { setPlan(node); setPlanRaw(raw); setPlanErr(null); }
      else {
        setPlan(null); setPlanRaw(null);
        setPlanErr(kind === "mssql" ? t("無法解析 SQL Server 執行計畫") : t("無法解析執行計畫（原始輸出見「結果」分頁）"));
        if (res) { setResult(res); setBottomTab("result"); }
      }
      setElapsed(performance.now() - t0);
    } catch (e: any) {
      setElapsed(performance.now() - t0);
      setPlan(null);
      setPlanErr(e?.message ?? t("視覺化解釋失敗"));
    } finally {
      setRunning(false);
    }
  };

  // Mongo 執行計畫：把查詢 DSL（注入 verbosity）原樣送給後端 explain，解析成 stage 樹切到「解釋」分頁。
  // 解析失敗時原始 JSON 落到「結果」分頁（與 SQL 視覺化解釋相同的 fallback 模式）。
  const runMongoExplain = async () => {
    if (!activeId || running || !supportsMongoExplain) return;
    const dsl = sql.trim();
    if (!dsl) { toast.info(t("沒有可解釋的查詢")); return; }
    setRunning(true);
    setMongoPlan(null);
    setPlanErr(null);
    setErr(null); setErrSql(null); setErrStmt(null);
    setBottomTab("explain");
    // 與 runQuery 同一套序號守門：慢 explain 按停止 / 換連線 / 接著跑別的查詢時，
    // 遲到的回應不能覆蓋新結果、把分頁拉回解釋、或清掉新一輪的 busy 狀態。
    const myRun = ++runSeqRef.current;
    const sentId = activeId;
    cancelRef.current = false;
    const stale = () => runSeqRef.current !== myRun || cancelRef.current || useStore.getState().activeId !== sentId;
    const t0 = performance.now();
    try {
      const res = await api.explainQuery(sentId, withVerbosity(dsl, mongoVerbosity));
      if (stale()) return;
      const raw = res.rows?.[0]?.[0] ?? "";
      const model = raw ? parseMongoExplain(raw) : null;
      if (model) { setMongoPlan({ model, raw }); setPlanErr(null); }
      else {
        setMongoPlan(null);
        setPlanErr(t("無法解析執行計畫 JSON（原始輸出見「結果」分頁）"));
        setResult(res);
        setBottomTab("result");
      }
      setElapsed(performance.now() - t0);
    } catch (e: any) {
      if (stale()) return;
      setElapsed(performance.now() - t0);
      setMongoPlan(null);
      setPlanErr(e?.message ?? t("執行計畫失敗"));
    } finally {
      if (!stale()) setRunning(false);
    }
  };

  // 收藏目前查詢：開收藏管理視窗的「新增」模式並預填目前 SQL（可一併填名稱 / 分組 / 說明）。
  const saveCurrentQuery = () => {
    const q = sql.trim();
    if (!q) return;
    useStore.getState().openSavedManager({ seedSql: q });
  };
  const deleteSaved = (name: string) => useStore.getState().removeSavedQuery(name);

  // 目前編輯器內容是否已收藏 —— 以「SQL 內容」比對而非名稱：使用者按星星時想的是
  // 「這段查詢存了沒」，名稱只是事後貼上去的標籤。
  const savedEntry = useMemo(() => {
    const q = sql.trim();
    return q ? saved.find((x) => x.sql.trim() === q) ?? null : null;
  }, [saved, sql]);
  // 一鍵收藏 / 取消收藏：不跳對話框，名稱由 SQL 自動推導（要改名 / 分組走收藏清單的鉛筆）。
  // 原本只有「更多 → 收藏目前查詢」一條路，要點兩層選單再填一個對話框才存得起來。
  const toggleSaveCurrent = () => {
    const q = sql.trim();
    if (!q) {
      toast.info(t("沒有可收藏的 SQL"));
      return;
    }
    if (savedEntry) {
      useStore.getState().removeSavedQuery(savedEntry.name);
      toast.info(t("已取消收藏「{name}」", { name: savedEntry.name }));
      return;
    }
    const name = suggestQueryName(q, saved.map((x) => x.name));
    useStore.getState().addSavedQuery({ name, sql: q });
    toast.success(t("已收藏「{name}」，可在收藏清單改名 / 分組", { name }));
  };

  // 片段：傳給編輯器的精簡形（穩定 identity，避免每次 render 重建編輯器 extensions）。
  const editorSnippets = useMemo(
    () => snippets.map((s) => ({ name: s.name, body: snippetBodyForKind(kind ?? "mysql", s.body), desc: s.desc ? t(s.desc) : s.desc })),
    [snippets, kind, t],
  );
  // 插入片段到游標處（編輯器）；非 SQL 連線則退而附加到結尾。
  const insertSnippet = (body: string) => {
    if (editorRef.current) editorRef.current.insertText(body);
    else persistSql(sql ? `${sql}\n${body}` : body);
    setShowSnippets(false);
  };
  // 把目前選取（或整段）SQL 存成具名片段。
  const saveAsSnippet = async () => {
    const body = (editorSel ?? sql).trim();
    if (!body) { toast.info(t("沒有可儲存的 SQL")); return; }
    const name = await uiPrompt(t("片段名稱（輸入此名即可自動完成展開）："), { title: t("新增 SQL 片段"), placeholder: t("例如：active_users"), confirmText: t("儲存") });
    if (name === null || !name.trim()) return;
    useStore.getState().addSnippet({ name: name.trim(), body });
    toast.success(t("已新增片段"));
  };
  const deleteSnippet = (name: string) => useStore.getState().removeSnippet(name);

  // 開啟 .sql 檔到編輯器（致敬 Navicat 查詢檔案）。
  const openSqlFile = async () => {
    const path = await pickOpenFile([{ name: "SQL", extensions: ["sql", "txt"] }]);
    if (!path) return;
    try {
      persistSql(await api.readTextFile(path));
      toast.success(t("已開啟檔案"));
    } catch (e: any) {
      toast.error(e?.message ?? t("開啟失敗"));
    }
  };
  // 將目前查詢另存為 .sql 檔。
  const saveSqlFile = async () => {
    if (!sql.trim()) return;
    const path = await pickSaveFile("query.sql", [{ name: "SQL", extensions: ["sql"] }]);
    if (!path) return;
    try {
      await api.saveTextFile(path, sql);
      toast.success(t("已另存 SQL"));
    } catch (e: any) {
      toast.error(e?.message ?? t("另存失敗"));
    }
  };

  // 查詢面板快捷鍵：Ctrl/Cmd+S 另存 .sql、Ctrl/Cmd+O 開啟 .sql、Ctrl/Cmd+Shift+F 格式化 SQL
  //（以 ref 取最新函式，listener 只掛一次）。僅在查詢分頁掛載時存在；有對話框開啟時讓路。
  const formatCurrent = () => { if (supportsSqlEditor && sql.trim()) persistSql(formatSql(sql)); };
  const toggleNl = () => { if (supportsNlQuery) setNlOpen((v) => !v); };
  // AI 快選 / 就地指示：編輯器內按會被 CodeMirror 的 keymap 先接走（見 SqlEditor.onAiCommand），
  // 這裡是焦點不在編輯器時的後備路徑——使用者剛按完「執行」還把手放在鍵盤上，也該叫得出來。
  const openAiPicker = () => { if (supportsSqlEditor) setAiPickOpen(true); };
  const aiInlineShortcut = () => { if (supportsSqlEditor) openAiInline(); };
  const fileShortcutRef = useRef({ saveSqlFile, openSqlFile, formatCurrent, toggleNl, openAiPicker, aiInlineShortcut });
  fileShortcutRef.current = { saveSqlFile, openSqlFile, formatCurrent, toggleNl, openAiPicker, aiInlineShortcut };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (document.body.dataset.modalCount) return;
      const k = e.key.toLowerCase();
      if (e.shiftKey) {
        if (k === "f") { e.preventDefault(); fileShortcutRef.current.formatCurrent(); } // Ctrl/Cmd+Shift+F 格式化
        else if (k === "a") { e.preventDefault(); fileShortcutRef.current.toggleNl(); } // Ctrl/Cmd+Shift+A AI 生成
        else if (k === "e") { e.preventDefault(); fileShortcutRef.current.openAiPicker(); } // Ctrl/Cmd+Shift+E AI 動作快選
        return;
      }
      if (k === "s") { e.preventDefault(); fileShortcutRef.current.saveSqlFile(); }
      else if (k === "o") { e.preventDefault(); fileShortcutRef.current.openSqlFile(); }
      else if (k === "i") { e.preventDefault(); fileShortcutRef.current.aiInlineShortcut(); } // Ctrl/Cmd+I 就地指示
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // 匯出查詢結果到檔案：依副檔名選 CSV / JSON / TSV / Markdown。
  // 複製 / 匯出的資料來源：若結果表格回報了可視列（且欄數相符）則用之（含排序 / 篩選），否則用原始結果。
  const exportRes =
    result && resultView && (resultView.length === 0 || resultView[0].length === result.columns.length)
      ? { ...result, rows: resultView }
      : result;

  const exportResult = async () => {
    if (!result || result.columns.length === 0 || !exportRes) return;
    const path = await pickSaveFile("query-result.csv", [
      { name: "CSV", extensions: ["csv"] },
      { name: "Excel (.xlsx)", extensions: ["xlsx"] },
      { name: "JSON", extensions: ["json"] },
      { name: "TSV", extensions: ["tsv", "txt"] },
      { name: "SQL (INSERT)", extensions: ["sql"] },
      { name: "Markdown", extensions: ["md"] },
    ]);
    if (!path) return;
    // 依副檔名選格式；統一走後端 export_rows（與表格匯出同一套 render，xlsx 等二進位亦可）。
    const lower = path.toLowerCase();
    const fmt: ExportFormat = lower.endsWith(".xlsx")
      ? "xlsx"
      : lower.endsWith(".json")
      ? "json"
      : lower.endsWith(".md")
      ? "markdown"
      : lower.endsWith(".sql")
      ? "sql"
      : lower.endsWith(".tsv") || lower.endsWith(".txt")
      ? "tsv"
      : "csv";
    const opts = {
      format: fmt,
      include_header: true,
      all_rows: true,
      bom: fmt === "csv" || fmt === "tsv",
      sql_table: fmt === "sql" ? "result" : null,
      sql_dialect: fmt === "sql" ? sqlExportDialect(kind) : null,
    };
    try {
      // 結果被後端 row cap 截斷、且畫面未做 client-side 排序 / 篩選、語句為唯讀時 →
      // 走 export_query 由後端重新執行取「完整」結果寫檔（上限 100 萬列，不經 IPC 往返）。
      // 有排序 / 篩選（所見即所得契約）或寫入語句（避免重執行副作用）→ 照舊匯出畫面資料。
      const entry = resultSets[activeIdx];
      const viewFiltered = !!resultView && resultView.length !== result.rows.length;
      const canRerun =
        !!activeId && !!entry?.res.truncated && !!(entry.sent ?? entry.sql) &&
        !viewFiltered && !isWriteStatement(entry.sql);
      if (canRerun) {
        const res = await api.exportQuery(activeId, entry.sent ?? entry.sql, opts, path);
        toast.success(t("已重新執行查詢並匯出完整結果 {rows} 列 · {toUpperCase}", { rows: res.rows, toUpperCase: fmt.toUpperCase() }));
      } else {
        const res = await api.exportRows(exportRes.columns, exportRes.rows, opts, path);
        toast.success(t("已匯出 {rows} 列 · {toUpperCase}", { rows: res.rows, toUpperCase: fmt.toUpperCase() }));
      }
    } catch (e: any) {
      toast.error(e?.message ?? t("匯出失敗"));
    }
  };

  // 全部匯出：多語句批次的所有結果集一次寫檔。xlsx 單檔多工作表（結果1..N）、
  // markdown / json / sql 單檔分節、csv / tsv 拆編號多檔（{base}-1..-N，單檔無法表達多張異構表）。
  // 各格用原始結果（client 端排序 / 篩選僅綁作用中格，單格匯出才吃）；截斷的格照畫面資料匯出並提示。
  const exportAllResults = async () => {
    if (resultSets.length < 2) return;
    const path = await pickSaveFile("query-results.xlsx", [
      { name: "Excel (.xlsx)", extensions: ["xlsx"] },
      { name: "CSV", extensions: ["csv"] },
      { name: "JSON", extensions: ["json"] },
      { name: "TSV", extensions: ["tsv", "txt"] },
      { name: "SQL (INSERT)", extensions: ["sql"] },
      { name: "Markdown", extensions: ["md"] },
    ]);
    if (!path) return;
    const lower = path.toLowerCase();
    const fmt: ExportFormat = lower.endsWith(".xlsx")
      ? "xlsx"
      : lower.endsWith(".json")
      ? "json"
      : lower.endsWith(".md")
      ? "markdown"
      : lower.endsWith(".sql")
      ? "sql"
      : lower.endsWith(".tsv") || lower.endsWith(".txt")
      ? "tsv"
      : "csv";
    const opts = {
      format: fmt,
      include_header: true,
      all_rows: true,
      bom: fmt === "csv" || fmt === "tsv",
      sql_table: fmt === "sql" ? "result" : null,
      sql_dialect: fmt === "sql" ? sqlExportDialect(kind) : null,
    };
    try {
      const sets = resultSets.map((s) => ({ sql: s.sql, columns: s.res.columns, rows: s.res.rows }));
      const res = await api.exportRowsMulti(sets, opts, path);
      // csv/tsv 拆成編號多檔（使用者選的 base 檔名本身不會產生）→ 明示實際檔名樣式，免得找不到檔案。
      const firstName = res.path.replace(/^.*[\\/]/, "");
      const files =
        fmt === "csv" || fmt === "tsv"
          ? t(" · 已拆成 {length} 個檔案（{firstName} … -{v3}）", { length: resultSets.length, firstName, v3: resultSets.length })
          : "";
      const truncNote = resultSets.some((s) => s.res.truncated) ? t("；內含已截斷結果集（僅匯出畫面資料）") : "";
      toast.success(t("已匯出 {length} 個結果集 · 共 {toLocaleString} 列 · {toUpperCase}{files}{truncNote}", { length: resultSets.length, toLocaleString: res.rows.toLocaleString(), toUpperCase: fmt.toUpperCase(), files, truncNote }));
    } catch (e: any) {
      toast.error(e?.message ?? t("匯出失敗"));
    }
  };

  // 複製全部：所有結果集串成 Markdown 分節（## 結果 N + 原 SQL + 表格）進剪貼簿 —
  // 貼文件 / Jira / AI 都可直接讀（CSV/TSV 混多表頭貼上會壞，故剪貼簿統一用 MD）。
  const copyAllResults = () => {
    if (resultSets.length < 2) return;
    const md = resultSets
      .map((s, i) => `## ${t("結果")} ${i + 1}\n\n\`\`\`sql\n${s.sql.trim()}\n\`\`\`\n\n${resultToMarkdown(s.res)}`)
      .join("\n\n");
    copyToClipboard(md, t("已複製 {length} 個結果集 (Markdown)", { length: resultSets.length }));
  };

  // 把目前查詢與結果（限前 30 列）帶進 AI 助手分析。
  const askAiResult = () => {
    if (!result || result.columns.length === 0 || !exportRes) return;
    const MAX = 30;
    const limited: QueryResult = { ...exportRes, rows: exportRes.rows.slice(0, MAX) };
    const note = exportRes.rows.length > MAX ? t("\n（僅附前 {MAX} 列，共 {length} 列）", { MAX, length: exportRes.rows.length }) : "";
    // 多結果集：帶「作用中」那格對應的單條語句，讓 AI 拿到的查詢與結果一一對應。
    const srcSql = resultSets.length > 1 && resultSets[activeIdx]?.sql ? resultSets[activeIdx].sql : queryToRun();
    const prompt =
      t("以下是我在 db-kit 執行的查詢與結果，請幫我分析（資料意義、可能的異常或趨勢、可優化的查詢寫法，並可建議下一步查詢）：\n\n") +
      t("查詢：\n```sql\n{srcSql}\n```\n\n結果：\n{limited}{note}", { srcSql, limited: resultToMarkdown(limited), note });
    useAssistant.getState().ask(prompt);
  };

  // AI 審查 / 調校：先把「相關表的欄位與索引」抓回來（要打幾支 api，故有 busy 狀態），
  // 再組 prompt 丟給既有的助手面板自動送出。兩者共用同一份上下文，只差要求的輸出格式。
  const askAiSql = async (mode: "review" | "tune") => {
    if (!activeId || !kind || aiBusy) return;
    const target = (editorSel?.trim() ? editorSel : sql).trim();
    if (!target) { toast.info(t("沒有可審查的 SQL")); return; }
    setAiBusy(true);
    try {
      // 側欄選中的表一定入選（rankTables 的 selectedTable），讓「我正在看這張表」的意圖被帶進去。
      const picked = useStore.getState().selectedNode;
      const schema = await collectSchemaContext(
        activeId, schemaTargetDb, target,
        picked?.type === "table" ? picked.table : null,
      );
      // 計畫 JSON：只有「解釋」分頁已經跑過視覺化解釋時才有，沒有就不附（不為了湊資料多跑一次查詢）。
      const planJson = planRaw;
      const base = {
        // 與 collectSchemaContext 用同一個庫：prompt 裡寫「資料庫：(空)」卻附上某個庫的表，
        // 只會讓模型去猜那些表是誰的。
        kind, db: schemaTargetDb, sql: target, findings, schema, planJson,
        uiLang: useLang.getState().lang,
      };
      const prompt = mode === "review"
        ? buildReviewPrompt(base)
        : buildTunePrompt({
            ...base,
            planSummary: plan ? planSummary(plan) : null,
            hotNodes: plan ? hotPlanNodes(plan) : [],
          });
      useAssistant.getState().ask(prompt, { send: true });
    } catch (e: any) {
      toast.error(e?.message ?? t("組裝 AI 提示失敗"));
    } finally {
      setAiBusy(false);
    }
  };
  // 「AI 審查 SQL」改成 DBA 審查：切到下方「審查」分頁，由 DbaReviewPane 用選定的 DBA 人設送出
  // （可以選多位會審、DBA 會自己查資料庫驗證），結果留在分頁裡而不是丟進助手對話。
  const askAiReview = () => {
    if (!(editorSel?.trim() ? editorSel : sql).trim()) { toast.info(t("沒有可審查的 SQL")); return; }
    setBottomTab("review");
    setDbaKey(Date.now());
  };
  /** DBA 審查面板要的提示：與舊的「AI 審查」同一份上下文（規則引擎發現 + 相關表結構 + 已跑過的計畫）。 */
  const prepareDbaReview = async (names: string[]): Promise<DbaPrepared | null> => {
    if (!activeId || !kind) return null;
    const target = (editorSel?.trim() ? editorSel : sql).trim();
    if (!target) { toast.info(t("沒有可審查的 SQL")); return null; }
    // 記下這次審查的範圍：有選取就是選取，否則整份文件——「套用修正」要取代的就是這一段。
    const ed = editorRef.current;
    const doc = ed?.getDoc() ?? sql;
    const s = ed?.getSelection();
    dbaTargetRef.current = s && s.to > s.from && doc.slice(s.from, s.to).trim()
      ? { from: s.from, to: s.to, text: doc.slice(s.from, s.to), scope: "selection" }
      : { from: 0, to: doc.length, text: doc, scope: "document" };
    const picked = useStore.getState().selectedNode;
    const schema = await collectSchemaContext(activeId, schemaTargetDb, target, picked?.type === "table" ? picked.table : null);
    const prompt = buildReviewPrompt({ kind, db: schemaTargetDb, sql: target, findings, schema, planJson: planRaw, uiLang: useLang.getState().lang });
    return { prompt, reviewers: reviewersFor(names) };
  };
  const applyDbaFix = (code: string) => {
    const target = dbaTargetRef.current;
    if (!target) return;
    setAiEdit({ title: t("套用 DBA 建議的修正"), target, baseDoc: editorRef.current?.getDoc() ?? "", prompt: "", proposal: code });
  };
  const askAiTune = () => void askAiSql("tune");

  // ---- 編輯器 AI 動作（解釋 / 最佳化 / 修正 / 加註解 / 轉方言 / 測試資料 / 白話計畫 / 就地指示）----

  /** 目前情境能跑哪些動作（灰掉沒有輸入的那幾個，而不是讓使用者按了才發現沒反應）。 */
  const aiAvailability = (): AiActionAvailability => ({
    kind: (kind ?? "mysql") as DbKind,
    hasError: !!err,
    hasPlan: !!planRaw || !!plan,
    hasTable: !!(useStore.getState().selectedNode?.type === "table" || statementTables(sql).length),
  });

  /** 取這次動作要處理的範圍：選取 > 游標所在語句 > 整份文件。直接問編輯器而不是讀 editorSel——
   *  後者只有文字沒有位移，而且是 React state，按下選單當下可能還落後一個 render。 */
  const aiTarget = (): AiTarget | null => {
    const ed = editorRef.current;
    if (!ed) return null;
    const doc = ed.getDoc();
    const sel = ed.getSelection();
    return resolveAiTarget(doc, sel ? { from: sel.from, to: sel.to } : null, ed.getCursor());
  };

  const scopeLabel = (target: AiTarget): string =>
    target.scope === "selection" ? t("選取範圍") : target.scope === "statement" ? t("游標所在語句") : t("整個編輯器");

  const openAiEdit = (title: string, target: AiTarget, prompt: string) => {
    setAiEdit({ title, target, baseDoc: editorRef.current?.getDoc() ?? "", prompt });
  };

  /**
   * 跑一個 AI 動作。散文類（解釋 / 白話計畫）丟給右側助手面板；改寫類（其餘）走差異預覽。
   * 兩者共用同一套「取範圍 → 抓結構 → 組 prompt」，差別只在結果送去哪裡。
   */
  const runAiAction = async (id: AiActionId, opts?: { targetKind?: DbKind; instruction?: string }) => {
    if (!activeId || !kind || aiBusy) return;
    const target = aiTarget();
    const uiLang = useLang.getState().lang;

    // 測試資料不是「改寫某段 SQL」，走自己的輸入流程（選表 + 筆數）。
    if (id === "testdata") {
      const picked = useStore.getState().selectedNode;
      const table = picked?.type === "table" ? picked.table : statementTables(target?.text ?? sql)[0]?.table;
      if (!table) { toast.info(t("請先選取一張資料表")); return; }
      const ans = await uiPrompt(t("要產生幾列測試資料？"), { title: t("產生測試資料"), defaultValue: "20" });
      if (ans == null) return;
      const rows = Math.max(1, Math.min(Number(ans) || 20, MAX_TESTDATA_ROWS));
      setAiBusy(true);
      try {
        const columns = await api.tableColumns(activeId, schemaTargetDb, table);
        const prompt = buildTestDataPrompt({ kind, db: schemaTargetDb, table, columns, rows, uiLang });
        // 沒有「原文」可比對，就以空字串當原文——差異視圖等於整段都是新增，語意剛好正確。
        openAiEdit(t("產生測試資料：{table}", { table }), { from: 0, to: 0, text: "", scope: "document" }, prompt);
      } catch (e: any) {
        toast.error(e?.message ?? t("組裝 AI 提示失敗"));
      } finally { setAiBusy(false); }
      return;
    }

    if (!target) { toast.info(t("編輯器裡沒有可處理的 SQL")); return; }

    setAiBusy(true);
    try {
      const picked = useStore.getState().selectedNode;
      const schema = await collectSchemaContext(
        activeId, schemaTargetDb, target.text,
        picked?.type === "table" ? picked.table : null,
      );
      const base = { kind, db: schemaTargetDb, sql: target.text, schema, uiLang };
      switch (id) {
        case "explain":
          useAssistant.getState().ask(buildExplainPrompt(base), { send: true });
          break;
        case "explainPlan":
          useAssistant.getState().ask(
            buildExplainPlanPrompt({
              ...base,
              planJson: planRaw,
              planSummary: plan ? planSummary(plan) : null,
              hotNodes: plan ? hotPlanNodes(plan) : [],
            }),
            { send: true },
          );
          break;
        case "optimize":
          openAiEdit(t("最佳化 SQL"), target, buildOptimizePrompt({ ...base, findings, planJson: planRaw }));
          break;
        case "fix": {
          if (!err) { toast.info(t("沒有執行錯誤可修正")); break; }
          // 多語句批次沿用 askAiFixError 的判準：失敗的單句與整批都給，並要求回傳完整批次。
          const full = errSql ?? queryToRun();
          const failed = errStmt && errStmt.trim() && errStmt.trim() !== full.trim() ? errStmt : null;
          // 修正的作用範圍是「送出執行的那一段」而非游標所在句，否則接受後會貼錯地方。
          const fixTarget: AiTarget = failed
            ? { from: 0, to: sql.length, text: sql, scope: "document" }
            : target;
          openAiEdit(t("修正 SQL 錯誤"), fixTarget, buildFixPrompt({ ...base, sql: full, error: err, failedStmt: failed }));
          break;
        }
        case "comment":
          openAiEdit(t("為 SQL 加上註解"), target, buildCommentPrompt(base));
          break;
        case "convert": {
          const to = opts?.targetKind;
          if (!to) break;
          openAiEdit(t("轉換為 {label}", { label: KIND_META[to].label }), target, buildConvertPrompt({ ...base, target: to }));
          break;
        }
        case "inline": {
          if (!opts?.instruction) break;
          openAiEdit(t("依指示修改"), target, buildInlineEditPrompt({ ...base, instruction: opts.instruction }));
          break;
        }
      }
    } catch (e: any) {
      toast.error(e?.message ?? t("組裝 AI 提示失敗"));
    } finally {
      setAiBusy(false);
    }
  };

  /** Ctrl+I：先問「要怎麼改」，拿到指示才組 prompt。 */
  const openAiInline = () => {
    const target = aiTarget();
    if (!target) { toast.info(t("編輯器裡沒有可處理的 SQL")); return; }
    const c = editorRef.current?.coordsAt(target.from) ?? null;
    setAiInline({ anchor: c ? { left: c.left, top: c.top } : null, target });
  };

  /** 接受差異：就地替換那段文字（走 CodeMirror 的 dispatch，因此 Ctrl+Z 可復原）。 */
  const acceptAiEdit = (finalSql: string) => {
    const s = aiEdit;
    if (!s) return;
    const ok = editorRef.current?.replaceRange(s.target.from, s.target.to, finalSql);
    setAiEdit(null);
    if (ok) toast.success(t("已套用 AI 修改（Ctrl+Z 可復原）"));
    else toast.error(t("套用失敗，請改用「在新分頁開啟」"));
  };

  // 把出錯的 SQL + 錯誤訊息帶進 AI 助手，請它分析原因並給出修正後的 SQL（一鍵自動送出）。
  const askAiFixError = () => {
    if (!err) return;
    const dialect = kind === "external" ? t("MySQL（透過 External gateway）") : (kind ?? "SQL");
    const full = errSql ?? queryToRun();
    // 多語句批次：errStmt 為失敗的那一條，與整批不同 → 同時給「失敗單句」與「完整批次」，
    // 讓 AI 不必自己數第幾條，並要求回傳完整批次以利一鍵貼回（不丟失其他正確語句）。
    const multi = !!errStmt && errStmt.trim() !== "" && errStmt.trim() !== full.trim();
    const sqlSection = multi
      ? t("這是多語句批次，失敗的是其中這一條（請回傳修正後的【完整批次】，保留其他正確語句）：\n") +
        t("```sql\n{errStmt}\n```\n\n完整批次：\n```sql\n{full}\n```\n\n", { errStmt, full })
      : `SQL：\n\`\`\`sql\n${full}\n\`\`\`\n\n`;
    const prompt =
      t("以下 SQL 在 db-kit 執行時發生錯誤。請幫我：①用中文簡述錯誤原因；") +
      t("②給出修正後、可直接執行的 SQL（放進 ```sql 程式碼區塊，方便我一鍵貼回編輯器）。\n\n") +
      t("資料庫類型：{dialect}\n\n", { dialect }) +
      sqlSection +
      t("錯誤訊息：\n```\n{err}\n```", { err });
    useAssistant.getState().ask(prompt, { send: true });
  };

  if (!activeId) {
    return (
      <div className="flex-1 flex items-center justify-center text-fg/25 text-sm">
        {t("請先選取一個已連線的連線。")}
      </div>
    );
  }

  const rowsInfo =
    resultSets.length > 1
      ? t("{length} 個結果集 · 共 {toLocaleString} 列", { length: resultSets.length, toLocaleString: resultSets.reduce((n, s) => n + s.res.rows.length, 0).toLocaleString() })
      : result &&
        (result.columns.length > 0
          ? t("{length} 列", { length: result.rows.length })
          : t("影響 {rows_affected} 列", { rows_affected: result.rows_affected }));

  // 連線選擇器清單：已連線的連線（含目前 activeId，即使尚未在 connectedIds 也保留，避免下拉空白）。
  const runnableConns = connections.filter((c) => connectedIds.has(c.id) || c.id === activeId);

  return (
    // min-h-0：column flex item 預設 min-height:auto 不會小於內容高，結果列一多整個面板
    // 會撐破視窗（畫過狀態列）；鎖住後高度交給內層「結果」容器的 overflow-auto 捲動。
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      <div className="shrink-0">
        {/* flex-wrap：面板被側欄 / AI 助手夾窄時整列換行，而不是把左側的連線 / 資料庫壓扁。
            items-start（非 items-center）：右側工具列真的換成多列時，左側「查詢 / 連線 / 資料庫」
            要對齊第一列 —— items-center 會把它垂直置中到多列正中間，看起來像散落在按鈕堆裡。 */}
        <div ref={rowRef} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-3 py-1.5 bg-bar">
          {/* 本組每顆都是 shrink-0（連線 / 資料庫下拉縮到看不出連哪台就沒意義了），min-content ~500px：
              沒有 flex-wrap 時面板再窄下去就直接裁掉尾端的資料庫下拉與快取徽章 —— 看不到也點不到。
              與右組同一原則（絕不裁掉控制項），寬度不足時換行而非切掉。 */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            {/* 面板夠寬才留這個標題字：窄面板時它只是佔掉 ~38px，而分頁列上本來就寫著「查詢」。
                判準用 rowNarrow（外層列寬）而非 dense（barTier）—— 見 rowNarrow 的註解。 */}
            {!rowNarrow && <span className="text-xs text-fg/40 shrink-0">{t("查詢")}</span>}
            {runnableConns.length > 0 && (
              // 寬度下限給在「外層」：Select 的 className 是套在 <select> 上（w-full），
              // 真正被 flex 壓扁的是它的 relative 包層 —— 只寫 max-w 擋不住縮到看不出連哪台。
              <div className="min-w-[8rem] max-w-[13rem] shrink-0">
                <Select
                  selectSize="sm"
                  value={activeId ?? ""}
                  onChange={(e) => useStore.getState().setActive(e.target.value)}
                  title={t("目前連線：{name} · Ctrl+Shift+N 新增連線", { name: connections.find((c) => c.id === activeId)?.name ?? "—" })}
                  className="text-xs"
                >
                  {runnableConns.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
            )}
            {activeReadonly && (
              <span className="text-[10px] px-1 rounded bg-amber-400/20 text-amber-300/90 shrink-0" title={t("此連線為唯讀模式：擋寫入 / DDL")}>{t("唯讀")}</span>
            )}
            {supportsDbSelect && (
              <SearchableSelect
                className="min-w-[8rem] max-w-[13rem] shrink-0"
                value={queryDb}
                options={[
                  { value: "", label: kind === "postgres" ? t("（預設 schema）") : t("（預設資料庫）") },
                  // 確保目前選取值即使尚未載入清單 / 已不在清單也仍顯示
                  ...(queryDb && !dbList.includes(queryDb) ? [{ value: queryDb, label: queryDb }] : []),
                  ...dbList.map((d) => ({ value: d, label: d })),
                ]}
                onChange={changeQueryDb}
                ariaLabel={t("目前資料庫")}
                title={t("目前資料庫：{db}（查詢會以 USE / search_path 限定到所選資料庫）", { db: queryDb || (kind === "postgres" ? t("（預設 schema）") : t("（預設資料庫）")) })}
                searchPlaceholder={t("搜尋資料庫…")}
                emptyText={t("找不到符合的資料庫")}
              />
            )}
            {supportsDbSelect && dbList.length > 1 && (
              // 跨庫：勾選的庫會先把結構載進來，`other_db.` 開檔即補。沒勾也能用——
              // 打 `other_db.` 當下會按需載入；這裡只是省掉第一次的等待。
              <div className="relative shrink-0">
                <button type="button" onClick={() => setShowExtraDbs((s) => !s)}
                  title={t("跨庫結構：預先載入其他資料庫的表 / 欄，讓 `其他庫.表` 也能自動完成（查詢用限定名跨庫，不必切換目前資料庫）")}
                  aria-pressed={extraDbs.length > 0}
                  className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 ${
                    extraDbs.length > 0 ? "text-accent" : "text-fg/70"}`}>
                  <Icon icon={Layers} size={13} />
                  {!rowNarrow && t("跨庫")}{extraDbs.length > 0 ? `（${extraDbs.length}）` : ""}
                </button>
                {showExtraDbs && (
                  <>
                    <div className="fixed inset-0 z-[89]" onClick={() => setShowExtraDbs(false)} />
                    <div className="absolute left-0 mt-1 z-[90] w-[260px] max-h-[340px] overflow-auto bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1">
                      <div className="px-3 py-1 text-[11px] text-fg/40 border-b border-fg/10">
                        {t("跨庫結構（同一連線）")}
                      </div>
                      {dbList.filter((d) => d !== schemaState.database).map((d) => (
                        <label key={d} className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-fg/10 cursor-pointer">
                          <input type="checkbox" checked={extraDbs.includes(d)} onChange={() => toggleExtraDb(d)} />
                          <span className="truncate text-fg/80">{d}</span>
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            <SchemaCacheBadge state={schemaState} />
          </div>
          {/* 保留 flex-wrap：barTier 靠「子元素有沒有換行」量測（見上方 measure），
              放不下時先降階，降到底仍放不下才真的換行 —— 絕不裁掉按鈕。

              min-w-[15rem] 而非 min-w-0：左側那組（查詢標籤 / 連線 / 資料庫 / 跨庫 / 快取徽章）
              每顆都是 shrink-0，min-content 就吃掉 ~450px。本組若允許縮到 0，外層永遠不會換行，
              而是把整組壓成一條窄縫 —— 於是每顆鈕各佔一列，疊成五六列的高塔（降到 folded 也救不回：
              能折進「更多」的只有 4 顆無下拉的鈕）。給下限後，寬度不足時改由「外層」把本組整組
              換到下一列，拿到整排寬度、乾淨的兩列版面。 */}
          <div ref={tbRef} className="flex-1 min-w-[15rem] flex flex-wrap justify-end items-center gap-x-1 gap-y-1 [&>*]:shrink-0 [&_button]:whitespace-nowrap">
            <button type="button" onClick={openNodeScopedQueryTab}
              title={t("開新查詢分頁：依目前選取的連線 / 資料庫 / 資料表帶入範圍 · Ctrl+N")}
              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70">
              <Icon icon={FilePlus2} size={13} />{!dense && t("新查詢")}
            </button>
            <div className="w-px self-stretch my-1 bg-fg/10" />
            <div className="relative">
              <button type="button" onClick={() => setShowHistory((s) => !s)}
                disabled={history.length === 0}
                title={t("查詢歷史")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-30">
                <Icon icon={History} size={13} />{dense ? (history.length ? String(history.length) : "") : `${t("歷史")}${history.length ? `（${history.length}）` : ""}`}
              </button>
              {showHistory && history.length > 0 && (
                <>
                  <div className="fixed inset-0 z-[89]" onClick={() => setShowHistory(false)} />
                  <div className="absolute right-0 mt-1 z-[90] w-[460px] max-h-[360px] overflow-auto bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1">
                    <div className="flex items-center justify-between gap-2 px-3 py-1 text-[11px] text-fg/40 border-b border-fg/10">
                      <span className="shrink-0">{t("最近查詢")}</span>
                      <input
                        autoFocus
                        value={historyFilter}
                        onChange={(e) => setHistoryFilter(e.target.value)}
                        placeholder={t("輸入以過濾…")}
                        className="flex-1 min-w-0 bg-inset border border-fg/10 rounded px-2 py-0.5 text-xs text-fg/80 outline-none focus:border-accent/60"
                      />
                      <button type="button"
                        onClick={() => { setHistory([]); try { localStorage.removeItem(QUERY_HISTORY_KEY); } catch {} setShowHistory(false); }}
                        className="hover:text-fg/80 shrink-0">{t("清除")}</button>
                    </div>
                    {history
                      .filter((h) => !historyFilter.trim() || h.sql.toLowerCase().includes(historyFilter.trim().toLowerCase()))
                      .map((h, i) => (
                        <button key={i} type="button"
                          onClick={() => { persistSql(h.sql); setShowHistory(false); }}
                          title={h.sql}
                          className="flex w-full items-baseline gap-2 text-left px-3 py-1.5 text-xs hover:bg-fg/10">
                          <span className="mono text-fg/70 truncate flex-1">{h.sql}</span>
                          {h.connName && <span className="text-fg/35 shrink-0 max-w-[90px] truncate">{h.connName}</span>}
                          <span className="text-fg/30 shrink-0 tabular-nums">{fmtRelativeTime(h.at)}</span>
                        </button>
                      ))}
                  </div>
                </>
              )}
            </div>
            {/* 收藏＝分裂式控制項：左半星星一鍵存 / 取消存（不跳對話框），右半箭頭開收藏清單。
                定位（relative）與圓角裁切（overflow-hidden）必須分兩層：兩者放同一個 div 時，
                overflow-hidden 會連同下拉面板一起裁掉，清單被壓成按鈕大小的一條縫（issue #2）。 */}
            <div className="relative inline-flex items-stretch">
              <div className="inline-flex items-stretch rounded border border-fg/15 overflow-hidden">
                <button type="button" onClick={toggleSaveCurrent} disabled={!sql.trim()}
                  title={savedEntry
                    ? t("已收藏為「{name}」——點擊取消收藏（改名 / 分組請用右側清單）", { name: savedEntry.name })
                    : t("一鍵收藏目前查詢（名稱自動命名，可事後改名）")}
                  aria-pressed={!!savedEntry}
                  className={`inline-flex items-center gap-1 text-xs px-2 py-1 hover:bg-fg/10 disabled:opacity-40 ${
                    savedEntry ? "text-amber-300" : "text-fg/70"}`}>
                  <Icon icon={Star} size={13} className={savedEntry ? "fill-current" : ""} />
                  {/* 未收藏用「加入收藏」而非「收藏」：後者的英文與「已收藏」同為 Saved，
                      英文介面下星星的兩個狀態會長得一模一樣，看不出按下去會發生什麼。 */}
                  {!dense && (savedEntry ? t("已收藏") : t("加入收藏"))}
                </button>
                <button type="button" onClick={() => setShowSaved((s) => !s)}
                  title={t("收藏的查詢")} aria-label={t("收藏的查詢")}
                  className="inline-flex items-center px-1 border-l border-fg/15 text-xs text-fg/50 hover:bg-fg/10 hover:text-fg/80">
                  <Icon icon={ChevronDown} size={12} />
                  {saved.length ? <span className="pr-0.5 tabular-nums">{saved.length}</span> : null}
                </button>
              </div>
              {showSaved && (
                <>
                  <div className="fixed inset-0 z-[89]" onClick={() => setShowSaved(false)} />
                  <div className="absolute right-0 mt-1 z-[90] w-[420px] max-h-[320px] overflow-auto bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1">
                    <div className="flex items-center justify-between px-3 py-1 text-[11px] text-fg/40 border-b border-fg/10">
                      <span>{t("收藏的查詢")}</span>
                      <button type="button" onClick={() => { setShowSaved(false); useStore.getState().openSavedManager(); }}
                        className="inline-flex items-center gap-1 text-accent hover:underline">
                        <Icon icon={Cog} size={11} />{t("管理 / 匯入匯出")}
                      </button>
                    </div>
                    {saved.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-fg/40">{t("尚無收藏。按左側星星即可一鍵收藏目前查詢，或按上方「管理」匯入。")}</div>
                    ) : (() => {
                      // 依 group 分組顯示（未分組置底、組內依名稱排序）。
                      const gmap = new Map<string, SavedQuery[]>();
                      for (const q of saved) {
                        const g = q.group?.trim() || "";
                        if (!gmap.has(g)) gmap.set(g, []);
                        gmap.get(g)!.push(q);
                      }
                      const named = [...gmap.keys()].filter((g) => g).sort((a, b) => a.localeCompare(b));
                      const order = gmap.has("") ? [...named, ""] : named;
                      const showHeaders = named.length > 0;
                      const rowOf = (q: SavedQuery) => (
                        <div key={q.name} className="group flex items-center hover:bg-fg/10">
                          <button type="button"
                            onClick={() => { persistSql(q.sql); setShowSaved(false); }}
                            title={q.sql}
                            className="flex-1 inline-flex items-center gap-1.5 text-left px-3 py-1.5 text-xs truncate">
                            <Icon icon={Star} size={12} className="text-amber-300 shrink-0" /><span className="truncate">{q.name}</span>
                          </button>
                          <button type="button" onClick={() => { setShowSaved(false); useStore.getState().openSavedManager({ editName: q.name }); }} title={t("編輯")} aria-label={t("編輯")}
                            className="px-1.5 text-fg/30 hover:text-fg/80"><Icon icon={Pencil} size={13} /></button>
                          <button type="button" onClick={() => deleteSaved(q.name)} title={t("刪除收藏")} aria-label={t("刪除收藏")}
                            className="px-2 text-fg/30 hover:text-red-400"><Icon icon={X} size={13} /></button>
                        </div>
                      );
                      return order.map((g) => (
                        <div key={g || "__ungrouped__"}>
                          {showHeaders && (
                            <div className="px-3 pt-1.5 pb-0.5 text-[10px] uppercase tracking-wide text-fg/35">{g || t("（未分組）")}</div>
                          )}
                          {gmap.get(g)!.slice().sort((a, b) => a.name.localeCompare(b.name)).map(rowOf)}
                        </div>
                      ));
                    })()}
                  </div>
                </>
              )}
            </div>
            {supportsSqlEditor && <div className="w-px self-stretch my-1 bg-fg/10" />}
            {supportsSqlEditor && (
              <div className="relative">
                <button type="button" onClick={() => setShowSnippets((s) => !s)}
                  title={t("SQL 片段：插入常用骨架（編輯器內輸入片段名亦可自動完成展開）")}
                  className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70">
                  <Icon icon={FileCode2} size={13} />{!dense && t("片段")}
                </button>
                {showSnippets && (
                  <>
                    <div className="fixed inset-0 z-[89]" onClick={() => setShowSnippets(false)} />
                    <div className="absolute right-0 mt-1 z-[90] w-[460px] max-h-[360px] overflow-auto bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1">
                      <div className="flex items-center justify-between px-3 py-1 text-[11px] text-fg/40 border-b border-fg/10">
                        <span>{t("SQL 片段（點擊插入游標處）")}</span>
                        <button type="button" onClick={saveAsSnippet} className="inline-flex items-center gap-1 text-accent hover:underline">
                          <Icon icon={Plus} size={11} />{t("從選取 / 目前 SQL 新增")}
                        </button>
                      </div>
                      {snippets.map((s) => (
                        <div key={s.name} className="group flex items-start hover:bg-fg/10">
                          <button type="button" onClick={() => insertSnippet(snippetBodyForKind(kind ?? "mysql", s.body))} title={s.body}
                            className="flex-1 text-left px-3 py-1.5 min-w-0">
                            <div className="flex items-center gap-1.5 text-xs">
                              <Icon icon={FileCode2} size={12} className="text-sky-300 shrink-0" />
                              <span className="mono truncate">{s.name}</span>
                              {s.desc && <span className="text-fg/40 truncate">— {t(s.desc)}</span>}
                              {s.builtin && <span className="ml-auto text-[9px] text-fg/30 px-1 rounded bg-fg/10 shrink-0">{t("內建")}</span>}
                            </div>
                          </button>
                          {!s.builtin && (
                            <button type="button" onClick={() => deleteSnippet(s.name)} title={t("刪除片段")} aria-label={t("刪除片段")}
                              className="px-2 py-1.5 text-fg/30 hover:text-red-400"><Icon icon={X} size={13} /></button>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {/* 以下四顆沒有自己的下拉面板，寬度不足時（folded）整顆折進「更多」選單。 */}
            {supportsExplain && !folded && (
              <button type="button" onClick={() => setBuilderOpen(true)} disabled={running}
                title={t("視覺化查詢建構器：勾選表 / 欄、視覺化 JOIN、條件 / 排序 / 聚合，產生 SELECT 並帶入編輯器")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-40">
                <Icon icon={Blocks} size={13} />{!dense && t("建構器")}
              </button>
            )}
            {supportsNlQuery && !folded && (
              <button type="button" onClick={() => setNlOpen((v) => !v)}
                title={t("用自然語言生成查詢語句（本機 Claude / Codex CLI） · Ctrl+Shift+A")}
                className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded border transition-colors ${
                  nlOpen ? "border-accent/50 bg-accent/12 text-accent" : "border-fg/15 hover:bg-fg/10 text-fg/70"}`}>
                <Icon icon={Sparkles} size={13} />{!dense && t("AI 生成")}
              </button>
            )}
            {supportsSqlEditor && !folded && (
              <button type="button" onClick={(e) => setAiMenu({ x: e.currentTarget.getBoundingClientRect().left, y: e.currentTarget.getBoundingClientRect().bottom + 4 })}
                disabled={aiBusy}
                title={t("對選取段 / 游標所在語句執行 AI 動作：解釋、最佳化、修正、加註解、轉方言… · Ctrl+Shift+E")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-40">
                <Icon icon={Wand2} size={13} />{!dense && t("AI 動作")}
                <Icon icon={ChevronDown} size={11} className="text-fg/35" />
              </button>
            )}
            {kind === "elastic" && kibanaUrl && !folded && (
              <button type="button" onClick={copyKibanaLink} disabled={kibanaBusy || !sql.trim()}
                title={t("把目前查詢轉成 Kibana Discover 連結並複製")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-40">
                <Icon icon={kibanaBusy ? Loader2 : ExternalLink} size={13} className={kibanaBusy ? "animate-spin" : ""} />
                {!dense && t("Kibana 連結")}
              </button>
            )}
            {supportsSqlEditor && !folded && (
              <button type="button" onClick={() => persistSql(formatSql(sql))} disabled={running || !sql.trim()}
                title={t("格式化 SQL：主要子句換行（僅調整字面值外空白，不改語意） · Ctrl+Shift+F")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-40">
                <Icon icon={Wand2} size={13} />{!dense && t("格式化")}
              </button>
            )}
            <div className="w-px self-stretch my-1 bg-fg/10" />
            <div className="relative">
              <button type="button" onClick={() => setShowMore((s) => !s)}
                title={t("更多工具：檔案 / 收藏 / SQL 轉換 / 執行計畫")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70">
                <Icon icon={MoreHorizontal} size={13} />{t("更多")}
              </button>
              {showMore && (
                <>
                  <div className="fixed inset-0 z-[89]" onClick={() => setShowMore(false)} />
                  <div className="absolute right-0 mt-1 z-[90] w-56 bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1">
                    {/* 寬度不足而被折進來的主列按鈕：放最上面，因為它們本來就該在一眼可見處。 */}
                    {folded && (
                      <>
                        <div className="px-3 py-1 text-[11px] text-fg/40">{t("工具")}</div>
                        {supportsExplain && (
                          <button type="button" onClick={() => { setShowMore(false); setBuilderOpen(true); }} disabled={running}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                            <Icon icon={Blocks} size={13} className="text-fg/45" />{t("建構器")}
                          </button>
                        )}
                        {supportsNlQuery && (
                          <button type="button" onClick={() => { setShowMore(false); setNlOpen((v) => !v); }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10">
                            <Icon icon={Sparkles} size={13} className="text-fg/45" />{t("AI 生成")}
                            <span className="ml-auto text-[10px] text-fg/30">Ctrl+Shift+A</span>
                          </button>
                        )}
                        {kind === "elastic" && kibanaUrl && (
                          <button type="button" onClick={() => { setShowMore(false); copyKibanaLink(); }} disabled={kibanaBusy || !sql.trim()}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                            <Icon icon={ExternalLink} size={13} className="text-fg/45" />{t("Kibana 連結")}
                          </button>
                        )}
                        {supportsSqlEditor && (
                          <button type="button" onClick={() => { setShowMore(false); persistSql(formatSql(sql)); }} disabled={running || !sql.trim()}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                            <Icon icon={Wand2} size={13} className="text-fg/45" />{t("格式化")}
                            <span className="ml-auto text-[10px] text-fg/30">Ctrl+Shift+F</span>
                          </button>
                        )}
                        <div className="mt-1 border-t border-fg/10" />
                      </>
                    )}
                    <div className="px-3 py-1 text-[11px] text-fg/40">{t("檔案 / 收藏")}</div>
                    <button type="button" onClick={() => { setShowMore(false); openSqlFile(); }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10">
                      <Icon icon={FolderOpen} size={13} className="text-fg/45" />{t("開啟 .sql 檔…")}
                    </button>
                    <button type="button" onClick={() => { setShowMore(false); saveSqlFile(); }} disabled={!sql.trim()}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                      <Icon icon={Save} size={13} className="text-fg/45" />{t("另存為 .sql 檔…")}
                    </button>
                    <button type="button" onClick={() => { setShowMore(false); saveCurrentQuery(); }} disabled={!sql.trim()}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                      <Icon icon={Star} size={13} className="text-fg/45" />{t("收藏目前查詢（可命名 / 分組）…")}
                    </button>
                    <button type="button" onClick={() => { setShowMore(false); useStore.getState().openSavedManager(); }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10">
                      <Icon icon={Cog} size={13} className="text-fg/45" />{t("管理收藏 / 匯入匯出…")}
                    </button>
                    {supportsSqlEditor && (
                      <>
                        <div className="px-3 py-1 mt-1 text-[11px] text-fg/40 border-t border-fg/10">{t("SQL 轉換")}</div>
                        <button type="button" onClick={() => { setShowMore(false); persistSql(minifySql(sql)); }} disabled={!sql.trim()}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                          <Icon icon={FileText} size={13} className="text-fg/45" />{t("壓縮成單行")}
                        </button>
                        <button type="button" onClick={() => { setShowMore(false); persistSql(transformKeywordCase(sql, true)); }} disabled={!sql.trim()}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                          <span className="w-[13px] text-center text-fg/45 font-bold text-[10px]">AB</span>{t("關鍵字轉大寫")}
                        </button>
                        <button type="button" onClick={() => { setShowMore(false); persistSql(transformKeywordCase(sql, false)); }} disabled={!sql.trim()}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                          <span className="w-[13px] text-center text-fg/45 font-bold text-[10px]">ab</span>{t("關鍵字轉小寫")}
                        </button>
                      </>
                    )}
                    {(supportsExplain || supportsVisualExplain || supportsMongoExplain) && (
                      <div className="px-3 py-1 mt-1 text-[11px] text-fg/40 border-t border-fg/10">{t("執行計畫")}</div>
                    )}
                    {supportsExplain && (
                      <button type="button" onClick={() => { setShowMore(false); execute("analyze"); }} disabled={running}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                        <Icon icon={FlaskConical} size={13} className="text-fg/45" />{t("分析（EXPLAIN 表格）")}
                      </button>
                    )}
                    {supportsVisualExplain && (
                      <button type="button" onClick={() => { setShowMore(false); runVisualExplain(); }} disabled={running}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                        <Icon icon={GitBranch} size={13} className="text-fg/45" />{t("視覺化解釋")}
                      </button>
                    )}
                    {supportsSqlEditor && (
                      <>
                        <div className="px-3 py-1 mt-1 text-[11px] text-fg/40 border-t border-fg/10">{t("審查")}</div>
                        <button type="button" onClick={() => { setShowMore(false); setBottomTab("review"); }}
                          title={t("規則引擎的靜態審查（不執行查詢、離線可用）")}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10">
                          <Icon icon={ScanSearch} size={13} className="text-fg/45" />{t("靜態審查結果")}
                          {findings.length > 0 && (
                            <span className={`ml-auto text-[10px] ${findingErrors > 0 ? "text-red-400" : "text-amber-400"}`}>
                              {findings.length}
                            </span>
                          )}
                        </button>
                        {supportsReviewRun(kind) && (
                          <button type="button" onClick={() => { setShowMore(false); void openDmlPreview(); }} disabled={running || !sql.trim()}
                            data-testid="dml-preview-open"
                            title={t("把 UPDATE / DELETE / INSERT 改成唯讀 SELECT，先看會改到哪些列（不執行、不送 AI；有選取時只處理選取段）")}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                            <Icon icon={Eye} size={13} className="text-fg/45" />{t("預覽影響列…")}
                          </button>
                        )}
                        <button type="button" onClick={() => { setShowMore(false); askAiReview(); }} disabled={!sql.trim()}
                          title={t("用選定的 DBA 人設審查這段 SQL（可多位會審；DBA 會自己查資料庫驗證）")}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                          <Icon icon={Sparkles} size={13} className="text-fg/45" />{t("DBA 審查")}
                        </button>
                      </>
                    )}
                    {supportsStress && (
                      <>
                        <div className="px-3 py-1 mt-1 text-[11px] text-fg/40 border-t border-fg/10">{t("效能")}</div>
                        <button type="button" onClick={() => { setShowMore(false); setStressOpen(true); }} disabled={running || !sql.trim()}
                          title={t("以多執行緒重複執行這段語句，量測 TPS 與延遲分佈（會真的打目標資料庫）")}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                          <Icon icon={Gauge} size={13} className="text-fg/45" />{t("壓力測試…")}
                        </button>
                      </>
                    )}
                    {supportsMongoExplain && (
                      <>
                        {/* 詳細度：executionStats 會「實際執行」查詢（昂貴管線改選 queryPlanner）。 */}
                        <div className="flex items-center gap-2 px-3 py-1.5 text-xs" onClick={(e) => e.stopPropagation()}>
                          <span className="text-fg/45 shrink-0">{t("詳細度")}</span>
                          <select value={mongoVerbosity}
                            onChange={(e) => setMongoVerbosity(e.target.value as typeof mongoVerbosity)}
                            title={t("executionStats / allPlansExecution 會實際執行查詢；queryPlanner 只做計畫（便宜）")}
                            className="flex-1 min-w-0 bg-inset border border-fg/10 rounded px-1 py-0.5 text-xs outline-none cursor-pointer">
                            <option value="executionStats">{t("executionStats（實際執行）")}</option>
                            <option value="queryPlanner">{t("queryPlanner（僅計畫）")}</option>
                            <option value="allPlansExecution">{t("allPlansExecution（所有候選）")}</option>
                          </select>
                        </div>
                        <button type="button" onClick={() => { setShowMore(false); runMongoExplain(); }} disabled={running}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-left text-fg/75 hover:bg-fg/10 disabled:opacity-40">
                          <Icon icon={GitBranch} size={13} className="text-fg/45" />{t("執行計畫（explain）")}
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
            {paramCount > 0 && (
              <span className="text-[11px] text-sky-300/80 px-1" title={t("偵測到查詢參數（:name、${name}、#{name}，PostgreSQL 以外也認 ?）；執行時會逐一提示輸入並安全代入")}>
                ⟨{paramCount} {t("參數⟩")}
              </span>
            )}
            {supportsReviewRun(kind) && !running && (
              // 不收進「更多」選單：寫入前的安全網要跟「執行」並排，才會在按下執行前被看見。
              <button type="button" onClick={() => void openReviewRun()} data-testid="review-run-open"
                title={t("審查並執行：AI 審查、逐句備份前後像並產生回滾腳本後才執行（有選取時只處理選取段）")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 text-fg/80 hover:bg-fg/10">
                <Icon icon={ShieldCheck} size={13} className="text-emerald-400/90" />
                {!dense && t("審查並執行")}
              </button>
            )}
            {!supportsQueryEditor ? null : running ? (
              <button type="button"
                // 執行中變紅色「停止」：送伺服器端取消（MySQL KILL QUERY / PG pg_cancel_backend）
                // 並立刻結束本端等待；多語句批次於語句邊界中止、已完成的結果保留。Esc 同效。
                onClick={stopRun}
                title={t("取消伺服器端執行中的查詢並結束等待，已完成的結果保留 · Esc")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-red-600/80 hover:bg-red-600">
                <Icon icon={Square} size={13} />
                {t("停止")}{runProgress ? t("（第 {done}/{total} 條）", { done: runProgress.done + 1, total: runProgress.total }) : ""}
              </button>
            ) : (
              <button type="button"
                // SQL 編輯器：綠鈕對齊 F6——有選取只跑選取段，否則整段全跑；
                // 只跑「游標所在語句」請按 Ctrl+Enter。
                // 非 SQL（mongo / redis textarea）維持單一指令直接執行。
                // 編輯器 lazy chunk 尚未掛載（editorRef 為 null）時退回 execute("run") 整段執行，避免點擊靜默無效。
                onClick={() => supportsSqlEditor && editorRef.current ? editorRef.current.submit(true) : execute("run")}
                title={t("執行整段；有選取時只跑選取段（游標所在語句請按 Ctrl+Enter） · F6")}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-green-600/80 hover:bg-green-600 disabled:opacity-50">
                <Icon icon={Play} size={13} />
                {t("執行 (F6)")}
              </button>
            )}
          </div>
        </div>
        {supportsNlQuery && nlOpen && (
          <Suspense fallback={null}>
            <NlQueryBar
              open={nlOpen}
              onClose={() => setNlOpen(false)}
              lang={nlLang}
              buildPrompt={buildNlPrompt}
              onApply={applyNlStatement}
              lastError={err ? { message: err, sql: errStmt ?? errSql ?? sql } : null}
            />
          </Suspense>
        )}
        {supportsSqlEditor ? (
          // SQL（mysql/postgres/sqlite/mssql/oracle/external gateway）：CodeMirror 編輯器 — 語法高亮 +
          // 行號 + 即時檢查 + 表/欄自動完成；F6 整段、Ctrl+Enter 游標所在語句或選取段、Ctrl+/ 註解、Tab 縮排。
          <div style={{ height: editor.size }} className="overflow-hidden bg-app border-t border-fg/10">
            <Suspense fallback={<div className="h-full w-full bg-well/50 animate-pulse" />}>
              <SqlEditor
                ref={editorRef}
                value={sql}
                onChange={persistSql}
                kind={kind!}
                schema={schema}
                cross={crossDb}
                snippets={editorSnippets}
                loadRelations={loadRelations}
                onSubmit={onEditorSubmit}
                onSelectionChange={setEditorSel}
                onContextMenu={(p) => setAiMenu(p)}
                onAiCommand={(cmd) => (cmd === "inline" ? openAiInline() : setAiPickOpen(true))}
                autoFocus
                placeholder={t("SQL 查詢（F6 整段、Ctrl+Enter 執行游標所在語句／選取段；Ctrl+/ 註解、Tab 縮排；右鍵或 Ctrl+Shift+E 開 AI 動作）")}
              />
            </Suspense>
          </div>
        ) : kind === "mongo" ? (
          // Mongo：CodeMirror JSON 編輯器 — 語法高亮 + 即時 JSON lint + DSL 鍵 / $運算子 / 欄位名補全。
          <div style={{ height: editor.size }} className="overflow-hidden bg-app border-t border-fg/10">
            <Suspense fallback={<div className="h-full w-full bg-well/50 animate-pulse" />}>
              <MongoQueryEditor
                ref={mongoEditorRef}
                value={sql}
                onChange={persistSql}
                connId={activeId}
                onSubmit={() => execute("run")}
                autoFocus
                placeholder={t("find：{ \"db\":\"..\", \"collection\":\"..\", \"filter\":{}, \"sort\":{}, \"limit\":200 }　|　聚合：{ …, \"pipeline\":[ { \"$match\":{} } ] }　|　插入：{ …, \"insert\":[ { \"k\":\"v\" } ] }（F6 / Ctrl+Enter 執行）")}
              />
            </Suspense>
          </div>
        ) : kind === "elastic" ? (
          // Elasticsearch：CodeMirror JSON 編輯器 — Query DSL envelope（頂層 "index" + search body）。
          <div style={{ height: editor.size }} className="overflow-hidden bg-app border-t border-fg/10">
            <Suspense fallback={<div className="h-full w-full bg-well/50 animate-pulse" />}>
              <ElasticQueryEditor
                ref={elasticEditorRef}
                value={sql}
                onChange={persistSql}
                connId={activeId}
                onSubmit={() => execute("run")}
                autoFocus
                placeholder={t("查詢：{ \"index\":\"logs-*\", \"query\":{ \"match\":{ \"msg\":\"error\" } }, \"size\":200, \"sort\":[{ \"@timestamp\":\"desc\" }] }　|　計數：{ \"index\":\"..\", \"count\":true, \"query\":{} }（F6 / Ctrl+Enter 執行）")}
              />
            </Suspense>
          </div>
        ) : !supportsQueryEditor ? (
          // Kafka / RabbitMQ：沒有查詢語言，改放導引卡（原本會顯示一個帶 Redis 提示的輸入框，按執行必定報錯）。
          <div style={{ height: editor.size }} className="overflow-auto bg-app border-t border-fg/10">
            <EmptyState
              compact
              icon={kind === "kafka" ? Radio : kind ? kindIcon(kind) : Inbox}
              title={
                kind === "kafka" ? t("Kafka 連線不使用 SQL 查詢")
                : kind === "rabbitmq" ? t("RabbitMQ 連線不使用 SQL 查詢")
                : t("{kind} 連線不使用 SQL 查詢", { kind: kind ? KIND_META[kind].label : "" })
              }
              hint={
                kind === "kafka"
                  ? t("點左側主題可開啟訊息瀏覽器（消費 / 過濾 / 即時追尾 / 發佈）；對主題按右鍵可發佈訊息、改設定、加分割區、清空或刪除；對連線按右鍵有叢集總覽、消費者群組與新增主題。")
                  : kind === "rabbitmq"
                  ? t("點左側佇列可開啟訊息瀏覽；對佇列按右鍵可發布訊息、清空或刪除佇列；對連線按右鍵有總覽與發布訊息。")
                  : kind === "docker"
                  ? t("點左側容器可看資訊、Log、進 Shell；對容器按右鍵可啟停、刪除或建立資料庫連線；對連線按右鍵有總覽（磁碟用量 / 清理）與拉取映像。")
                  : t("點左側項目可開啟詳情；對項目按右鍵有更多動作。")
              }
            />
          </div>
        ) : (
          <textarea
            ref={taRef}
            style={{ height: editor.size }}
            className="block w-full bg-app p-3 outline-none mono text-sm border-t border-fg/10 focus:bg-well"
            value={sql}
            onChange={(e) => persistSql(e.target.value)}
            spellCheck={false}
            placeholder={t("Redis 指令，如 GET key、HGETALL key、SCAN 0（前綴 1: 可指定 DB）")}
            onKeyDown={(e) => {
              if (e.key === "F6" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
                e.preventDefault();
                execute("run");
              } else if (e.key === "Tab") {
                // Tab 插入兩個空格（而非跳離編輯器），符合指令編輯習慣。
                e.preventDefault();
                const ta = e.currentTarget;
                const s = ta.selectionStart;
                const en = ta.selectionEnd;
                const next = sql.slice(0, s) + "  " + sql.slice(en);
                persistSql(next);
                requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = s + 2; });
              }
            }}
          />
        )}
        {/* 狀態列已併入下方分頁列右側 */}
      </div>
      <Splitter axis="y" onPointerDown={editor.onPointerDown} />
      <div className="flex-1 flex flex-col min-h-0">
        {/* 下方分頁列：結果 / 摘要 / 解釋（致敬 Navicat）；右側為執行回饋與複製 / 匯出 */}
        <div className="shrink-0 flex flex-wrap items-center gap-x-1 gap-y-1 px-2 py-0.5 bg-panel border-t border-fg/10 text-[11px]">
          {((["result", "summary",
              ...(supportsVisualExplain || supportsMongoExplain ? (["explain"] as const) : []),
              ...(supportsSqlEditor ? (["review"] as const) : []),
            ]) as ("result" | "summary" | "explain" | "review")[]).map((key) => {
            const label = key === "result" ? t("結果") : key === "summary" ? t("摘要")
              : key === "explain" ? t("解釋") : t("審查");
            return (
              <button key={key} type="button" onClick={() => setBottomTab(key)}
                className={`px-2.5 py-1.5 border-b-2 -mb-px transition-colors ${bottomTab === key ? "border-accent text-fg/90" : "border-transparent text-fg/45 hover:text-fg/70"}`}>
                {label}
                {key === "summary" && summary && summary.errors > 0 && <span className="ml-1 text-red-400">{summary.errors}</span>}
                {key === "explain" && (plan || mongoPlan) && <span className="ml-1 text-emerald-400">●</span>}
                {/* 審查徽章：有 error 級用紅色數字（那是會掃全表 / 笛卡兒積的等級），
                    其餘只用一個小點提示「有東西可看」，避免把建議級的噪音渲染成警報。 */}
                {key === "review" && findingErrors > 0 && <span className="ml-1 text-red-400">{findingErrors}</span>}
                {key === "review" && findingErrors === 0 && findings.length > 0 && <span className="ml-1 text-amber-400">●</span>}
              </button>
            );
          })}
          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-fg/45 pr-1">
            {running && liveMs !== null ? (
              <span className="inline-flex items-center gap-1 text-fg/70" title={t("執行中經過時間")}>
                <Icon icon={Loader2} size={12} className="animate-spin" />
                {runProgress ? t("第 {done}/{total} 條 · ", { done: runProgress.done + 1, total: runProgress.total }) : ""}{fmtElapsed(liveMs)}
              </span>
            ) : elapsed !== null && <span className="inline-flex items-center gap-1" title={t("執行時間")}><Icon icon={Clock} size={12} />{fmtElapsed(elapsed)}</span>}
            {bottomTab === "result" && result?.truncated && (
              <span className="inline-flex items-center gap-1.5 text-amber-400/90"
                title={t("後端已於列數上限截斷（防止大結果集塞爆記憶體；上限可於設定調整；取完整結果請用匯出）")}>
                {t("已截斷於 {n} 列", { n: result.rows.length.toLocaleString() })}
              </span>
            )}
            {bottomTab === "result" && rowsInfo && <span>{rowsInfo}</span>}
            {bottomTab === "result" && result && result.columns.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {resultSets.length > 1 && (
                  <button type="button"
                    onClick={() => document.querySelector(`[data-result-section="${activeIdx}"]`)?.scrollIntoView({ block: "nearest" })}
                    className="text-accent/80 hover:text-accent"
                    title={t("複製 / 匯出 / 問 AI 作用於此結果集（點任一結果格可切換）；點此捲至該格")}>
                    {t("結果")} {activeIdx + 1}
                  </button>
                )}
                {/* 複製 ▾：主鍵直接複製 CSV（最常用），四種格式與「全部結果集」收進下拉，主列不再平鋪四顆。 */}
                <div className="relative">
                  <button type="button" onClick={() => setShowCopyMenu((s) => !s)}
                    title={t("複製目前所見（含排序 / 篩選）")}
                    className="inline-flex items-center gap-1 hover:text-fg/80">
                    <Icon icon={Copy} size={12} />{t("複製")}<Icon icon={ChevronDown} size={11} className="text-fg/40" />
                  </button>
                  {showCopyMenu && (
                    <>
                      <div className="fixed inset-0 z-[89]" onClick={() => setShowCopyMenu(false)} />
                      <div className="absolute right-0 bottom-full mb-1 z-[90] w-52 bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1 text-xs">
                        {([
                          ["CSV", resultToCsv, t("已複製結果 (CSV)")],
                          ["TSV", resultToTsv, t("已複製結果 (TSV)")],
                          ["JSON", resultToJson, t("已複製結果 (JSON)")],
                          ["Markdown", resultToMarkdown, t("已複製結果 (Markdown)")],
                        ] as [string, (r: QueryResult) => string, string][]).map(([label, fn, msg]) => (
                          <button key={label} type="button"
                            onClick={() => { setShowCopyMenu(false); if (exportRes) copyToClipboard(fn(exportRes), msg); }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-fg/75 hover:bg-fg/10">
                            <Icon icon={Copy} size={12} className="text-fg/45" />{t("複製為")} {label}
                          </button>
                        ))}
                        {resultSets.length > 1 && (
                          <button type="button" onClick={() => { setShowCopyMenu(false); copyAllResults(); }}
                            title={t("把全部結果集串成 Markdown 分節複製（## 結果 N + 原 SQL + 表格）")}
                            className="flex w-full items-center gap-2 px-3 py-1.5 mt-1 text-left text-accent/90 hover:bg-fg/10 border-t border-fg/10">
                            <Icon icon={Copy} size={12} className="text-accent/60" />{t("複製全部結果集")}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
                {/* 匯出 ▾：單一結果集時只有一項（點主鍵即開匯出對話框）；多結果集才多一項「全部結果集匯出」。 */}
                <div className="relative">
                  <button type="button"
                    onClick={() => (resultSets.length > 1 ? setShowExportMenu((s) => !s) : exportResult())}
                    title={t("匯出結果")} className="inline-flex items-center gap-1 hover:text-fg/80">
                    <Icon icon={Download} size={12} />{t("匯出")}
                    {resultSets.length > 1 && <Icon icon={ChevronDown} size={11} className="text-fg/40" />}
                  </button>
                  {showExportMenu && (
                    <>
                      <div className="fixed inset-0 z-[89]" onClick={() => setShowExportMenu(false)} />
                      <div className="absolute right-0 bottom-full mb-1 z-[90] w-56 bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1 text-xs">
                        <button type="button" onClick={() => { setShowExportMenu(false); exportResult(); }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-fg/75 hover:bg-fg/10">
                          <Icon icon={Download} size={12} className="text-fg/45" />{t("匯出目前結果…")}
                        </button>
                        <button type="button" onClick={() => { setShowExportMenu(false); exportAllResults(); }}
                          title={t("全部結果集一次匯出：Excel 一格一工作表；CSV/TSV 拆編號多檔；JSON/MD/SQL 單檔分節")}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-accent/90 hover:bg-fg/10">
                          <Icon icon={Download} size={12} className="text-accent/60" />{t("全部結果集匯出…")}
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <button type="button" onClick={askAiResult} title={t("把這份結果帶進 AI 助手分析")} className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"><Icon icon={Sparkles} size={12} />{t("問 AI")}</button>
              </div>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-auto min-h-0">
          {bottomTab === "result" && (
            <>
              {err && (
                <div className="p-3 space-y-2">
                  {(() => {
                    const hint = friendlyDbError(kind, err);
                    return hint ? (
                      <div className="text-amber-300/90 text-sm flex items-start gap-1.5">
                        <Icon icon={Info} size={14} className="mt-0.5 shrink-0" />
                        <span>{hint}</span>
                      </div>
                    ) : null;
                  })()}
                  <div className="text-red-400 text-sm mono whitespace-pre-wrap break-words">{err}</div>
                  <div className="flex items-center gap-2">
                    {supportsSqlEditor && (
                      <button type="button" onClick={() => void runAiAction("fix")} disabled={aiBusy}
                        title={t("請 AI 修正這段 SQL，並以差異比對確認後才套用回編輯器")}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-blue-400/40 text-blue-300 hover:bg-blue-400/10 disabled:opacity-40">
                        <Icon icon={aiBusy ? Loader2 : Wand2} size={13} className={aiBusy ? "animate-spin" : ""} />{t("AI 修正（差異預覽）")}
                      </button>
                    )}
                    <button type="button" onClick={askAiFixError}
                      title={t("把這段 SQL 與錯誤訊息帶進 AI 助手，分析原因並給出修正後的 SQL")}
                      className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-blue-400/40 text-blue-300 hover:bg-blue-400/10">
                      <Icon icon={Sparkles} size={13} />{t("AI 分析修正")}
                    </button>
                    <button type="button" onClick={() => copyToClipboard(err, t("已複製錯誤訊息"))}
                      className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 text-fg/60 hover:bg-fg/5">
                      {t("複製錯誤")}
                    </button>
                    {/* errStmt === 整份內容時不顯示（反白全部沒有定位價值；external 整批送出失敗時 errStmt 恆為整批）。 */}
                    {errStmt && supportsSqlEditor && errStmt.trim() !== sql.trim() && sql.indexOf(errStmt) >= 0 && (
                      <button type="button"
                        onClick={() => {
                          const off = sql.indexOf(errStmt);
                          editorRef.current?.selectRange(off, off + errStmt.length);
                        }}
                        title={t("在編輯器中反白失敗的那條語句")}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-fg/15 text-fg/60 hover:bg-fg/5">
                        {t("定位失敗語句")}
                      </button>
                    )}
                  </div>
                </div>
              )}
              {resultSets.length > 1 ? (
                // 多結果集（SSMS 風格）：逐格堆疊、同時可見、各自捲動（sticky 表頭相對各格生效）。
                // 點 / 聚焦任一格（含表格內部）把它設為「作用中」→ 右上複製 / 匯出 / 問 AI 對其生效。
                // content-visibility:auto：畫面外的格跳過 layout / paint，大批次不卡；
                // 每格渲染列數上限按格數均分（總 DOM 列數有預算），複製 / 匯出仍取全部列。
                <div className="p-2 space-y-2">
                  {resultSets.map((s, i) => {
                    const collapsed = !!collapsedSets[i];
                    return (
                      <section key={`${runSeq}-${i}`} data-result-section={i}
                        onMouseDownCapture={() => setActiveResult(i)}
                        onFocusCapture={() => setActiveResult(i)}
                        className={`rounded-md border overflow-hidden [content-visibility:auto] [contain-intrinsic-size:auto_300px] ${i === activeIdx ? "border-accent/50" : "border-fg/10"}`}>
                        <header onClick={() => setActiveResult(i)} title={s.sql}
                          className="flex items-center gap-2 px-2.5 py-1 bg-bar text-[11px] cursor-pointer select-none border-b border-fg/10">
                          <button type="button" aria-label={collapsed ? t("展開結果") : t("摺疊結果")} title={collapsed ? t("展開") : t("摺疊")}
                            onClick={(e) => { e.stopPropagation(); setCollapsedSets((m) => ({ ...m, [i]: !m[i] })); }}
                            className="shrink-0 text-fg/40 hover:text-fg/80">
                            <Icon icon={ChevronRight} size={12} className={`transition-transform ${collapsed ? "" : "rotate-90"}`} />
                          </button>
                          <span className={`shrink-0 font-medium ${i === activeIdx ? "text-accent" : "text-fg/60"}`}>{t("結果")} {i + 1}</span>
                          <span className="mono text-fg/35 truncate flex-1">{s.sql.replace(/\s+/g, " ").trim().slice(0, 200)}</span>
                          {s.res.truncated && (
                            <span className="shrink-0 text-amber-400/90"
                              title={t("後端已於列數上限截斷（取完整結果請用匯出）")}>
                              {t("已截斷")}
                            </span>
                          )}
                          <span className="text-fg/45 shrink-0">{s.res.rows.length} {t("列 ·")} {fmtElapsed(s.ms)}</span>
                        </header>
                        {/* 摺疊用 display:none 而非卸載：保留該格排序 / 篩選 / 選取狀態 */}
                        <div style={collapsed ? { display: "none" } : undefined} className="max-h-[45vh] overflow-auto">
                          <ResultTable result={s.res}
                            conn={resultConn} writable={!activeReadonly} sql={s.sql}
                            onViewChange={i === activeIdx ? setResultView : undefined} />
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                result && <ResultTable result={result} onViewChange={setResultView}
                  conn={resultConn} writable={!activeReadonly} sql={resultSets[activeIdx]?.sql} />
              )}
              {!result && !err && (
                <EmptyState compact icon={running ? Loader2 : Play}
                  title={running ? t("執行中…") : t("尚無查詢結果")}
                  hint={running ? undefined : t("按 F6 執行整段，或 Ctrl+Enter 執行游標所在語句／選取段。")}
                  className={running ? "[&_svg]:animate-spin" : ""} />
              )}
            </>
          )}
          {bottomTab === "summary" && (
            summary
              ? <RunSummaryView summary={summary} />
              : <EmptyState compact icon={FileText} title={t("尚無執行摘要")} hint={t("執行查詢後，這裡會列出每條語句的結果與耗時。")} />
          )}
          {bottomTab === "explain" && (
            mongoPlan
              ? <MongoExplainPlan model={mongoPlan.model} raw={mongoPlan.raw} />
              : plan
              ? (
                <>
                  {/* 計畫看完接著就是「那要怎麼辦」——把調校入口放在計畫上方，
                      不必再切回工具列去找。 */}
                  <div className="flex items-center gap-1.5 px-3 pt-2">
                    <button type="button" onClick={() => void runAiAction("explainPlan")} disabled={aiBusy}
                      title={t("請 AI 用白話說明這份執行計畫在做什麼、哪一步最貴")}
                      className="ml-auto inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-40">
                      <Icon icon={aiBusy ? Loader2 : Sparkles} size={12} className={aiBusy ? "animate-spin" : ""} />
                      {t("白話解釋計畫")}
                    </button>
                    <button type="button" onClick={askAiTune} disabled={aiBusy}
                      title={t("把執行計畫、熱點節點、相關表結構與索引一起交給 AI 助手，請它給出索引 DDL 與改寫建議")}
                      className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-fg/15 hover:bg-fg/10 text-fg/70 disabled:opacity-40">
                      <Icon icon={aiBusy ? Loader2 : Sparkles} size={12} className={aiBusy ? "animate-spin" : ""} />
                      {t("AI 調校建議")}
                    </button>
                  </div>
                  <ExplainPlan node={plan} />
                </>
              )
              : planErr
                ? <div className="p-3 text-amber-300 text-sm whitespace-pre-wrap break-words">{planErr}</div>
                : <EmptyState compact icon={running ? Loader2 : GitBranch}
                    title={running ? t("解釋中…") : t("尚無執行計畫")}
                    hint={running ? undefined : kind === "mongo"
                      ? t("按「執行計畫（explain）」以檢視查詢計畫。")
                      : t("按「視覺化解釋」以執行計畫樹呈現查詢。")}
                    className={running ? "[&_svg]:animate-spin" : ""} />
          )}
          {bottomTab === "review" && (
            <ReviewPanel
              findings={findings}
              skipped={lintSkipped}
              hasSql={!!sql.trim()}
              onJump={(f) => editorRef.current?.selectRange(f.from, f.to)}
            />
          )}
          {/* DBA 審查一直掛著（切到別的分頁只是隱藏）：串流中的審查與查過的資料庫紀錄不該因為看一下結果就消失。 */}
          {supportsSqlEditor && activeId && (
            <div className={bottomTab === "review" && sql.trim() && !lintSkipped ? "px-3 pb-3" : "hidden"}>
              <div className="rounded border border-fg/10 p-2 min-h-[14rem]">
                <DbaReviewPane
                  prepare={prepareDbaReview}
                  connId={connectedIds.has(activeId) ? activeId : null}
                  database={schemaTargetDb || null}
                  kind={kind ?? null}
                  prod={connections.some((c) => c.id === activeId && isProdConn(c))}
                  autoStartKey={dbaKey}
                  onApplySql={applyDbaFix}
                  disabled={!sql.trim()}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      {dmlPreview && (
        <DmlPreviewDialog connId={dmlPreview.connId} database={dmlPreview.database} sql={dmlPreview.sql}
          onClose={() => setDmlPreview(null)}
          onReviewRun={() => {
            const p = dmlPreview;
            setDmlPreview(null);
            useStore.getState().openReviewRun({ connId: p.connId, database: p.database, sql: p.sql, origin: "query" });
          }} />
      )}
      {stressOpen && activeId && (
        // 帶「要跑的那段」而非整個編輯器：有反白用反白，與執行鍵的語意一致。
        <StressDialog
          connId={activeId}
          initialSql={(editorSel?.trim() ? editorSel : sql).trim()}
          onClose={() => setStressOpen(false)}
        />
      )}
      {builderOpen && activeId && kind && (
        <QueryBuilder
          connId={activeId}
          kind={kind}
          initialDb={queryDb}
          onClose={() => setBuilderOpen(false)}
          onUse={(generated) => { persistSql(generated); setBuilderOpen(false); }}
        />
      )}
      {/* ---- 編輯器 AI 動作 ---- */}
      {aiMenu && supportsSqlEditor && (
        <AiActionMenu x={aiMenu.x} y={aiMenu.y} av={aiAvailability()}
          onClose={() => setAiMenu(null)}
          onRun={(id, o) => (id === "inline" ? openAiInline() : void runAiAction(id, o))} />
      )}
      {aiPickOpen && supportsSqlEditor && (
        <CommandPalette
          placeholder={t("選擇 AI 動作…")}
          items={aiActionItems(aiAvailability(), (id, o) => (id === "inline" ? openAiInline() : void runAiAction(id, o)), t)}
          onClose={() => setAiPickOpen(false)}
        />
      )}
      {aiInline && (
        <AiInlineInput anchor={aiInline.anchor} scopeLabel={scopeLabel(aiInline.target)}
          onClose={() => setAiInline(null)}
          onSubmit={(instruction) => { setAiInline(null); void runAiAction("inline", { instruction }); }} />
      )}
      {aiEdit && kind && (
        <AiDiffDialog
          title={aiEdit.title}
          kind={kind}
          scopeLabel={scopeLabel(aiEdit.target)}
          original={aiEdit.target.text}
          prompt={aiEdit.prompt}
          proposal={aiEdit.proposal ?? null}
          // 過期判斷：那段文字是否還原封不動待在原位。整份文件比對太嚴（改了別處也會擋），
          // 只比對目標範圍才是「能不能安全就地替換」真正的判準。
          isStale={() => editorRef.current?.getDoc().slice(aiEdit.target.from, aiEdit.target.to) !== aiEdit.target.text}
          onAccept={acceptAiEdit}
          onOpenInNewTab={(s) => useStore.getState().newQueryTab(s, activeId ?? undefined)}
          onClose={() => setAiEdit(null)}
        />
      )}
    </div>
  );
}

/**
 * 從計畫樹挑出最貴的幾個節點，攤成給 AI 讀的一行摘要。
 * 用「獨佔成本」排序（PG 的 selfCost 已排除子樹累積；MySQL 無 selfCost 退回步驟 cost），
 * 與 ExplainPlan 標紅熱點的判準一致——兩處若各排各的，畫面標紅的和 AI 講的會是不同節點。
 * 排除 query_block：它的成本是整段查詢的總和，永遠最大且不指向任何具體操作。
 */
function hotPlanNodes(root: PlanNode, limit = 8): string[] {
  const flat: PlanNode[] = [];
  const walk = (n: PlanNode) => { flat.push(n); n.children.forEach(walk); };
  walk(root);
  return flat
    .filter((n) => n.kind !== "query_block" && (n.selfCost ?? n.cost) != null)
    .sort((a, b) => (b.selfCost ?? b.cost ?? 0) - (a.selfCost ?? a.cost ?? 0))
    .slice(0, limit)
    .map((n) => {
      const cost = n.selfCost ?? n.cost;
      const parts = [n.label, cost != null ? `cost ${Math.round(cost * 100) / 100}` : null,
        n.rows != null ? `rows ${Math.round(n.rows)}` : null, n.detail || null];
      return parts.filter(Boolean).join(" · ");
    });
}

// 靜態審查面板：列出規則引擎的發現，點擊跳到編輯器對應位置；上方一鍵把「lint 結果 + 結構 +
// 計畫」丟給 AI 做深入審查。獨立成元件而非塞進 QueryPane —— 它只吃 findings，
// 不需要 QueryPane 那七十幾個 state。
const SEVERITY_STYLE: Record<LintSeverity, { dot: string; label: string }> = {
  error: { dot: "bg-red-400", label: "錯誤" },
  warn: { dot: "bg-amber-400", label: "警告" },
  info: { dot: "bg-sky-400", label: "建議" },
};

function ReviewPanel({ findings, skipped, hasSql, onJump }: {
  findings: LintFinding[];
  skipped: boolean;
  hasSql: boolean;
  onJump: (f: LintFinding) => void;
}) {
  const t = useT();
  const counts = { error: 0, warn: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;

  // 「太長略過」與「乾淨」是兩件事：lintSql 對兩者都回空陣列，混為一談會讓使用者
  // 誤以為一份根本沒審過的腳本已經通過檢查。
  if (skipped) {
    return (
      <EmptyState compact icon={ScanSearch} title={t("SQL 過長，已略過審查")}
        hint={t("超過 20 萬字元的腳本不做即時審查（每次按鍵都掃一遍會卡住編輯器）。請只保留要檢查的段落。")} />
    );
  }
  if (!hasSql) {
    return (
      <EmptyState compact icon={ScanSearch} title={t("尚無可審查的 SQL")}
        hint={t("在上方編輯器輸入查詢，這裡會即時列出寫法與效能上的問題。")} />
    );
  }

  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg/50">
        {findings.length === 0 ? (
          <span className="text-emerald-300/90">{t("規則引擎沒有發現問題")}</span>
        ) : (
          (Object.keys(SEVERITY_STYLE) as LintSeverity[])
            .filter((s) => counts[s] > 0)
            .map((s) => (
              <span key={s} className="inline-flex items-center gap-1">
                <span className={`h-2 w-2 rounded-sm ${SEVERITY_STYLE[s].dot}`} />
                {t(SEVERITY_STYLE[s].label)} {counts[s]}
              </span>
            ))
        )}
      </div>
      {/* 規則引擎只認得出「樣式層級」的問題，語意與索引選擇度要靠 DBA 那一層 ——
          講清楚免得使用者把「沒有發現問題」讀成「這段 SQL 沒問題」。 */}
      <div className="text-[11px] text-fg/35">
        {t("規則引擎只檢查寫法樣式（不執行查詢、不看資料分布）。語意、索引選擇度與鎖的範圍請用下方的「DBA 審查」。")}
      </div>
      {findings.map((f, i) => (
        <button key={`${f.id}:${f.from}:${i}`} type="button" onClick={() => onJump(f)}
          title={t("點擊在編輯器中選取這段")}
          className="flex w-full items-start gap-2 text-left px-2 py-1.5 rounded hover:bg-fg/5">
          <span className={`mt-1.5 h-2 w-2 rounded-sm shrink-0 ${SEVERITY_STYLE[f.severity].dot}`} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm text-fg/85">{f.message}</span>
              <span className="text-[10px] text-fg/30 mono">{f.id}</span>
              <span className="text-[10px] text-fg/30">{t("第 {line} 行", { line: f.line })}</span>
            </span>
            <span className="block text-[11px] text-fg/45 mt-0.5">{f.hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

// memo：多結果集堆疊時，父層（QueryPane）因作用中表格回報 resultView 而頻繁重渲染（每個篩選鍵擊 / 排序點擊），
// 不 memo 會讓其餘 N-1 個大表格跟著全數 reconcile；props（result / onViewChange / maxRender）皆為穩定 identity。
const ResultTable = memo(function ResultTable({ result, onViewChange, conn, writable = false, sql }: {
  result: QueryResult;
  onViewChange?: (rows: (string | null)[][]) => void;
  // 「這個結果集對得回哪張表」用的連線（驅動支援時才由 QueryPane 給；否則 undefined＝純檢視）。
  // 不含唯讀判斷：唯讀連線也要能產生 UPDATE 腳本，只是不能就地改（見 writable）。
  // 必須是 memo 過的穩定參考，否則下面解析目標表的 effect 每次 render 都重跑。
  conn?: { connId: string; database: string; kind: DbKind } | null;
  // 連線可寫（非唯讀連線）。false＝可以定位列、可以產生腳本，但不給就地編輯。
  writable?: boolean;
  // 產生這個結果集的原語句（不含注入的 USE 前綴）：用來推出可寫回的單一資料表。
  sql?: string;
}) {
  const t = useT();
  // 最大化是全域偏好（見 ui/modalChrome）：任一跳窗切換後，其餘跳窗一起照著開。
  const { shellClass: rowDetailShell } = useModalView();
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  // 範圍選取（Shift+點選第二角）：null = 單格。Ctrl+C 複製整個矩形為 TSV，狀態列顯示統計。
  const [rangeEnd, setRangeEnd] = useState<{ r: number; c: number } | null>(null);
  const [menu, setMenu] = useState<{ r: number; c: number; x: number; y: number } | null>(null);
  const [colMenu, setColMenu] = useState<{ c: number; x: number; y: number } | null>(null);
  const [inspect, setInspect] = useState<{ r: number; c: number } | null>(null);
  const [rowDetail, setRowDetail] = useState<number | null>(null);
  // 單擊即開檢視窗後，雙擊肌肉記憶的第二下會落在遮罩上把窗關掉 —— 開窗後 300ms 內忽略關閉。
  const inspectOpenedAt = useRef(0);
  const openInspect = (r: number, c: number) => {
    inspectOpenedAt.current = Date.now();
    setInspect({ r, c });
  };

  // 手刻的「整列詳情」浮層：開啟期間計入 modalCount（讓 Ctrl+W/Tab、"/" 等全域快捷鍵讓路），並支援 Esc 關閉。
  useEffect(() => {
    if (rowDetail === null) return;
    const b = document.body;
    b.dataset.modalCount = String(Number(b.dataset.modalCount ?? "0") + 1);
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setRowDetail(null); } };
    window.addEventListener("keydown", h);
    return () => {
      window.removeEventListener("keydown", h);
      const m = Number(b.dataset.modalCount ?? "1") - 1;
      if (m <= 0) delete b.dataset.modalCount;
      else b.dataset.modalCount = String(m);
    };
  }, [rowDetail]);

  // 就地編輯後的覆寫（原始列索引 → 整列新值）：result 是 props 不能就地改，也不想為了改一格
  // 重跑整段查詢（可能要跑幾十秒，還會打亂排序 / 篩選 / 捲動位置）。
  const [patch, setPatch] = useState<Record<number, (string | null)[]>>({});
  const baseRows = useMemo(() => {
    const keys = Object.keys(patch);
    if (keys.length === 0) return result.rows;
    const out = result.rows.slice();
    for (const k of keys) out[Number(k)] = patch[Number(k)];
    return out;
  }, [result.rows, patch]);

  // 唯讀連線同樣要能把「這一格」對回原始列（產生 UPDATE 腳本用），所以這道解析只看 conn
  // 不看 writable；能不能就地改另外用 editConn 收斂（唯讀時為 null，行為與過去一致）。
  const editConn = writable ? conn ?? null : null;

  // 可定位的目標表：單表 SELECT ＋ 該表有主鍵 ＋ 主鍵有被選出來 ＋ 每個結果欄都是實體欄位。
  // 少一項就只給檢視，並把理由留在 editWhy —— 使用者要看得出是「不給改」而不是「壞了」。
  const [rowTarget, setRowTarget] = useState<{ db: string; table: string; pk: string[] } | null>(null);
  const [editWhy, setEditWhy] = useState<string | null>(null);
  useEffect(() => {
    setRowTarget(null);
    setEditWhy(null);
    if (!conn || !sql || result.columns.length === 0) return;
    // Mongo 查詢結果是 JSON 字串而非表格欄，_id 也沒有 row_ids 可供精確定位：
    // 一律不開就地編輯（要改請到集合資料分頁 / 整份文件編輯器）。
    if (conn.kind === "mongo") return;
    const tgt = parseEditTarget(sql);
    if (!tgt) { setEditWhy(t("只有「單一資料表的 SELECT」能直接改：JOIN / UNION / GROUP BY / DISTINCT / 子查詢的結果對不回原始列。")); return; }
    const db = tgt.database || conn.database;
    if (!db) { setEditWhy(t("查詢沒指定資料庫，工具列先選「目前資料庫」才能寫回。")); return; }
    let alive = true;
    api.tableColumns(conn.connId, db, tgt.table)
      .then((cols) => {
        if (!alive) return;
        const names = new Set(cols.map((c) => c.name.toLowerCase()));
        // 每個結果欄都得對得上實體欄位：別名 / 運算式 / 聚合的標題對不上，放行等於
        // 把 `AS x` 的別名當欄名送進 UPDATE。這一關同時擋掉沒有 GROUP BY 的聚合查詢。
        const alias = result.columns.find((c) => !names.has(c.toLowerCase()));
        if (alias) { setEditWhy(t("結果含非實體欄位「{col}」（別名或運算式），無法寫回。", { col: alias })); return; }
        const pk = cols.filter((c) => c.key.toUpperCase() === "PRI").map((c) => c.name);
        if (pk.length === 0) { setEditWhy(t("資料表 {table} 沒有主鍵，無法定位要改的那一列。", { table: tgt.table })); return; }
        const lower = result.columns.map((c) => c.toLowerCase());
        const missing = pk.find((k) => !lower.includes(k.toLowerCase()));
        if (missing) { setEditWhy(t("結果沒有選出主鍵欄 {col}，無法定位要改的那一列。", { col: missing })); return; }
        setRowTarget({ db, table: tgt.table, pk });
      })
      .catch((e: any) => { if (alive) setEditWhy(e?.message ?? t("讀取資料表結構失敗，暫不開放編輯。")); });
    return () => { alive = false; };
  }, [conn, sql, result.columns, t]);
  // 就地編輯的目標＝可定位 ＋ 連線可寫。
  const editTarget = editConn ? rowTarget : null;

  // 點欄位標題做 client-side 排序（asc → desc → 無）；數字欄以數值比較，NULL 最後。
  const [sort, setSort] = useState<{ c: number; dir: "asc" | "desc" } | null>(null);
  const sortedRows = useMemo(() => {
    if (!sort) return baseRows;
    const { c, dir } = sort;
    const f = dir === "asc" ? 1 : -1;
    return [...baseRows].sort((ra, rb) => {
      const a = ra[c];
      const b = rb[c];
      if (a === null && b === null) return 0;
      if (a === null) return 1; // NULL 排最後（不受方向影響）
      if (b === null) return -1;
      const na = Number(a);
      const nb = Number(b);
      const bothNum = a !== "" && b !== "" && !Number.isNaN(na) && !Number.isNaN(nb);
      return (bothNum ? na - nb : a < b ? -1 : a > b ? 1 : 0) * f;
    });
  }, [baseRows, sort]);

  // client-side 篩選：任一儲存格含關鍵字（不分大小寫）。在排序後套用。
  const [rfilter, setRfilter] = useState("");
  // 篩選框預設收合成一顆放大鏡（w-64 的輸入框恆常展開會把結果格標頭擠滿）。
  // 展開來源：點 icon 或格內 Ctrl+F；收合條件：Esc / blur 且字串為空（有篩選字時恆保持展開，
  // 否則使用者看不出結果已被篩過）。
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLInputElement>(null);
  const openFilter = useCallback(() => {
    setFilterOpen(true);
    requestAnimationFrame(() => filterRef.current?.focus());
  }, []);
  const viewRows = useMemo(() => {
    const q = rfilter.trim().toLowerCase();
    if (!q) return sortedRows;
    return sortedRows.filter((row) => row.some((v) => (v ?? "").toLowerCase().includes(q)));
  }, [sortedRows, rfilter]);
  // 選取 / 框選為 viewRows 的位置索引；排序 / 篩選會重排 viewRows，故清除避免高亮指向錯誤列。
  useEffect(() => { setSelected(null); setRangeEnd(null); }, [sort, rfilter]);
  // 將目前可視列（排序 + 篩選後）回報給父層，使複製 / 匯出與所見一致。
  useEffect(() => { onViewChange?.(viewRows); }, [viewRows, onViewChange]);
  // 新查詢結果到達時重置排序 / 篩選 / 選取（避免沿用上一個查詢的狀態，例如欄序失效或舊篩選字）。
  useEffect(() => { setSort(null); setRfilter(""); setSelected(null); setRangeEnd(null); setPatch({}); }, [result]);

  // 大結果集用列虛擬化：全部已取回的列都能捲到，DOM 只放可視範圍（見 useVirtualRows）。
  // 表頭上方還有 34px 的 sticky 工具列，鍵盤導覽捲動時要一起扣掉。
  const rendered = viewRows;
  const vr = useVirtualRows(viewRows.length, 34);

  // 欄寬：共用 useColWidths（依內容自動量測 + 拖曳表頭右緣調整 + 雙擊恢復自動寬）。
  // 結果集是暫態的，不做 localStorage 持久化；同一組欄位的重跑（F6）保留手動調過的寬度。
  const { colWidth, tableWidth, startResize, resetCol } = useColWidths(result.columns, result.rows);

  const cell = (r: number, c: number) => viewRows[r]?.[c] ?? null;
  const copyCell = (r: number, c: number) => copyToClipboard(cell(r, c) ?? "", t("已複製儲存格"));
  const copyRowTsv = (r: number) =>
    copyToClipboard(viewRows[r].map((v) => v ?? "").join("\t"), t("已複製整列 (TSV)"));
  const copyRowJson = (r: number) =>
    copyToClipboard(
      JSON.stringify(Object.fromEntries(result.columns.map((c, j) => [c, viewRows[r][j] ?? null])), null, 2),
      t("已複製整列 (JSON)")
    );
  const copyCol = (c: number) =>
    copyToClipboard(viewRows.map((row) => row[c] ?? "").join("\n"), t("已複製整欄"));
  const copyHeader = (c: number) => copyToClipboard(result.columns[c] ?? "", t("已複製標題"));
  // 標題+值：單行「欄名: 值」（貼聊天 / 文件用；機器格式已有整列 TSV/JSON）。NULL → 空字串同「複製值」。
  const copyHeaderValue = (r: number, c: number) =>
    copyToClipboard(`${result.columns[c] ?? ""}: ${cell(r, c) ?? ""}`, t("已複製標題+值"));
  // 整列含標題列：兩行 TSV（標題列 + 資料列），可直接貼 Excel 對欄（SSMS Copy with Headers）。
  const copyRowTsvWithHeader = (r: number) =>
    copyToClipboard(
      `${result.columns.join("\t")}\n${viewRows[r].map((v) => v ?? "").join("\t")}`,
      t("已複製整列（含標題列）")
    );
  const toggleSort = (ci: number) =>
    setSort((s) => (s?.c === ci ? (s.dir === "asc" ? { c: ci, dir: "desc" } : null) : { c: ci, dir: "asc" }));

  // 產生「只改這一格」的 UPDATE 腳本，開新查詢分頁承接（不直接寫入、也不蓋掉目前這條查詢）。
  // 只要能把列對回原表就給，不看連線是否唯讀——唯讀時自己不能改，正是最需要一份 SQL 交出去的情境。
  // text 可指定（儲存格檢視器裡排版 / 改過的內容），未給則用目前格內的值。
  const cellUpdateScript = (r: number, c: number, text?: string | null) => {
    if (!conn || !rowTarget) return;
    const row = viewRows[r];
    if (!row) return;
    const lower = result.columns.map((x) => x.toLowerCase());
    const pkValues = rowTarget.pk.map((k) => row[lower.indexOf(k.toLowerCase())] ?? null);
    if (pkValues.some((v) => v === null)) { toast.error(t("這一列的主鍵是 NULL，無法定位，產生不了腳本。")); return; }
    const script = buildCellUpdate(
      conn.kind, rowTarget.db, rowTarget.table, result.columns[c],
      text === undefined ? cell(r, c) : text,
      rowTarget.pk, pkValues,
    );
    useStore.getState().newQueryTab(script, conn.connId);
    toast.success(t("已產生 UPDATE 腳本（新查詢分頁）"));
  };

  // 把一格改動寫回資料庫；成功才更新畫面，失敗時畫面留在資料庫真正的值，不會出現假的已存狀態。
  const applyEdit = async (r: number, c: number, rawText: string, setNull: boolean) => {
    if (!editTarget || !editConn) return;
    const row = viewRows[r];
    if (!row) return;
    const lower = result.columns.map((x) => x.toLowerCase());
    const pkValues = editTarget.pk.map((k) => row[lower.indexOf(k.toLowerCase())] ?? null);
    if (pkValues.some((v) => v === null)) { toast.error(t("這一列的主鍵是 NULL，無法定位，請改從資料表分頁編輯。")); return; }
    const newValue = setNull ? null : rawText;
    if ((row[c] ?? null) === newValue) return;
    const prodConn = useStore.getState().connections.find((x) => x.id === editConn.connId);
    if (prodConn && isProdConn(prodConn) && !(await uiConfirm(
      t("這是正式環境連線。確定要{what}？", { what: t("把 {table}.{col} 寫回資料庫", { table: editTarget.table, col: result.columns[c] }) }),
      { title: t("正式環境"), danger: true, confirmText: t("確定") },
    ))) return;
    try {
      const n = await api.updateCell(editConn.connId, editTarget.db, editTarget.table, {
        column: result.columns[c],
        new_value: newValue,
        pk_columns: editTarget.pk,
        pk_values: pkValues,
      });
      // viewRows 的元素就是 baseRows 的元素（排序 / 篩選只換順序，不複製列）→ 可用參考回推原始索引。
      const idx = baseRows.indexOf(row);
      if (idx >= 0) {
        const next = row.slice();
        next[c] = newValue;
        setPatch((m) => ({ ...m, [idx]: next }));
      }
      toast.success(t("已更新 {n} 列", { n }));
    } catch (e: any) {
      toast.error(e?.message ?? t("更新失敗"));
    }
  };

  // 範圍選取矩形（結果集無隱藏欄，欄序即 0..n-1）：Shift+點選第二角。
  const rangeBox = selected && rangeEnd
    ? { r1: Math.min(selected.r, rangeEnd.r), r2: Math.max(selected.r, rangeEnd.r), c1: Math.min(selected.c, rangeEnd.c), c2: Math.max(selected.c, rangeEnd.c) }
    : null;
  const inRange = (r: number, c: number) =>
    !!rangeBox && r >= rangeBox.r1 && r <= rangeBox.r2 && c >= rangeBox.c1 && c <= rangeBox.c2;
  const rangeRC = () => {
    if (!rangeBox) return null;
    const rows = Array.from({ length: rangeBox.r2 - rangeBox.r1 + 1 }, (_, k) => rangeBox.r1 + k);
    const cols = Array.from({ length: rangeBox.c2 - rangeBox.c1 + 1 }, (_, k) => rangeBox.c1 + k);
    return { rows, cols };
  };
  const copyRange = () => {
    const rc = rangeRC();
    if (!rc) return;
    copyToClipboard(rectToTsv((r, c) => cell(r, c), rc.rows, rc.cols), t("已複製 {length}×{v2} 區塊 (TSV)", { length: rc.rows.length, v2: rc.cols.length }));
  };
  const copyRangeMarkdown = () => {
    const rc = rangeRC();
    if (!rc) return;
    copyToClipboard(rectToMarkdown((r, c) => cell(r, c), rc.rows, rc.cols, (c) => result.columns[c]), t("已複製 {length}×{v2} 區塊 (Markdown)", { length: rc.rows.length, v2: rc.cols.length }));
  };
  // 框選範圍統計（Excel 狀態列手感）。以 selected/rangeEnd/viewRows 為相依重算。
  const selStats = useMemo(() => {
    if (!rangeBox) return null;
    const vals: (string | null)[] = [];
    for (let r = rangeBox.r1; r <= rangeBox.r2; r++) for (let c = rangeBox.c1; c <= rangeBox.c2; c++) vals.push(viewRows[r]?.[c] ?? null);
    return { rows: rangeBox.r2 - rangeBox.r1 + 1, colsN: rangeBox.c2 - rangeBox.c1 + 1, ...rangeStats(vals) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, rangeEnd, viewRows]);
  const fmtNum = (n: number) =>
    Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  // 鍵盤導覽時將作用中的儲存格（框選遠端角 rangeEnd，否則選取格）捲入可視範圍。
  const activeCell = rangeEnd ?? selected;
  const activeCellRef = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    if (!activeCell) return;
    // 虛擬化時目標列可能還沒在 DOM 裡：先把列捲進範圍，下一格再讓儲存格處理水平方向。
    vr.ensureVisible(activeCell.r);
    const raf = requestAnimationFrame(() => activeCellRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, rangeEnd]);

  const onKey = (e: React.KeyboardEvent) => {
    // 浮層與篩選框的鍵盤事件會沿著 React 元件樹冒泡到這裡（浮層已 portal 到 body，DOM 上不在裡面，
    // 但 React 事件仍走元件樹）。不擋的話在儲存格檢視窗裡按方向鍵會被 preventDefault 吃掉，
    // 游標動不了；篩選框裡按方向鍵同理。
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (inspect || rowDetail !== null || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "Escape") {
      // Esc 先關開啟中的選單，其次取消儲存格 / 範圍選取。
      if (menu || colMenu) { setMenu(null); setColMenu(null); }
      else { setSelected(null); setRangeEnd(null); }
      return;
    }
    // Ctrl+F：展開篩選框並聚焦（收合狀態下唯一的鍵盤入口）。
    if ((e.ctrlKey || e.metaKey) && (e.key === "f" || e.key === "F")) {
      e.preventDefault();
      openFilter();
      return;
    }
    // Ctrl+A：框選整頁所有儲存格（接著 Ctrl+C 複製、或工具列看統計）。
    if ((e.ctrlKey || e.metaKey) && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      if (rendered.length === 0 || result.columns.length === 0) return;
      setSelected({ r: 0, c: 0 });
      setRangeEnd({ r: rendered.length - 1, c: result.columns.length - 1 });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === "c" || e.key === "C")) {
      if (!selected) return;
      if (rangeEnd) copyRange();
      else copyCell(selected.r, selected.c);
      e.preventDefault();
      return;
    }
    // 鍵盤導覽：方向鍵移動選取、Home/End 跳列首尾欄、Ctrl+Home/End 跳整頁角落；
    // Shift+方向鍵延伸框選；Tab / Shift+Tab 逐格移動（列尾 / 列首換行）。
    const navKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "Tab", "PageUp", "PageDown"];
    if (!navKeys.includes(e.key)) return;
    const maxR = rendered.length - 1;
    const maxC = result.columns.length - 1;
    if (maxR < 0 || maxC < 0) return;
    e.preventDefault();
    if (!selected) { setSelected({ r: 0, c: 0 }); setRangeEnd(null); return; }
    if (e.key === "Tab") {
      let tr = selected.r, tc = selected.c;
      if (e.shiftKey) { if (tc > 0) tc--; else if (tr > 0) { tr--; tc = maxC; } }
      else { if (tc < maxC) tc++; else if (tr < maxR) { tr++; tc = 0; } }
      setSelected({ r: tr, c: tc }); setRangeEnd(null);
      return;
    }
    const base = e.shiftKey ? (rangeEnd ?? selected) : selected;
    let nr = base.r;
    let nc = base.c;
    if (e.key === "ArrowDown") nr = Math.min(maxR, base.r + 1);
    else if (e.key === "ArrowUp") nr = Math.max(0, base.r - 1);
    else if (e.key === "ArrowRight") nc = Math.min(maxC, base.c + 1);
    else if (e.key === "ArrowLeft") nc = Math.max(0, base.c - 1);
    else if (e.key === "PageDown") nr = Math.min(maxR, base.r + 20);
    else if (e.key === "PageUp") nr = Math.max(0, base.r - 20);
    else if (e.key === "Home") { nc = 0; if (e.ctrlKey) nr = 0; }
    else if (e.key === "End") { nc = maxC; if (e.ctrlKey) nr = maxR; }
    if (e.shiftKey) setRangeEnd({ r: nr, c: nc });
    else { setSelected({ r: nr, c: nc }); setRangeEnd(null); }
  };

  // 非 SELECT（無欄位）只顯示影響列數。放在所有 hooks 之後，避免同一實例在 SELECT↔非 SELECT
  // 切換時 hook 數量改變而觸發 React「rendered fewer/more hooks」錯誤。
  if (result.columns.length === 0) {
    return (
      <div className="p-3 text-fg/50 text-sm">
        {t("影響列數：")}{result.rows_affected}
      </div>
    );
  }

  return (
    <div className="outline-none" tabIndex={0} onKeyDown={onKey}>
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-fg/10 bg-panel sticky top-0 z-10">
        {filterOpen || rfilter ? (
          <div className="relative">
            <Icon icon={Search} size={12}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-fg/35 pointer-events-none" />
            <input
              ref={filterRef}
              value={rfilter}
              onChange={(e) => setRfilter(e.target.value)}
              // Esc：先清空，再收合（兩段式，與側欄搜尋一致）。stopPropagation 免得順帶取消儲存格選取。
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.stopPropagation();
                if (rfilter) setRfilter("");
                else setFilterOpen(false);
              }}
              onBlur={() => { if (!rfilter) setFilterOpen(false); }}
              placeholder={t("篩選結果（任一欄含關鍵字）…")}
              className="w-64 bg-inset border border-fg/10 rounded pl-7 pr-6 py-1 text-xs outline-none focus:border-accent"
            />
            {rfilter && (
              <button type="button" onClick={() => { setRfilter(""); setFilterOpen(false); }} title={t("清除篩選")} aria-label={t("清除篩選")}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center rounded text-fg/30 hover:text-fg/70 hover:bg-fg/10">
                <Icon icon={X} size={12} />
              </button>
            )}
          </div>
        ) : (
          <button type="button" onClick={openFilter} title={t("篩選結果（Ctrl+F）")} aria-label={t("篩選結果")}
            className="w-7 h-7 flex items-center justify-center rounded text-fg/40 hover:text-fg/80 hover:bg-fg/10">
            <Icon icon={Search} size={14} />
          </button>
        )}
        <span className="text-xs text-fg/40">
          {rfilter.trim() ? t("{length} / {v2} 列", { length: viewRows.length, v2: result.rows.length }) : t("{length} 列", { length: result.rows.length })}
        </span>
        {/* 能不能就地改要講清楚：能改就標出寫回哪張表，不能改就把原因掛在 tooltip 上。 */}
        {editConn && (editTarget ? (
          <span title={t("點儲存格可直接改，以主鍵（{pk}）寫回 {db}.{table}", { pk: editTarget.pk.join(", "), db: editTarget.db, table: editTarget.table })}
            className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-400/15 text-emerald-300/90 whitespace-nowrap cursor-help">
            {t("可編輯")}
          </span>
        ) : editWhy ? (
          <span title={editWhy}
            className="text-[10px] px-1.5 py-0.5 rounded bg-fg/10 text-fg/40 whitespace-nowrap cursor-help">
            {t("唯讀結果")}
          </span>
        ) : null)}
        {selStats && (
          <span className="ml-auto text-xs text-fg/45 mono whitespace-nowrap" title={t("框選範圍統計（Shift+點選）")}>
            {t("已選 {rows}×{colsN}（{count} 格）", { rows: selStats.rows, colsN: selStats.colsN, count: selStats.count })}
            {selStats.numCount > 0 &&
              t(" · 數值 {numCount} · Σ {sum} · 平均 {avg}", { numCount: selStats.numCount, sum: fmtNum(selStats.sum), avg: fmtNum(selStats.avg) })}
            {selStats.numCount > 1 &&
              t(" · 最小 {min} · 最大 {max}", { min: fmtNum(selStats.min), max: fmtNum(selStats.max) })}
          </span>
        )}
      </div>
      <table ref={vr.tableRef} className="text-sm border-collapse"
        style={{ tableLayout: "fixed", width: tableWidth(48) }}>
        <thead className="sticky top-[34px] bg-bar">
          <tr>
            <th className="text-left px-3 py-1.5 border-b border-fg/15 text-fg/30 w-12 bg-bar">#</th>
            {result.columns.map((c, ci) => (
              <th key={c} scope="col" tabIndex={0} onClick={() => toggleSort(ci)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSort(ci); } }}
                {...(sort?.c === ci ? { "aria-sort": sort.dir === "asc" ? "ascending" : "descending" } : {})}
                onContextMenu={(e) => { e.preventDefault(); setColMenu({ c: ci, x: e.clientX, y: e.clientY }); }}
                title={t("點擊排序（再點切換 / 取消）；右鍵更多")}
                style={{ width: colWidth(ci) }}
                className="relative text-left px-3 py-1.5 border-b border-fg/15 font-medium whitespace-nowrap overflow-hidden text-ellipsis cursor-pointer select-none hover:bg-fg/5 bg-bar focus-visible:outline-2 focus-visible:outline-accent/60 focus-visible:-outline-offset-2">
                {c}
                {sort?.c === ci && <Icon icon={sort.dir === "asc" ? ArrowUp : ArrowDown} size={12} className="ml-1 inline text-accent" />}
                <ColResizer onStart={(e) => startResize(ci, e)} onReset={() => resetCol(ci)} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="mono">
          {vr.padTop > 0 && <tr aria-hidden style={{ height: vr.padTop }}><td colSpan={result.columns.length + 1} /></tr>}
          {rendered.slice(vr.start, vr.end).map((row, k) => {
            const i = vr.start + k;
            const rowSel = selected?.r === i;
            return (
            <tr key={i} className={rowSel ? "bg-accent/[0.06]" : "hover:bg-fg/5"}>
              <td
                onClick={(e) => {
                  // 與資料表格一致：點列號看整列表單；Shift+點選整列（接著 Ctrl+C 複製整列 / 看統計）。
                  const lastC = result.columns.length - 1;
                  if (e.shiftKey) {
                    const anchorR = selected ? selected.r : i;
                    setSelected({ r: anchorR, c: 0 });
                    setRangeEnd({ r: i, c: lastC });
                    (e.currentTarget.closest("[tabindex]") as HTMLElement | null)?.focus();
                  } else setRowDetail(i);
                }}
                title={t("點看整列表單、Shift+點選整列")}
                className={`px-3 py-1 border-b border-fg/5 text-fg/30 tabular-nums cursor-pointer select-none hover:bg-fg/5 hover:text-fg/60 ${rowSel ? "text-accent/90" : "bg-fg/[0.015]"}`}>{i + 1}</td>
              {row.map((c, j) => (
                <td key={j}
                  ref={activeCell?.r === i && activeCell?.c === j ? activeCellRef : undefined}
                  onClick={(e) => {
                    // Shift+點選：以選取格為錨點框選矩形（Ctrl+C 整塊複製）；
                    // 一般點選：選取 + 開檢視窗（與「點列號看整列表單」同一互動語言；長 JSON 免雙擊）。
                    if (e.shiftKey && selected) setRangeEnd({ r: i, c: j });
                    else { setSelected({ r: i, c: j }); setRangeEnd(null); openInspect(i, j); }
                    (e.currentTarget.closest("[tabindex]") as HTMLElement | null)?.focus();
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (!inRange(i, j)) { setSelected({ r: i, c: j }); setRangeEnd(null); }
                    setMenu({ r: i, c: j, x: e.clientX, y: e.clientY });
                  }}
                  className={`px-3 py-1 border-b border-fg/5 align-middle cursor-cell ${
                    selected?.r === i && selected?.c === j ? "ring-1 ring-inset ring-accent " : ""
                  }${
                    selected?.r === i && selected?.c === j ? "bg-accent/15" : inRange(i, j) ? "bg-accent/10" : ""
                  }`}
                  title={c == null ? t("NULL（點擊檢視）") : c}>
                  {/* 單行截斷於欄寬（tableLayout: fixed）：長字串（Memo / RefTransId / JSON）不換行撐爆列高；完整值看 title 提示、點擊檢視、或點列號看整列。 */}
                  {c === null ? <span className="text-fg/30 italic">NULL</span> : <div className="truncate">{c}</div>}
                </td>
              ))}
            </tr>
          )})}
          {vr.padBottom > 0 && <tr aria-hidden style={{ height: vr.padBottom }}><td colSpan={result.columns.length + 1} /></tr>}
        </tbody>
      </table>

      {/* 浮層一律 portal 到 body：多結果集的每一格 <section> 帶 content-visibility:auto，
          它隱含 contain:paint，會讓 position:fixed 的子元素改以該 section 為定位基準並被裁切 ——
          症狀就是點儲存格「跳窗跳不出來」（遮罩只蓋住那一格、對話框被裁掉）。 */}
      {createPortal(
        <>
        {colMenu && (
          <MenuPanel x={colMenu.x} y={colMenu.y} minW={150} onClose={() => setColMenu(null)}>
            {(
              [
                [t("升冪排序 ▲"), () => setSort({ c: colMenu.c, dir: "asc" })],
                [t("降冪排序 ▼"), () => setSort({ c: colMenu.c, dir: "desc" })],
                ...(sort ? [[t("清除排序"), () => setSort(null)] as [string, () => void]] : []),
                [t("複製欄名"), () => copyToClipboard(result.columns[colMenu.c], t("已複製欄名"))],
                [t("複製整欄"), () => copyCol(colMenu.c)],
              ] as [string, () => void][]
            ).map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setColMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ))}
          </MenuPanel>
        )}

        {inspect && (
          <CellInspector
            column={result.columns[inspect.c]}
            value={cell(inspect.r, inspect.c)}
            editable={!!editTarget}
            onSave={(rawText, setNull) => void applyEdit(inspect.r, inspect.c, rawText, setNull)}
            // 能把列對回原表就給「產生 UPDATE 腳本」：可用視窗裡排版 / 改過的內容產生，唯讀連線也給。
            onScript={conn && rowTarget ? (text) => cellUpdateScript(inspect.r, inspect.c, text) : undefined}
            onClose={() => { if (Date.now() - inspectOpenedAt.current > 300) setInspect(null); }}
          />
        )}

        {rowDetail !== null && viewRows[rowDetail] && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[95]">
            <div className={`bg-elevated w-[560px] max-w-[92vw] max-h-[84vh] flex flex-col rounded-lg border border-fg/10 shadow-2xl ${rowDetailShell}`}
              onClick={(e) => e.stopPropagation()}>
              <div className="px-5 py-3 border-b border-fg/10 flex items-center gap-2">
                <span className="font-medium text-sm">{t("列詳情")}</span>
                <span className="text-xs text-fg/40">{t("第 {n} 列", { n: rowDetail + 1 })}</span>
                <ModalViewControls code className="ml-auto" />
                <button type="button" onClick={() => setRowDetail(null)} className="text-fg/40 hover:text-fg"><Icon icon={X} size={16} /></button>
              </div>
              <div className="overflow-auto divide-y divide-fg/5">
                {result.columns.map((col, j) => {
                  const v = viewRows[rowDetail][j];
                  return (
                    <div key={col} className="flex gap-3 px-4 py-1.5 code-scale hover:bg-fg/5">
                      <span className="text-fg/45 w-40 shrink-0 mono break-all">{col}</span>
                      <span className="text-fg/85 mono break-all flex-1">{v === null ? <span className="text-fg/30 italic">NULL</span> : v}</span>
                    </div>
                  );
                })}
              </div>
              <div className="px-5 py-3 border-t border-fg/10 flex justify-end">
                <button type="button" onClick={() => setRowDetail(null)}
                  className="px-3 py-1.5 text-sm rounded border border-fg/15 hover:bg-fg/5">{t("關閉")}</button>
              </div>
            </div>
          </div>
        )}

        {menu && (
          <MenuPanel x={menu.x} y={menu.y} minW={160} onClose={() => setMenu(null)}>
            {(
              [
                [t("檢視內容…"), () => openInspect(menu.r, menu.c)],
                [t("檢視此列（表單）…"), () => setRowDetail(menu.r)],
                [t("複製值"), () => copyCell(menu.r, menu.c)],
                [t("複製標題"), () => copyHeader(menu.c)],
                [t("複製標題+值"), () => copyHeaderValue(menu.r, menu.c)],
                ...(rangeEnd && inRange(menu.r, menu.c)
                  ? [
                      [t("複製範圍 (TSV)"), () => copyRange()] as [string, () => void],
                      [t("複製範圍 (Markdown)"), () => copyRangeMarkdown()] as [string, () => void],
                    ]
                  : []),
                [t("複製整列 (TSV)"), () => copyRowTsv(menu.r)],
                [t("複製整列（含標題列）"), () => copyRowTsvWithHeader(menu.r)],
                [t("複製整列 (JSON)"), () => copyRowJson(menu.r)],
                [t("複製整欄"), () => copyCol(menu.c)],
                // 只改這一格的 UPDATE 腳本（開新查詢分頁）：能把列對回原表就給，唯讀連線也給。
                ...(conn && rowTarget
                  ? [[t("產生 UPDATE 腳本（僅此欄）"), () => cellUpdateScript(menu.r, menu.c)] as [string, () => void]]
                  : []),
              ] as [string, () => void][]
            ).map(([label, fn]) => (
              <button key={label} type="button"
                onClick={() => { setMenu(null); fn(); }}
                className="block w-full text-left px-3 py-1.5 hover:bg-fg/10 text-fg/80">
                {label}
              </button>
            ))}
          </MenuPanel>
        )}
        </>,
        document.body,
      )}
    </div>
  );
});
