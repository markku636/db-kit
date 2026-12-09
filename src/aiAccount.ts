import type { AgentAccount } from "./api";

// 訂閱帳號區塊的純邏輯：把 AgentAccount 對應成要顯示的狀態與按鈕。

export type AccountView = "unknown" | "not_installed" | "logged_out" | "logged_in";

/** 登入方式 → 顯示文字的 key（交給 t() 翻譯）。 */
export function methodLabelKey(method: AgentAccount["method"]): string | null {
  switch (method) {
    case "subscription":
      return "訂閱登入";
    case "api_key":
      return "API Key";
    case "env":
      return "環境變數";
    default:
      return null;
  }
}

export interface AccountActions {
  view: AccountView;
  install: boolean;
  login: boolean;
  switchAccount: boolean;
  logout: boolean;
}

/** 依帳號狀態決定顯示哪些按鈕；環境變數提供金鑰（can_logout=false）時不給登出。 */
export function accountActions(a: AgentAccount | null | undefined): AccountActions {
  if (!a) return { view: "unknown", install: false, login: false, switchAccount: false, logout: false };
  if (!a.installed) return { view: "not_installed", install: true, login: false, switchAccount: false, logout: false };
  if (!a.logged_in) return { view: "logged_out", install: false, login: true, switchAccount: false, logout: false };
  return { view: "logged_in", install: false, login: false, switchAccount: true, logout: a.can_logout };
}
