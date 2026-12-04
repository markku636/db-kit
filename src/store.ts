import { create } from "zustand";
import { ConnectionConfig, ConnGroup, DbKind, type ReviewRunOutcome } from "./api";
import { loadReadonly, persistedReadonly, persistReadonly, setReadonlyFlag, type ReadonlyMap } from "./connReadonly";
import { loadSession, saveQueryTabSession } from "./session";
import { pruneQueryDrafts } from "./queryDrafts";
import { landingKey, neighborSshKey, newSshTabKey, type SshTab } from "./sshTabs";
import { newRdTabKey, type RdTab } from "./rdTabs";
import { newLocalTabKey, type LocalTab } from "./localTabs";
import { newCompareTabKey, type CompareTab } from "./compareTabs";
import {
  loadQueryHistory,
  pushQueryHistory,
  loadSavedQueries,
  persistSavedQueries,
  upsertSavedQuery,
  updateSavedQuery as applySavedQueryUpdate,
  removeSavedQuery as dropSavedQuery,
  reorderSavedQueries as moveSavedQuery,
  loadSnippets,
  persistSnippets,
  upsertSnippet,
  removeSnippet as dropSnippet,
  mergeSnippets,
  type SavedQuery,
  type SqlSnippet,
} from "./sql";

// 一個開啟的表分頁
export interface OpenTab {
  key: string;        // connId:database:table 唯一鍵
  connId: string;
  database: string;
  table: string;
  view: "data" | "structure"; // 結構 / 資料 分頁
  objKind: string;    // "table" | "view"（視圖不可新增資料列）
}

// 產生下一個未使用的查詢分頁 id：沒有 home（__query__）就先補 home，否則往 :2、:3… 找空號。
// 全部關光後再按「+」會回到乾淨的 __query__，不會留下一路遞增的號碼。
export function nextQueryTabId(queryTabs: string[]): string {
  if (!queryTabs.includes("__query__")) return "__query__";
  let n = 2;
  while (queryTabs.includes(`__query__:${n}`)) n++;
  return `__query__:${n}`;
}

// 關閉分頁後的落點見 sshTabs.ts 的 landingKey（表 → 查詢 → SSH → 遠端桌面，共用一套順序）。
export type { SshTab } from "./sshTabs";
export type { RdTab } from "./rdTabs";
export type { CompareTab } from "./compareTabs";

type Keyed = readonly { key: string }[];

/** landingKey / tabOrder 的「工作區分頁」段：本機終端 → SSH 終端 → 遠端桌面 → 比對（與分頁列渲染順序一致）。 */
export function wsTabs(s: { localTabs: Keyed; sshTabs: Keyed; rdTabs: Keyed; compareTabs: Keyed }): { key: string }[] {
  return [...s.localTabs, ...s.sshTabs, ...s.rdTabs, ...s.compareTabs];
}

// 右側「詳細資料」面板目前選取的樹節點（單擊即選；對標 Navicat 物件資訊面板）。
export type SelectedNode =
  | { type: "connection"; connId: string }
  | { type: "database"; connId: string; db: string; kind: DbKind }
  | { type: "table"; connId: string; db: string; table: string; kind: DbKind; objKind: string };

// 「在物件總管中選取」的一次性請求（進階搜尋 → 側欄展開 + 捲動 + 選取）。
// nonce 每次遞增，讓側欄 effect 即使目標相同也重新觸發。
export interface RevealRequest {
  connId: string;
  db: string;
  table: string;
  objKind: string;
  nonce: number;
}

