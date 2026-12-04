// 確認對話框的鍵盤導航（uiConfirm / uiChoose 共用）。
// 抽成純函式：UI 只負責把焦點移過去，順序規則可以單獨測。

/** 按左 / 右鍵後的下一個按鈕索引；首尾循環，count <= 0 回 -1（沒有按鈕可.focus）。 */
export function cycleConfirmFocus(current: number, count: number, key: "ArrowLeft" | "ArrowRight"): number {
  if (count <= 0) return -1;
  const cur = ((current % count) + count) % count;
  return key === "ArrowRight" ? (cur + 1) % count : (cur - 1 + count) % count;
}

/**
 * 打開對話框時預設聚焦的按鈕：
 * - 一般情況聚焦主動作（Enter 直接確認）；
 * - 危險操作聚焦取消，Enter 不會誤刪 / 誤中斷。
 * 按鈕順序是 [取消, alt?, 確認]，數量至少 2。
 */
export function defaultConfirmFocusIndex(danger: boolean, count: number): number {
  if (count <= 0) return -1;
  return danger ? 0 : count - 1;
}
