// 本機終端機分頁：xterm ↔ 後端 PTY（portable-pty）。沒有 SSH 連線 / 認證，
// 資料與生命的接法和 DockerExecView 一樣（Channel 收 raw bytes、事件通知結束）。
import { useCallback, useEffect, useRef, useState } from "react";
import { Channel } from "@tauri-apps/api/core";
import { Eraser, RefreshCw } from "lucide-react";
import { api, onLocalTermExit } from "./api";
import XtermView, { channelBytes, type XtermHandle } from "./ui/XtermView";
import { Button } from "./ui/index";
import { useT } from "./i18n";
import type { LocalTab } from "./localTabs";
import { sshTail, termRegistry } from "./sshTerminals";
import { useAssistant } from "./assistant";
import { utf8ToB64 } from "./sshBytes";

type Status = "connecting" | "open" | "closed";

export default function LocalTerminalPane({ tab, active }: { tab: LocalTab; active: boolean }) {
  const t = useT();
  const [status, setStatus] = useState<Status>("connecting");
  const statusRef = useRef<Status>("connecting");
  statusRef.current = status;
  const xt = useRef<XtermHandle | null>(null);
  const termId = useRef<string | null>(null);
  const unlisten = useRef<(() => void) | null>(null);
  const gen = useRef(0);
  const taps = useRef<Set<(bytes: Uint8Array) => void>>(new Set());

  const close = useCallback(() => {
    gen.current += 1;
    unlisten.current?.();
    unlisten.current = null;
    const id = termId.current;
    termId.current = null;
    if (id) void api.localTermClose(id).catch(() => undefined);
    termRegistry.delete(tab.key);
    if (useAssistant.getState().terminal?.tabKey === tab.key) useAssistant.getState().publishTerminal(null);
  }, [tab.key]);

  const publish = useCallback(() => {
    const term = xt.current?.term;
    if (!term) return;
    const tail = sshTail(tab.key);
    useAssistant.getState().publishTerminal({
      tabKey: tab.key,
      termId: termId.current,
      title: tab.title,
      host: "localhost",
      user: "",
      connId: null,
      status: statusRef.current === "open" ? "connected" : statusRef.current === "connecting" ? "connecting" : "disconnected",
      os: /windows|powershell|cmd/i.test(tail) ? "Windows" : undefined,
      shell: undefined,
      cwd: null,
      lastCommand: null,
      lastOutput: null,
      tail,
      updatedAt: Date.now(),
    });
  }, [tab.key, tab.title]);

  const open = useCallback(async () => {
    close();
    const g = gen.current;
    const h = xt.current;
    if (!h) return;
    const term = h.term;
    h.fit();
    setStatus("connecting");
    const ch = new Channel<ArrayBuffer>();
    ch.onmessage = (m) => {
      if (gen.current !== g) return;
      const bytes = channelBytes(m);
      term.write(bytes);
      for (const fn of taps.current) fn(bytes);
      publish();
    };
    try {
      const id = await api.localTermOpen(term.cols, term.rows, tab.shell, ch);
      if (gen.current !== g) {
        void api.localTermClose(id).catch(() => undefined);
        return;
      }
      termId.current = id;
      setStatus("open");
      // 讓 AI 助手能讀畫面尾段（@term）、送指令（送到終端機 / 執行並回饋）。
      termRegistry.set(tab.key, {
        term,
        sendLine: async (line: string) => {
          const tid = termId.current;
          if (!tid || statusRef.current !== "open") throw new Error(t("本機終端機尚未連線"));
          await api.localTermSendLine(tid, line);
        },
        atSecretPrompt: () => false,
        tapData: (fn: (bytes: Uint8Array) => void) => { taps.current.add(fn); return () => { taps.current.delete(fn); }; },
        focus: () => term.focus(),
        reconnect: () => { void open(); },
        insertText: (text: string) => { const tid = termId.current; if (tid) void api.localTermWrite(tid, utf8ToB64(text)).catch(() => undefined); },
      });
      publish();
      if (active) term.focus();
      const un = await onLocalTermExit(id, () => {
        if (gen.current !== g) return;
        termId.current = null;
        setStatus("closed");
        term.write(`\r\n\x1b[90m── ${t("已結束")} · ${t("按 Enter 重新連線")} ──\x1b[0m\r\n`);
      });
      if (gen.current !== g) un();
      else unlisten.current = un;
    } catch (e: any) {
      if (gen.current !== g) return;
      setStatus("closed");
      term.write(`\r\n\x1b[91m${e?.message ?? String(e)}\x1b[0m\r\n`);
    }
  }, [active, close, t, publish, tab.key, tab.shell]);

  // 分頁被移出 store → 元件卸載 → 一定要關掉後端的 shell，不然會留孤兒行程。
  useEffect(() => close, [close]);

  // 切回這個分頁時重新 fit + 聚焦（DIV 之前是 display:none，量不到尺寸）。
  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => {
      xt.current?.fit();
      if (statusRef.current === "open") xt.current?.term.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [active]);

  const dot = status === "open" ? "bg-success" : status === "connecting" ? "bg-warning animate-pulse" : "bg-danger";

  return (
    <div className={active ? "flex-1 flex flex-col min-w-0 min-h-0" : "hidden"}>
      <div className="flex items-center gap-2 px-2 py-1 border-b border-fg/10 bg-bar text-xs">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} aria-hidden />
        <span className="text-fg/70 truncate">{tab.title}</span>
        <span className="text-fg/40 ml-auto">
          {status === "open" ? t("本機終端機已連線") : status === "connecting" ? t("正在啟動本機 shell…") : t("本機 shell 已結束")}
        </span>
        <Button variant="ghost" icon={Eraser} onClick={() => xt.current?.term.clear()}>{t("清除")}</Button>
        <Button variant="ghost" icon={RefreshCw} onClick={() => void open()}>{t("重新連線")}</Button>
      </div>
      <XtermView
        autoFocus={active}
        className="flex-1 p-1 bg-inset"
        onData={(b64) => {
          const id = termId.current;
          if (id) void api.localTermWrite(id, b64).catch(() => undefined);
          // shell 結束後按 Enter 直接重開（與 Docker exec 一致）。
          else if (statusRef.current === "closed" && b64 === "DQ==") void open();
        }}
        onResize={(cols, rows) => {
          const id = termId.current;
          if (id) void api.localTermResize(id, cols, rows).catch(() => undefined);
        }}
        onReady={(h) => {
          xt.current = h;
          void open();
          return () => { xt.current = null; };
        }}
      />
    </div>
  );
}