interface AppStore {
  // 已儲存的連線設定（持久化於磁碟，密碼存 OS keychain；啟動時載入清單）
  // 陣列順序＝側欄顯示順序（拖曳排序的真實來源）。
  connections: ConnectionConfig[];
  // 側欄群組（持久化於 connections.json）。陣列順序＝群組顯示順序。
  connGroups: ConnGroup[];
  // 目前已開啟連線的 id 集合
  connectedIds: Set<string>;
  // 唯讀連線（connId → true）：擋查詢編輯器寫入 / DDL 與資料格編輯，避免正式環境誤改。
  readonlyConns: ReadonlyMap;
  // 暫時解鎖中的唯讀連線（connId → 自動鎖回的 epoch ms）。不持久化：重開 App 一律是唯讀。
  tempUnlocks: Record<string, number>;
  // 當前選取的連線
  activeId: string | null;
  // 已開啟的表分頁
  tabs: OpenTab[];
  activeTabKey: string | null;
  // 查詢分頁（多開）：id 清單，home 為「__query__」、額外分頁為 __query__:2、:3…
  // 任一皆可關（含 home）；全部關光後 queryTabs 為空陣列，分頁列只剩「+」。
  queryTabs: string[];
  // 本機終端機分頁（鍵 __local__:<uuid>）。不進工作階段還原：shell 與 xterm buffer 不跨重啟。
  localTabs: LocalTab[];
  // SSH 終端機分頁（鍵 __ssh__:<uuid>）。不進工作階段還原：啟動時刻意不自動連線（同表分頁）。
  // xterm 實例、termId、連線狀態不放這裡（見 sshTerminals.ts），這裡只有「要連去哪」與標題。
  sshTabs: SshTab[];
  // 遠端桌面分頁（鍵 __rd__:<uuid>）。同 SSH：不進工作階段還原、畫面與連線狀態在 RdPane 裡。
  rdTabs: RdTab[];
  // 檔案 / 資料夾 / 二進位比對分頁（鍵 __cmp__:<uuid>）。不進工作階段還原；比對結果與連線在 ComparePane 裡。
  compareTabs: CompareTab[];
  // 由側欄「產生 SQL」送往查詢編輯器的待載入語句（消費後清空）。
  pendingSql: string | null;
  // 由側欄「查詢 log」設定；開新查詢分頁後由該分頁的 QueryPane 消費一次（自動展開 NlQueryBar）。
  pendingNlOpen: boolean;
  // 由命令面板（Ctrl+K）派給查詢分頁執行的 AI 動作 id（消費後清空）。
  // 命令面板住在側欄、AI 動作住在 QueryPane，兩者沒有共同祖先能直接呼叫，沿用 pendingSql 那套單次請求。
  pendingAiAction: string | null;
  // 待開啟新增列對話框的分頁鍵（右鍵「新增資料列」→ 開表後由該分頁消費）。
  pendingInsert: string | null;
  // 外鍵導覽：開啟被參照表並套用 col=value 篩選（開表後由該分頁消費）。
  pendingFilter: { key: string; column: string; value: string } | null;
  // 資料重載信號：key（connId:db:table）→ nonce，外部操作（如 TRUNCATE）後遞增以強制開啟中的資料頁重載。
  dataReload: Record<string, number>;
  // 側欄某個 database 節點的物件清單要重抓（分頁內的操作——例如 Docker 刪容器——改變了樹的內容）。
  // Sidebar 監看 nonce 變化後呼叫自己的 refreshTables；未展開的節點忽略。
  treeReload: { connId: string; db: string; nonce: number } | null;
  // 右側詳細資料面板目前選取的節點（單擊樹節點即更新）。
  selectedNode: SelectedNode | null;
  // 收藏查詢（全域，localStorage）：反應式 slice，側欄與各查詢分頁編輯器共用單一來源。
  savedQueries: SavedQuery[];
  // SQL 片段庫（含 builtin，反應式）：編輯器自動完成 + 管理 + 匯入後即時更新。
  snippets: SqlSnippet[];
  // 收藏查詢管理視窗開啟狀態（跨 Sidebar / QueryPane 觸發；null = 關閉）。
  // seedSql 非 null → 直接開「新增」編輯模式並預填 SQL；editName 非 null → 開該筆「編輯」模式。
  savedMgr: { seedSql: string | null; editName: string | null } | null;
  // 審查並執行對話框（查詢分頁工具列 / AI 助手的 SQL 區塊觸發；null = 關閉）。
  // nonce 讓「以審查並執行回滾」在對話框已開啟時換一份腳本也會重新掛載。
  reviewRun: (ReviewRunRequest & { nonce: number }) | null;
  /** 預存程序整合測試對話框的開啟請求（nonce 讓同一支程序再開一次也會重新掛載）。 */
  spTest: (SpTestRequest & { nonce: number }) | null;

  setConnections: (cs: ConnectionConfig[]) => void;
  setConnGroups: (gs: ConnGroup[]) => void;
  addConnection: (c: ConnectionConfig) => void;
  removeConnection: (id: string) => void;
  setActive: (id: string | null) => void;
  markConnected: (id: string) => void;
  markDisconnected: (id: string) => void;
  // 切換連線唯讀（持久化）。
  setConnReadonly: (id: string, ro: boolean) => void;
  // 唯讀連線暫時允許寫入 ms 毫秒，時間到自動鎖回；relockConn 立即鎖回。
  tempUnlockConn: (id: string, ms: number) => void;
  relockConn: (id: string) => void;

