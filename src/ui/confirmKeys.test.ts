import { describe, it, expect } from "vitest";
import { cycleConfirmFocus, defaultConfirmFocusIndex } from "./confirmKeys";

describe("確認對話框的鍵盤導航", () => {
  it("左右鍵在按鈕間移動，首尾循環", () => {
    expect(cycleConfirmFocus(0, 2, "ArrowRight")).toBe(1);
    expect(cycleConfirmFocus(1, 2, "ArrowRight")).toBe(0);
    expect(cycleConfirmFocus(1, 2, "ArrowLeft")).toBe(0);
    expect(cycleConfirmFocus(0, 2, "ArrowLeft")).toBe(1);
  });

  it("三選一對話框（取消 / alt / 確認）也照順序循環", () => {
    expect(cycleConfirmFocus(0, 3, "ArrowRight")).toBe(1);
    expect(cycleConfirmFocus(2, 3, "ArrowRight")).toBe(0);
    expect(cycleConfirmFocus(0, 3, "ArrowLeft")).toBe(2);
  });

  it("沒有按鈕時不回傳有效索引，異常索引先正規化再移動", () => {
    expect(cycleConfirmFocus(0, 0, "ArrowRight")).toBe(-1);
    expect(cycleConfirmFocus(-1, 2, "ArrowRight")).toBe(0);
  });

  it("一般對話框聚焦主動作，危險操作聚焦取消", () => {
    expect(defaultConfirmFocusIndex(false, 2)).toBe(1);
    expect(defaultConfirmFocusIndex(false, 3)).toBe(2);
    expect(defaultConfirmFocusIndex(true, 2)).toBe(0);
    expect(defaultConfirmFocusIndex(true, 3)).toBe(0);
    expect(defaultConfirmFocusIndex(false, 0)).toBe(-1);
  });
});
