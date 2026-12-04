import { describe, it, expect } from "vitest";
import { LOCAL_TAB_PREFIX, isLocalTabKey, newLocalTabKey } from "./localTabs";

describe("本機終端分頁鍵", () => {
  it("前綴 + uuid，且每次都不同", () => {
    const a = newLocalTabKey();
    const b = newLocalTabKey();
    expect(a.startsWith(LOCAL_TAB_PREFIX)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("只認完整的前綴，不把 SSH / 空前綴算進來", () => {
    expect(isLocalTabKey(newLocalTabKey())).toBe(true);
    expect(isLocalTabKey(LOCAL_TAB_PREFIX)).toBe(false);
    expect(isLocalTabKey("__ssh__:abc")).toBe(false);
    expect(isLocalTabKey(123)).toBe(false);
  });
});