  openTable: (connId: string, database: string, table: string, view?: "data" | "structure", objKind?: string) => void;
  closeTab: (key: string) => void;
  closeOtherTabs: (key: string) => void;
  closeAllTabs: () => void;
  /**
   * 分頁右鍵的「關閉其他 / 全部關閉」：表、查詢、SSH 三種分頁一起算，只留 key（null = 全部關掉）。
   * 上面兩支只動表分頁，查詢分頁與終端機會留著——從使用者看就是「按了沒反應」。
   */
  closeAllTabsExcept: (key: string | null) => void;
  setActiveTab: (key: string) => void;
  // 多查詢分頁：新增一個查詢分頁並切過去 / 關閉某查詢分頁（任一皆可關，含第一個 home 分頁）。
  addQueryTab: () => void;
  // 開「新查詢分頁」並可帶入起始 SQL（由新分頁的 QueryPane 掛載後消費）與切換連線。
  // 供側欄節點 / Ctrl+N / 工具列「新查詢」共用：永遠開新分頁、不覆蓋現有編輯器內容。
  newQueryTab: (sql?: string, connId?: string) => void;
  closeQueryTab: (id: string) => void;
  // 關閉「其他」查詢分頁：只留指定 id。
  closeOtherQueryTabs: (id: string) => void;
  // 全部關閉查詢分頁（含 home）→ 分頁列只剩表分頁與「+」。
  closeAllQueryTabs: () => void;
  setTabView: (key: string, view: "data" | "structure") => void;
  // 物件被刪除時連帶關閉其分頁（沿用 markDisconnected 的清理慣例）。
  closeTableTab: (connId: string, database: string, table: string) => void;
  closeTablesUnder: (connId: string, database: string) => void;
  // 本機終端機分頁：開一個新 shell 分頁並切過去；關閉 / 關其他 / 全關 / 改名。
  openLocalTab: (tab: Omit<LocalTab, "key">) => string;
  closeLocalTab: (key: string) => void;
  closeOtherLocalTabs: (key: string) => void;
  closeAllLocalTabs: () => void;
  renameLocalTab: (key: string, title: string) => void;
  // SSH 終端機分頁：開一個新分頁並切過去（回傳鍵，供呼叫端接著開 SFTP 等）；關閉 / 關其他 / 全關 / 改名。
  openSshTab: (tab: Omit<SshTab, "key">) => string;
  closeSshTab: (key: string) => void;
  closeOtherSshTabs: (key: string) => void;
  closeAllSshTabs: () => void;
  renameSshTab: (key: string, title: string) => void;
  // 遠端桌面分頁：同 SSH 分頁的一組操作。
  openRdTab: (tab: Omit<RdTab, "key">) => string;
  closeRdTab: (key: string) => void;
  closeOtherRdTabs: (key: string) => void;
  closeAllRdTabs: () => void;
  renameRdTab: (key: string, title: string) => void;
  // 比對分頁：同一組操作，另加 update（啟動畫面選好兩邊 / 交換兩邊時改分頁內容）。
  openCompareTab: (tab: Omit<CompareTab, "key">) => string;
  updateCompareTab: (key: string, patch: Partial<Omit<CompareTab, "key">>) => void;
  closeCompareTab: (key: string) => void;
  closeOtherCompareTabs: (key: string) => void;
  closeAllCompareTabs: () => void;
  // 比對分頁的啟動畫面要開資料庫的結構 / 資料比對：對話框住在側欄，用一次性請求轉過去（nonce 讓同一個目標也重新觸發）。
  dbCompareRequest: { connId: string; db: string; kind: DbKind; nonce: number } | null;
  requestDbCompare: (req: { connId: string; db: string; kind: DbKind }) => void;
  clearDbCompareRequest: () => void;
  // 將一段 SQL 載入查詢編輯器並切到查詢分頁。
  requestQuery: (sql: string) => void;
  clearPendingSql: () => void;
  // 要求下一個掛載的 QueryPane 自動展開 NlQueryBar（側欄「查詢 log」用；消費後清空）。
  requestNlAutoOpen: () => void;
  clearPendingNlOpen: () => void;
  // 要求查詢分頁執行某個 AI 動作（命令面板用；必要時切 / 開查詢分頁）。
  requestAiAction: (id: string) => void;
  clearPendingAiAction: () => void;
  // 要求某分頁開啟新增列對話框（右鍵新增資料列）。
  requestInsert: (key: string) => void;
  clearPendingInsert: () => void;
  // 外鍵導覽：開啟被參照的資料表並套用 col=value 篩選。
  openTableFiltered: (connId: string, database: string, table: string, column: string, value: string) => void;
  clearPendingFilter: () => void;
  // 遞增某表的資料重載 nonce（TRUNCATE 後呼叫，使開啟中的資料頁重新查詢）。
  bumpDataReload: (connId: string, database: string, table: string) => void;
  requestTreeReload: (connId: string, db: string) => void;
  // 設定詳細資料面板選取的節點（null 清空）。
  selectNode: (node: SelectedNode | null) => void;
  // 「在物件總管中選取」：發出一次性 reveal 請求（側欄 effect 消費）。
  revealRequest: RevealRequest | null;
  revealInTree: (connId: string, db: string, table: string, objKind?: string) => void;

  // 收藏查詢 mutation（純轉換 → persist → set；對標 setConnReadonly）。
  addSavedQuery: (sq: SavedQuery) => void;             // 新增 / 同名覆蓋；蓋時間戳
  updateSavedQuery: (oldName: string, sq: SavedQuery) => void; // 編輯（可改名）
  removeSavedQuery: (name: string) => void;
  reorderSavedQueries: (from: number, to: number) => void;
  replaceSavedQueries: (list: SavedQuery[]) => void;   // 匯入用（整批取代）
  // 片段 mutation。
  addSnippet: (snip: SqlSnippet) => void;
  removeSnippet: (name: string) => void;
  replaceSnippets: (userList: SqlSnippet[]) => void;   // 匯入用；傳入使用者片段，內部 merge builtin
  // 開 / 關收藏查詢管理視窗。
  openSavedManager: (opts?: { seedSql?: string | null; editName?: string | null }) => void;
  closeSavedManager: () => void;
  openReviewRun: (req: ReviewRunRequest) => void;
  closeReviewRun: () => void;
  openSpTest: (req: SpTestRequest) => void;
  closeSpTest: () => void;
}

