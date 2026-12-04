import { FolderOpen, SquareTerminal, type LucideIcon } from "lucide-react";
import type { RdProtocol } from "./rdTypes";
import { RD_META } from "./rdStatus";
import { KIND_META, KIND_CATEGORIES, type DbKind } from "./api";
import { kindIcon } from "./kindIcons";
import Icon from "./ui/Icon";
import { useT } from "./i18n";

// 連線類型選擇器（ConnectionDialog 用）：依 KIND_META.category 分組的按鈕格。
// 兩態設計——展開＝完整分組 grid（新增模式初始）；收合＝單列 chip + 「變更類型」（選定後 / 編輯模式），
// 讓表單區在多數時間不被 12+ 種類型的選擇器擠壓。空分類自動隱藏（新 kind 落地前不佔版面）。
// 未來種類 >16 時可在頂部加 fuzzyFilter 搜尋列，不動 dialog 本體。

/** 類型卡寬（px）。夠寬容得下最長的標籤（Elasticsearch）而不需截字。 */
const CARD_W = 92;
/** 單一分類一列最多幾張卡；超過就在該分類內換行。 */
const MAX_COLS = 4;
/** SSH 卡片的色標：與側欄 SSH 主機的終端機圖示同一個綠。 */
const SSH_COLOR = "#10b981";

interface Props {
  value: DbKind;
  /** 選定類型（呼叫端接 onKindChange 並收合）。 */
  onChange: (k: DbKind) => void;
  collapsed: boolean;
  onExpand: () => void;
  /**
   * 有給才多一個「遠端主機 → SSH / SFTP」分類（新增模式）。SSH 主機不是 DbKind：
   * 點下去由呼叫端改開 SSH 主機對話框，這裡不會變成選取狀態。
   */
  onPickSsh?: () => void;
  /** 「遠端主機 → FTP / FTPS」：同樣開主機對話框，預選 FTP。 */
  onPickFtp?: () => void;
  /** 同上，「遠端主機 → RDP / VNC / RustDesk」：呼叫端改開遠端桌面主機對話框（預選協定）。 */
  onPickRemoteDesktop?: (p: RdProtocol) => void;
  /** 「本機終端機」：不建立連線，直接開本機 shell 分頁（Windows / Linux / macOS）。 */
  onPickLocalTerminal?: () => void;
}

const RD_CARDS: { p: RdProtocol; label: string }[] = [
  { p: "rdp", label: "RDP" },
  { p: "vnc", label: "VNC / Mac" },
  { p: "rustdesk", label: "RustDesk" },
];

