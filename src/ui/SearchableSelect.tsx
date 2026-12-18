// 可搜尋下拉：外觀沿用 Select（原生 select 無法可靠地依名稱篩選長清單），
// 展開後提供搜尋框與 ↑↓ / Enter / Esc 鍵盤操作。供資料庫等可搜尋清單使用。
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Search } from "lucide-react";
import Icon from "./Icon";

export interface SearchableSelectOption {
  value: string;
  label: string;
}

export interface SearchableSelectProps {
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  title?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  disabled?: boolean;
}

export default function SearchableSelect({
  value,
  options,
  onChange,
  ariaLabel,
  title,
  searchPlaceholder,
  emptyText,
  className = "",
  disabled = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hi, setHi] = useState(0);
  const btnRef = useRef<HTMLButtonElement>(null);
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  // 只在展開瞬間重設搜尋字與反白位置；父層重繪換了 options 陣列身分時不應清掉輸入中的關鍵字。
  useEffect(() => {
    if (!open) return;
    setQuery("");
    const idx = options.findIndex((o) => o.value === value);
    setHi(idx >= 0 ? idx : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = (refocus = false) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };

  const pick = (v: string) => {
    onChange(v);
    close(true);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length) setHi((i) => (i + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length) setHi((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = filtered[hi] ?? filtered[0];
      if (opt) pick(opt.value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  };

  // 篩選結果變短時把反白索引夾回範圍內。
  useEffect(() => {
    if (hi >= filtered.length) setHi(0);
  }, [filtered.length, hi]);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        title={title}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="relative w-full h-7 pl-2.5 pr-7 text-left appearance-none rounded bg-inset border border-fg/10 text-xs text-fg outline-none cursor-pointer transition-colors hover:bg-fg/5 focus:border-accent/60 focus:ring-2 focus:ring-accent/20 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className="block truncate">{selected ? selected.label : value}</span>
        <Icon
          icon={ChevronDown}
          size={14}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-fg/40"
        />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[89]" onClick={() => close()} />
          <div className="absolute left-0 mt-1 z-[90] w-[260px] max-w-[min(80vw,320px)] bg-elevated border border-fg/10 rounded-lg shadow-2xl py-1">
            <div className="px-2 pb-1 border-b border-fg/10">
              <div className="relative">
                <Icon icon={Search} size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg/35" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setHi(0); }}
                  onKeyDown={onKey}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder ?? ariaLabel}
                  className="w-full h-7 pl-6 pr-2 rounded bg-inset border border-fg/10 text-xs outline-none focus:border-accent/60"
                />
              </div>
            </div>
            <div role="listbox" className="max-h-[280px] overflow-auto py-0.5">
              {filtered.length === 0 && (
                <div className="px-3 py-2 text-xs text-fg/40">{emptyText ?? searchPlaceholder ?? ""}</div>
              )}
              {filtered.map((o, i) => {
                const isSelected = o.value === value;
                return (
                  <button
                    key={o.value || "__default__"}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHi(i)}
                    onClick={() => pick(o.value)}
                    className={`block w-full text-left px-3 py-1.5 text-xs truncate ${
                      i === hi ? "bg-fg/10 text-fg" : isSelected ? "text-accent" : "text-fg/80"
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