/** 開啟審查並執行的請求。sql 為已代入具名參數的腳本；database 空字串 = 由後端判斷目前資料庫。 */
export interface ReviewRunRequest {
  connId: string;
  database: string;
  sql: string;
  origin: "query" | "chat" | "compare";
  /** 產生備份或執行結束後呼叫（聊天室用來把結果掛回訊息）。 */
  onDone?: (outcome: ReviewRunOutcome) => void;
}

/** 預存程序整合測試：從程序右鍵（帶 routine）或資料庫右鍵（不帶）開啟。 */
export interface SpTestRequest {
  connId: string;
  database: string;
  routine?: string;
}

// 上次關掉 app 時開著的查詢分頁（含停在哪一個）。各分頁的編輯器內容自己從 localStorage 讀
// （見 App.tsx 的 loadPersistedSql），這裡只負責把「當時開著哪幾個分頁」擺回來。
const session = loadSession();

// 暫時解鎖的自動鎖回計時器（模組層，不進 store：計時器 handle 不該觸發 re-render）。
const relockTimers = new Map<string, ReturnType<typeof setTimeout>>();
function clearRelockTimer(id: string) {
  const h = relockTimers.get(id);
  if (h) clearTimeout(h);
  relockTimers.delete(id);
}

/** 唯讀狀態同步到後端（動態 import 避免 store ↔ api 靜態循環）。 */
function syncReadonlyToBackend(id: string, ro: boolean) {
  void import("./api").then(({ api }) => api.setConnReadonly(id, ro)).catch(() => {});
}

