// 本機終端機分頁的純邏輯（鍵的形狀 / 產生）：與 sshTabs 分開，讓 store / App 共用的順序
// 只要把 localTabs 加進 workspace 那段即可，不必在別處重新判斷前綴。

/** 本機終端分頁鍵前綴；後面接 uuid（可以同時開好幾個 shell）。 */
export const LOCAL_TAB_PREFIX = "__local__:";

export interface LocalTab {
  key: string;
  title: string;
  /** `local_term_shells` 的 shell id；未指定 = 後端預設 shell。 */
  shell?: string;
}

export function isLocalTabKey(v: unknown): v is string {
  return typeof v === "string" && v.startsWith(LOCAL_TAB_PREFIX) && v.length > LOCAL_TAB_PREFIX.length;
}

export function newLocalTabKey(): string {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return LOCAL_TAB_PREFIX + id;
}