export default function KindPicker({ value, onChange, collapsed, onExpand, onPickSsh, onPickFtp, onPickRemoteDesktop, onPickLocalTerminal }: Props) {
  const t = useT();
  if (collapsed) {
    const m = KIND_META[value];
    const cat = KIND_CATEGORIES.find((c) => c.id === m.category);
    return (
      <div className="flex items-center gap-2 h-9 px-3 rounded border border-fg/10 bg-inset">
        <Icon icon={kindIcon(value)} size={14} style={{ color: m.color }} />
        <span className="text-sm font-medium">{m.label}</span>
        {cat && <span className="text-xs text-fg/40">{t(cat.label)}</span>}
        <button type="button" onClick={onExpand} className="ml-auto text-xs text-accent hover:underline">
          {t("變更類型")}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3" role="radiogroup" aria-label={t("連線類型")}>
      <div className="text-sm text-fg/50">{t("選擇要連線的資料庫類型")}</div>
      {/* 分類區塊「依內容寬度流動」而非各佔一整列：只有一種類型的分類（文件 / 鍵值 / 搜尋引擎 /
          其他）原本每個都吃掉滿版 4 欄的一整排，12 種類型累積下來比對話框高 —— 使用者得捲動才看得完
          （回報：「品類太多無法一次顯示」）。改成每個分類只佔自己需要的寬度、由 flex-wrap 併排，
          同樣的內容縮到約一半高度，一般視窗高度下一次看完。 */}
      <div className="flex flex-wrap gap-x-5 gap-y-3">
      {KIND_CATEGORIES.map((cat) => {
        const kinds = (Object.keys(KIND_META) as DbKind[])
          .filter((k) => KIND_META[k].category === cat.id)
          // 外部 gateway（external）：開源版無內建驅動，預設隱藏（__EXTERNAL__ 建置期開關）。
          .filter((k) => __EXTERNAL__ || k !== "external");
        if (kinds.length === 0) return null;
        return (
          <div key={cat.id}>
            <div className="text-[11px] uppercase tracking-wide text-fg/40 mb-1.5">{t(cat.label)}</div>
            {/* 卡片式類型格：圖示在上、標籤在下（Navicat / TablePlus 風）。卡寬固定，
                分類區塊因此有可量的內建寬度（＝外層 flex-wrap 能正確併排的前提）；
                一個分類超過 MAX_COLS 種類型才在區塊內換行。 */}
            <div
              className="grid gap-2.5"
              style={{ gridTemplateColumns: `repeat(${Math.min(kinds.length, MAX_COLS)}, ${CARD_W}px)` }}
            >
              {kinds.map((k) => (
                <KindCard
                  key={k}
                  label={KIND_META[k].label}
                  icon={kindIcon(k)}
                  color={KIND_META[k].color}
                  active={value === k}
                  onClick={() => onChange(k)}
                />
              ))}
            </div>
          </div>
        );
      })}
      {(onPickSsh || onPickFtp || onPickRemoteDesktop || onPickLocalTerminal) && (
        <div>
          <div className="text-[11px] uppercase tracking-wide text-fg/40 mb-1.5">{onPickLocalTerminal ? t("遠端主機 / 本機終端機") : t("遠端主機")}</div>
          <div className="grid gap-2.5"
            style={{ gridTemplateColumns: `repeat(${Math.min((onPickSsh ? 1 : 0) + (onPickFtp ? 1 : 0) + (onPickRemoteDesktop ? RD_CARDS.length : 0) + (onPickLocalTerminal ? 1 : 0), MAX_COLS)}, ${CARD_W}px)` }}>
            {onPickLocalTerminal && <KindCard label={t("本機終端機")} icon={SquareTerminal} color="#0ea5e9" active={false} onClick={onPickLocalTerminal} />}
            {onPickSsh && <KindCard label="SSH / SFTP" icon={SquareTerminal} color={SSH_COLOR} active={false} onClick={onPickSsh} />}
            {onPickFtp && <KindCard label="FTP / FTPS" icon={FolderOpen} color={SSH_COLOR} active={false} onClick={onPickFtp} />}
            {onPickRemoteDesktop && RD_CARDS.map(({ p, label }) => (
              <KindCard key={p} label={label} icon={RD_META[p].icon} color={RD_META[p].color} active={false} onClick={() => onPickRemoteDesktop(p)} />
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

function KindCard({ label, icon, color, active, onClick }: {
  label: string;
  icon: LucideIcon;
  color: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className="group flex flex-col items-center justify-center gap-2 h-[76px] rounded-lg border transition-all hover:-translate-y-0.5 hover:shadow-sm"
      style={{
        borderColor: active ? color : "rgb(var(--c-fg) / 0.12)",
        background: active ? color + "1a" : "rgb(var(--c-fg) / 0.02)",
      }}
    >
      <span
        className="flex items-center justify-center w-9 h-9 rounded-md transition-colors"
        style={{ background: color + (active ? "33" : "1f"), color }}
      >
        <Icon icon={icon} size={18} />
      </span>
      <span
        className="text-xs font-medium whitespace-nowrap"
        style={{ color: active ? color : "rgb(var(--c-fg) / 0.72)" }}
      >
        {label}
      </span>
    </button>
  );
}