export const useStore = create<AppStore>((set) => ({
  connections: [],
  connGroups: [],
  connectedIds: new Set(),
  readonlyConns: loadReadonly(),
  tempUnlocks: {},
  activeId: null,
  tabs: [],
  // 表分頁不還原（要有實際連線才開得起來），故啟動時作用中分頁落在還原回來的查詢分頁上。
  activeTabKey: session.activeQueryTab,
  queryTabs: session.queryTabs,
  localTabs: [],
  sshTabs: [],
  rdTabs: [],
  compareTabs: [],
  dbCompareRequest: null,
  pendingSql: null,
  pendingNlOpen: false,
  pendingAiAction: null,
  pendingInsert: null,
  pendingFilter: null,
  dataReload: {},
  treeReload: null,
  selectedNode: null,
  revealRequest: null,
  savedQueries: loadSavedQueries(),
  snippets: loadSnippets(),
  savedMgr: null,
  reviewRun: null,
  spTest: null,

  setConnReadonly: (id, ro) => {
    // 同步到後端：唯讀不只是 UI 狀態，Mongo DDL / query 等指令通道也要擋。
    syncReadonlyToBackend(id, ro);
    set((s) => {
      // 明確切換會取代暫時解鎖（不論方向）。
      clearRelockTimer(id);
      const { [id]: _drop, ...tempUnlocks } = s.tempUnlocks;
      const next = setReadonlyFlag(s.readonlyConns, id, ro);
      persistReadonly(persistedReadonly(next, tempUnlocks));
      return { readonlyConns: next, tempUnlocks };
    });
  },
  tempUnlockConn: (id, ms) => {
    syncReadonlyToBackend(id, false);
    set((s) => {
      if (!s.readonlyConns[id] && !s.tempUnlocks[id]) return {};
      clearRelockTimer(id);
      relockTimers.set(id, setTimeout(() => useStore.getState().relockConn(id), ms));
      // 不呼叫 persistReadonly：存檔裡它仍是唯讀。
      return { readonlyConns: setReadonlyFlag(s.readonlyConns, id, false), tempUnlocks: { ...s.tempUnlocks, [id]: Date.now() + ms } };
    });
  },
  relockConn: (id) => {
    syncReadonlyToBackend(id, true);
    set((s) => {
      clearRelockTimer(id);
      if (!s.tempUnlocks[id]) return {};
      const { [id]: _drop, ...tempUnlocks } = s.tempUnlocks;
      return { readonlyConns: setReadonlyFlag(s.readonlyConns, id, true), tempUnlocks };
    });
  },
  setConnections: (cs) => set({ connections: cs }),
  setConnGroups: (gs) => set({ connGroups: gs }),
  // 既有連線就地取代、新連線接在尾端：陣列順序＝側欄顯示順序，編輯一下密碼就讓連線
  // 跳到清單最後會把拖曳排好的順序打亂（後端 upsert_in 也是同樣語意）。
  addConnection: (c) =>
    set((s) => {
      const i = s.connections.findIndex((x) => x.id === c.id);
      if (i < 0) return { connections: [...s.connections, c] };
      const next = s.connections.slice();
      // group_id 由排版指令維護，存連線的表單不帶它 → 沿用既有值，避免存個密碼就掉出群組。
      next[i] = { ...c, group_id: c.group_id ?? next[i].group_id ?? null };
      return { connections: next };
    }),
  removeConnection: (id) =>
    set((s) => ({
      connections: s.connections.filter((c) => c.id !== id),
      activeId: s.activeId === id ? null : s.activeId,
      selectedNode: s.selectedNode?.connId === id ? null : s.selectedNode,
    })),
  setActive: (id) => set({ activeId: id }),
  markConnected: (id) =>
    set((s) => ({ connectedIds: new Set(s.connectedIds).add(id) })),
  markDisconnected: (id) =>
    set((s) => {
      const next = new Set(s.connectedIds);
      next.delete(id);
      // 同時關閉該連線底下所有分頁
      const tabs = s.tabs.filter((t) => t.connId !== id);
      return {
        connectedIds: next,
        tabs,
        // 中斷連線後，該連線底下的資料庫 / 表節點已不可見，連帶清空詳細資料選取。
        selectedNode: s.selectedNode?.connId === id ? null : s.selectedNode,
        // 查詢分頁的 id 從不在 tabs 內；它們屬於仍連線的連線，
        // 中斷其他連線時應保留，不該把使用者踢離查詢編輯器。
        // SSH 分頁也不關：就算是從這條連線的 tunnel 設定開出來的，shell 由後端獨立持有，斷 DB 不該斷 shell。
        activeTabKey: landingKey(tabs, s.queryTabs, wsTabs(s), s.activeTabKey),
      };
    }),

  openTable: (connId, database, table, view = "data", objKind = "table") =>
    set((s) => {
      const key = `${connId}:${database}:${table}`;
      if (s.tabs.some((t) => t.key === key)) {
        // 已開啟：切到該分頁，並套用指定檢視（如從右鍵「設計表結構」直接進結構頁）。
        return { activeTabKey: key, tabs: s.tabs.map((t) => (t.key === key ? { ...t, view } : t)) };
      }
      const tab: OpenTab = { key, connId, database, table, view, objKind };
      return { tabs: [...s.tabs, tab], activeTabKey: key };
    }),
  closeTab: (key) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t.key !== key);
      return {
        tabs,
        // 沒有表分頁時退回第一個查詢分頁；查詢分頁也全關光則為 null（主區顯示空狀態）。
        activeTabKey: landingKey(tabs, s.queryTabs, wsTabs(s), s.activeTabKey === key ? null : s.activeTabKey),
      };
    }),
  // 關閉除 key 以外的所有表分頁；保留 key 並設為作用中。
  closeOtherTabs: (key) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t.key === key);
      return { tabs, activeTabKey: landingKey(tabs, s.queryTabs, wsTabs(s), key) };
    }),
  closeAllTabs: () => set((s) => ({ tabs: [], activeTabKey: landingKey([], s.queryTabs, wsTabs(s), null) })),
  // 移出 sshTabs 的終端機會卸載 SshTerminalPane，由它的清理斷線（與 closeAllSshTabs 同一條路）。
  closeAllTabsExcept: (key) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t.key === key);
      const queryTabs = s.queryTabs.filter((q) => q === key);
      const localTabs = s.localTabs.filter((t) => t.key === key);
      const sshTabs = s.sshTabs.filter((t) => t.key === key);
      const rdTabs = s.rdTabs.filter((t) => t.key === key);
      const compareTabs = s.compareTabs.filter((t) => t.key === key);
      return {
        tabs, queryTabs, localTabs, sshTabs, rdTabs, compareTabs,
        activeTabKey: landingKey(tabs, queryTabs, wsTabs({ localTabs, sshTabs, rdTabs, compareTabs }), key),
      };
    }),
  // 新增查詢分頁：產生不重複 id（無 home 時補 home，否則 __query__:N）並切過去。
  addQueryTab: () =>
    set((s) => {
      const id = nextQueryTabId(s.queryTabs);
      return { queryTabs: [...s.queryTabs, id], activeTabKey: id };
    }),
  // 開新查詢分頁並（可選）帶入起始 SQL / 切換連線：新分頁掛載後由其 QueryPane 消費 pendingSql 載入。
  // sql 為 undefined → 開乾淨空白分頁（pendingSql 設 null，不觸發清空/存歷史路徑）。
  newQueryTab: (sql, connId) =>
    set((s) => {
      const id = nextQueryTabId(s.queryTabs);
      return {
        queryTabs: [...s.queryTabs, id],
        activeTabKey: id,
        pendingSql: sql ?? null,
        activeId: connId ?? s.activeId,
      };
    }),
  // 關閉查詢分頁：任一分頁（含第一個 home「__query__」）皆可關，可一路關到零——
  // 分頁列只剩「+」，主區顯示空狀態，按「+」即回到乾淨的 home 分頁。
  // 關掉作用中者則切到相鄰查詢分頁，沒有查詢分頁時退回最後一個表分頁。
  closeQueryTab: (id) =>
    set((s) => {
      if (!s.queryTabs.includes(id)) return {};
      const queryTabs = s.queryTabs.filter((t) => t !== id);
      const preferred = s.activeTabKey === id ? (queryTabs[queryTabs.length - 1] ?? null) : s.activeTabKey;
      return { queryTabs, activeTabKey: landingKey(s.tabs, queryTabs, wsTabs(s), preferred) };
    }),
  // 關閉「其他」查詢分頁：只留指定 id（home 若非 id 亦一併關掉）。
  closeOtherQueryTabs: (id) =>
    set((s) => {
      // 作用中的是表 / SSH 分頁 → 不動它；否則（在某查詢分頁上）切到保留下來的 id。
      const onQueryTab = s.queryTabs.includes(s.activeTabKey ?? "");
      return { queryTabs: [id], activeTabKey: onQueryTab ? id : s.activeTabKey };
    }),
  // 全部關閉查詢分頁（含 home）→ 只剩表 / SSH 分頁；都沒有時主區顯示空狀態。
  closeAllQueryTabs: () =>
    set((s) => {
      const onQueryTab = s.queryTabs.includes(s.activeTabKey ?? "");
      return { queryTabs: [], activeTabKey: onQueryTab ? landingKey(s.tabs, [], wsTabs(s), null) : s.activeTabKey };
    }),
  // ---- 本機終端機分頁 ----（從 localTabs 移走即卸載 LocalTerminalPane，由它的清理關掉 PTY）
  openLocalTab: (tab) => {
    const key = newLocalTabKey();
    set((s) => ({ localTabs: [...s.localTabs, { ...tab, key }], activeTabKey: key }));
    return key;
  },
  closeLocalTab: (key) =>
    set((s) => {
      if (!s.localTabs.some((t) => t.key === key)) return {};
      const localTabs = s.localTabs.filter((t) => t.key !== key);
      const preferred = s.activeTabKey === key ? neighborSshKey(s.localTabs, key) : s.activeTabKey;
      return { localTabs, activeTabKey: landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, localTabs }), preferred) };
    }),
  closeOtherLocalTabs: (key) =>
    set((s) => {
      const localTabs = s.localTabs.filter((t) => t.key === key);
      const onLocal = s.localTabs.some((t) => t.key === s.activeTabKey);
      return { localTabs, activeTabKey: onLocal ? key : s.activeTabKey };
    }),
  closeAllLocalTabs: () =>
    set((s) => {
      const onLocal = s.localTabs.some((t) => t.key === s.activeTabKey);
      return { localTabs: [], activeTabKey: onLocal ? landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, localTabs: [] }), null) : s.activeTabKey };
    }),
  renameLocalTab: (key, title) =>
    set((s) => ({ localTabs: s.localTabs.map((t) => (t.key === key ? { ...t, title } : t)) })),
  // ---- SSH 終端機分頁 ----
  openSshTab: (tab) => {
    const key = newSshTabKey();
    set((s) => ({ sshTabs: [...s.sshTabs, { ...tab, key }], activeTabKey: key }));
    return key;
  },
  // 關掉作用中的 SSH 分頁 → 落到鄰居（右邊優先）；沒有鄰居才退回表 / 查詢分頁。
  closeSshTab: (key) =>
    set((s) => {
      if (!s.sshTabs.some((t) => t.key === key)) return {};
      const sshTabs = s.sshTabs.filter((t) => t.key !== key);
      const preferred = s.activeTabKey === key ? neighborSshKey(s.sshTabs, key) : s.activeTabKey;
      return { sshTabs, activeTabKey: landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, sshTabs }), preferred) };
    }),
  closeOtherSshTabs: (key) =>
    set((s) => {
      const sshTabs = s.sshTabs.filter((t) => t.key === key);
      const onSsh = s.sshTabs.some((t) => t.key === s.activeTabKey);
      return { sshTabs, activeTabKey: onSsh ? key : s.activeTabKey };
    }),
  closeAllSshTabs: () =>
    set((s) => {
      const onSsh = s.sshTabs.some((t) => t.key === s.activeTabKey);
      return { sshTabs: [], activeTabKey: onSsh ? landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, sshTabs: [] }), null) : s.activeTabKey };
    }),
  renameSshTab: (key, title) =>
    set((s) => ({ sshTabs: s.sshTabs.map((t) => (t.key === key ? { ...t, title } : t)) })),
  // ---- 遠端桌面分頁 ----（移出 rdTabs 的分頁會卸載 RdPane，由它的清理斷線）
  openRdTab: (tab) => {
    const key = newRdTabKey();
    set((s) => ({ rdTabs: [...s.rdTabs, { ...tab, key }], activeTabKey: key }));
    return key;
  },
  closeRdTab: (key) =>
    set((s) => {
      if (!s.rdTabs.some((t) => t.key === key)) return {};
      const rdTabs = s.rdTabs.filter((t) => t.key !== key);
      const preferred = s.activeTabKey === key ? neighborSshKey(s.rdTabs, key) : s.activeTabKey;
      return { rdTabs, activeTabKey: landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, rdTabs }), preferred) };
    }),
  closeOtherRdTabs: (key) =>
    set((s) => {
      const rdTabs = s.rdTabs.filter((t) => t.key === key);
      const onRd = s.rdTabs.some((t) => t.key === s.activeTabKey);
      return { rdTabs, activeTabKey: onRd ? key : s.activeTabKey };
    }),
  closeAllRdTabs: () =>
    set((s) => {
      const onRd = s.rdTabs.some((t) => t.key === s.activeTabKey);
      return { rdTabs: [], activeTabKey: onRd ? landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, rdTabs: [] }), null) : s.activeTabKey };
    }),
  renameRdTab: (key, title) =>
    set((s) => ({ rdTabs: s.rdTabs.map((t) => (t.key === key ? { ...t, title } : t)) })),
  // ---- 比對分頁 ----（移出 compareTabs 的分頁會卸載 ComparePane，由它的清理斷線、刪暫存檔）
  openCompareTab: (tab) => {
    const key = newCompareTabKey();
    set((s) => ({ compareTabs: [...s.compareTabs, { ...tab, key }], activeTabKey: key }));
    return key;
  },
  updateCompareTab: (key, patch) =>
    set((s) => ({ compareTabs: s.compareTabs.map((t) => (t.key === key ? { ...t, ...patch } : t)) })),
  closeCompareTab: (key) =>
    set((s) => {
      if (!s.compareTabs.some((t) => t.key === key)) return {};
      const compareTabs = s.compareTabs.filter((t) => t.key !== key);
      const preferred = s.activeTabKey === key ? neighborSshKey(s.compareTabs, key) : s.activeTabKey;
      return { compareTabs, activeTabKey: landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, compareTabs }), preferred) };
    }),
  closeOtherCompareTabs: (key) =>
    set((s) => {
      const compareTabs = s.compareTabs.filter((t) => t.key === key);
      const onCmp = s.compareTabs.some((t) => t.key === s.activeTabKey);
      return { compareTabs, activeTabKey: onCmp ? key : s.activeTabKey };
    }),
  closeAllCompareTabs: () =>
    set((s) => {
      const onCmp = s.compareTabs.some((t) => t.key === s.activeTabKey);
      return { compareTabs: [], activeTabKey: onCmp ? landingKey(s.tabs, s.queryTabs, wsTabs({ ...s, compareTabs: [] }), null) : s.activeTabKey };
    }),
  requestDbCompare: (req) => set((s) => ({ dbCompareRequest: { ...req, nonce: (s.dbCompareRequest?.nonce ?? 0) + 1 } })),
  clearDbCompareRequest: () => set({ dbCompareRequest: null }),
  // 設定待載入 SQL 並切到查詢分頁（QueryPane 掛載後消費）。作用中已是某查詢分頁則留在原分頁，
  // 否則（在表分頁）切到第一個查詢分頁；查詢分頁已全關光則現開一個承接。
  requestQuery: (sql) =>
    set((s) => {
      if (s.queryTabs.includes(s.activeTabKey ?? "")) return { pendingSql: sql };
      if (s.queryTabs.length) return { pendingSql: sql, activeTabKey: s.queryTabs[0] };
      const id = nextQueryTabId(s.queryTabs);
      return { pendingSql: sql, queryTabs: [id], activeTabKey: id };
    }),
  clearPendingSql: () => set({ pendingSql: null }),
  requestNlAutoOpen: () => set({ pendingNlOpen: true }),
  clearPendingNlOpen: () => set({ pendingNlOpen: false }),
  // 與 requestQuery 同一套落點邏輯：AI 動作的對象是編輯器內容，沒有查詢分頁就先開一個。
  requestAiAction: (id) =>
    set((s) => {
      if (s.queryTabs.includes(s.activeTabKey ?? "")) return { pendingAiAction: id };
      if (s.queryTabs.length) return { pendingAiAction: id, activeTabKey: s.queryTabs[0] };
      const tab = nextQueryTabId(s.queryTabs);
      return { pendingAiAction: id, queryTabs: [tab], activeTabKey: tab };
    }),
  clearPendingAiAction: () => set({ pendingAiAction: null }),
  requestInsert: (key) => set({ pendingInsert: key }),
  clearPendingInsert: () => set({ pendingInsert: null }),
  // 開啟（或切到）被參照表，並排入 col=value 篩選；TableView 掛載 / pendingFilter 變動時消費。
  openTableFiltered: (connId, database, table, column, value) =>
    set((s) => {
      const key = `${connId}:${database}:${table}`;
      const tabs = s.tabs.some((t) => t.key === key)
        ? s.tabs.map((t) => (t.key === key ? { ...t, view: "data" as const } : t))
        : [...s.tabs, { key, connId, database, table, view: "data" as const, objKind: "table" }];
      return { tabs, activeTabKey: key, pendingFilter: { key, column, value } };
    }),
  clearPendingFilter: () => set({ pendingFilter: null }),
  setActiveTab: (key) => set({ activeTabKey: key }),
  setTabView: (key, view) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.key === key ? { ...t, view } : t)),
    })),
  closeTableTab: (connId, database, table) =>
    set((s) => {
      const key = `${connId}:${database}:${table}`;
      const tabs = s.tabs.filter((t) => t.key !== key);
      return {
        tabs,
        activeTabKey: landingKey(tabs, s.queryTabs, wsTabs(s), s.activeTabKey === key ? null : s.activeTabKey),
      };
    }),
  closeTablesUnder: (connId, database) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => !(t.connId === connId && t.database === database));
      // 作用中分頁若被關閉，走共用落點（最後一個表分頁 → 第一個查詢分頁 → SSH），不再硬寫 __query__。
      return { tabs, activeTabKey: landingKey(tabs, s.queryTabs, wsTabs(s), s.activeTabKey) };
    }),
  requestTreeReload: (connId, db) =>
    set((s) => ({ treeReload: { connId, db, nonce: (s.treeReload?.nonce ?? 0) + 1 } })),
  bumpDataReload: (connId, database, table) =>
    set((s) => {
      const key = `${connId}:${database}:${table}`;
      return { dataReload: { ...s.dataReload, [key]: (s.dataReload[key] ?? 0) + 1 } };
    }),
  selectNode: (node) => set({ selectedNode: node }),
  revealInTree: (connId, db, table, objKind = "table") =>
    set((s) => ({
      revealRequest: { connId, db, table, objKind, nonce: (s.revealRequest?.nonce ?? 0) + 1 },
      activeId: connId, // 順帶選取該連線（selectedNode 由側欄 effect 補，需 kind）
    })),

  // ---- 收藏查詢 ----
  addSavedQuery: (sq) =>
    set((s) => {
      const now = Date.now();
      const stamped: SavedQuery = { ...sq, createdAt: sq.createdAt ?? now, updatedAt: now };
      const next = upsertSavedQuery(s.savedQueries, stamped);
      persistSavedQueries(next);
      return { savedQueries: next };
    }),
  updateSavedQuery: (oldName, sq) =>
    set((s) => {
      const stamped: SavedQuery = { ...sq, updatedAt: Date.now() };
      const next = applySavedQueryUpdate(s.savedQueries, oldName, stamped);
      persistSavedQueries(next);
      return { savedQueries: next };
    }),
  removeSavedQuery: (name) =>
    set((s) => {
      const next = dropSavedQuery(s.savedQueries, name);
      persistSavedQueries(next);
      return { savedQueries: next };
    }),
  reorderSavedQueries: (from, to) =>
    set((s) => {
      const next = moveSavedQuery(s.savedQueries, from, to);
      persistSavedQueries(next);
      return { savedQueries: next };
    }),
  replaceSavedQueries: (list) =>
    set(() => {
      persistSavedQueries(list);
      return { savedQueries: list };
    }),

  // ---- SQL 片段 ----
  addSnippet: (snip) =>
    set((s) => {
      const next = upsertSnippet(s.snippets, snip);
      persistSnippets(next);
      return { snippets: next };
    }),
  removeSnippet: (name) =>
    set((s) => {
      const next = dropSnippet(s.snippets, name);
      persistSnippets(next);
      return { snippets: next };
    }),
  replaceSnippets: (userList) =>
    set(() => {
      // userList 為使用者片段（不含 builtin）；mergeSnippets 疊回 builtin 並標記，persistSnippets 只存 diff。
      const next = mergeSnippets(userList);
      persistSnippets(next);
      return { snippets: next };
    }),

  openSavedManager: (opts) =>
    set({ savedMgr: { seedSql: opts?.seedSql ?? null, editName: opts?.editName ?? null } }),
  closeSavedManager: () => set({ savedMgr: null }),
  openReviewRun: (req) => set((s) => ({ reviewRun: { ...req, nonce: (s.reviewRun?.nonce ?? 0) + 1 } })),
  closeReviewRun: () => set({ reviewRun: null }),
  openSpTest: (req) => set((s) => ({ spTest: { ...req, nonce: (s.spTest?.nonce ?? 0) + 1 } })),
  closeSpTest: () => set({ spTest: null }),
}));

