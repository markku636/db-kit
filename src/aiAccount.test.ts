import { describe, it, expect } from "vitest";
import type { AgentAccount } from "./api";
import { accountActions, methodLabelKey } from "./aiAccount";

const base: AgentAccount = {
  provider: "claude", installed: true, logged_in: true, method: "subscription",
  email: null, plan: null, org: null, can_logout: true, note: null,
};

describe("methodLabelKey", () => {
  it("對應各登入方式", () => {
    expect(methodLabelKey("subscription")).toBe("訂閱登入");
    expect(methodLabelKey("api_key")).toBe("API Key");
    expect(methodLabelKey("env")).toBe("環境變數");
    expect(methodLabelKey(null)).toBeNull();
  });
});

describe("accountActions", () => {
  it("未載入", () => expect(accountActions(null).view).toBe("unknown"));
  it("未安裝只給安裝", () => {
    const r = accountActions({ ...base, installed: false, logged_in: false });
    expect(r).toMatchObject({ view: "not_installed", install: true, login: false });
  });
  it("未登入只給登入", () => {
    const r = accountActions({ ...base, logged_in: false });
    expect(r).toMatchObject({ view: "logged_out", login: true, logout: false });
  });
  it("已登入給切換與登出", () => {
    expect(accountActions(base)).toMatchObject({ view: "logged_in", switchAccount: true, logout: true });
  });
  it("環境變數不給登出", () => {
    expect(accountActions({ ...base, method: "env", can_logout: false }).logout).toBe(false);
  });
});