// 分頁清單 / 作用中分頁一有變動就寫回工作階段，下次啟動據此還原。
// queryTabs 與 activeTabKey 散在十幾條 mutation 裡（新增 / 關閉 / 關其他 / 全部關閉 / 切換，
// 還有 markDisconnected 與各 closeTab* 的落點計算），逐一插 persist 遲早漏掉一條；
// 訂閱一次涵蓋全部路徑，也涵蓋日後新增的路徑。
useStore.subscribe((s, prev) => {
  if (s.queryTabs !== prev.queryTabs) dropClosedQueryDrafts(s.queryTabs, s.connections);
  if (s.queryTabs === prev.queryTabs && s.activeTabKey === prev.activeTabKey) return;
  saveQueryTabSession(s.queryTabs, s.activeTabKey);
});

// 關掉的查詢分頁：草稿（所有連線）一併清掉——分頁 id 會被回收（關掉「查詢 2」再按「+」/ Ctrl+N
// 拿到的又是 __query__:2），留著會讓新分頁一掛上就是舊內容。清掉前先存進查詢歷史，誤關仍救得回來。
// 走同一個訂閱，單關 / 關其他 / 全部關閉一次涵蓋；仍開著的分頁草稿原樣保留，重開 app 照舊還原。
// 啟動時也跑一次：把改版前累積的孤兒草稿（沒有分頁承接卻躺在磁碟上的）收進歷史。
function dropClosedQueryDrafts(queryTabs: string[], connections: ConnectionConfig[]) {
  const removed = pruneQueryDrafts(queryTabs);
  if (!removed.length) return;
  let hist = loadQueryHistory();
  for (const d of removed) hist = pushQueryHistory(hist, d.sql, connections.find((c) => c.id === d.connId)?.name);
}
dropClosedQueryDrafts(session.queryTabs, []);

