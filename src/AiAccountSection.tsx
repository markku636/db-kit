import { useCallback, useEffect, useRef, useState } from "react";
import { LogIn, LogOut, RefreshCw, SquareTerminal, UserRound } from "lucide-react";
import { api, type AgentAccount, type AgentProvider } from "./api";
import { PROVIDERS } from "./aiProvider";
import { accountActions, methodLabelKey } from "./aiAccount";
import { useT } from "./i18n";
import { toast, uiConfirm } from "./ui";
import { Button, Icon } from "./ui/index";

const CLI_PROVIDERS = PROVIDERS.filter((p) => p.kind === "cli");

const errMsg = (e: unknown) => (e as { message?: string })?.message ?? String(e);

// 訂閱帳號：Claude Code / OpenAI Codex 兩個 CLI 的綁定、切換與登出。
// 登入 / 安裝在另一個終端機視窗進行，使用者切回 App 時（window focus）自動重讀帳號。
function AccountRow({ id, label, cli, open }: { id: AgentProvider; label: string; cli: string; open: boolean }) {
  const t = useT();
  const [account, setAccount] = useState<AgentAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  // 已開過終端機、正在等使用者完成：才需要監聽視窗聚焦。
  const [waiting, setWaiting] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async (): Promise<AgentAccount | null> => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const a = await api.agentAccount(id);
      if (my === seq.current) setAccount(a);
      return a;
    } catch (e) {
      if (my === seq.current) toast.error(errMsg(e));
      return null;
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  // 切回 App 就重讀；登入完成才停止等待。「切換帳號」開窗時本來就是已登入，
  // 所以不能看到 logged_in 就收掉監聽，一定要等聚焦後重讀過一次。
  useEffect(() => {
    if (!waiting) return;
    const onFocus = () => {
      void refresh().then((a) => {
        if (accountActions(a).view === "logged_in") setWaiting(false);
      });
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [waiting, refresh]);

  const openTerminal = async (action: "install" | "login") => {
    setBusy(true);
    try {
      await api.agentSetupTerminal(id, action);
      setWaiting(true);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    const ok = await uiConfirm(
      t("登出後，這台電腦上的 {cli} CLI 會一起登出（你自己在終端機執行 {cli} 時用的是同一份憑證）。確定要登出 {name} 嗎？", { cli, name: label }),
      { title: t("登出 {name}", { name: label }), danger: true, confirmText: t("登出") },
    );
    if (!ok) return;
    setBusy(true);
    try {
      setAccount(await api.agentLogout(id));
      toast.success(t("已登出 {name}", { name: label }));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const act = accountActions(account);
  const methodKey = account ? methodLabelKey(account.method) : null;

  return (
    <div className="rounded border border-fg/10 px-3 py-2 space-y-1.5">
      <div className="flex items-center gap-2 min-w-0">
        <Icon icon={UserRound} size={14} className="text-fg/50 shrink-0" />
        <span className="text-xs font-medium">{label}</span>
        {loading && !account ? (
          <span className="text-[11px] text-fg/50">{t("偵測中…")}</span>
        ) : act.view === "logged_in" && account ? (
          <>
            <span className="text-[11px] text-fg/80 truncate" title={account.email ?? undefined}>
              {account.email ?? t("已登入")}
            </span>
            {account.plan && (
              <span className="rounded bg-accent/15 border border-accent/40 px-1.5 text-[10px] shrink-0">{account.plan}</span>
            )}
            {account.org && <span className="text-[11px] text-fg/45 truncate">{account.org}</span>}
            {methodKey && <span className="text-[10px] text-fg/50 shrink-0">· {t(methodKey)}</span>}
          </>
        ) : act.view === "not_installed" ? (
          <span className="text-[11px] text-fg/50">{t("未安裝")}</span>
        ) : act.view === "logged_out" ? (
          <span className="text-[11px] text-fg/50">{t("尚未登入")}</span>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          {act.install && (
            <Button variant="secondary" icon={SquareTerminal} disabled={busy} onClick={() => void openTerminal("install")}>
              {t("安裝")}
            </Button>
          )}
          {act.login && (
            <Button variant="primary" icon={LogIn} disabled={busy} onClick={() => void openTerminal("login")}>
              {t("登入並綁定訂閱")}
            </Button>
          )}
          {act.switchAccount && (
            <Button variant="secondary" icon={LogIn} disabled={busy} onClick={() => void openTerminal("login")}>
              {t("切換帳號")}
            </Button>
          )}
          {act.logout && (
            <Button variant="ghost" icon={LogOut} disabled={busy} onClick={() => void logout()}>
              {t("登出")}
            </Button>
          )}
        </div>
      </div>

      {account?.note && <div className="text-[11px] text-fg/50">{account.note}</div>}
      {waiting && <div className="text-[11px] text-fg/60">{t("已開啟終端機視窗，完成後切回這裡會自動更新。")}</div>}

      <div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-1 text-[11px] text-fg/45 hover:text-fg/70 underline disabled:opacity-50"
        >
          <Icon icon={RefreshCw} size={10} />
          {loading ? t("偵測中…") : t("重新整理")}
        </button>
      </div>
    </div>
  );
}

export default function AiAccountSection({ open }: { open: boolean }) {
  const t = useT();
  return (
    <section className="space-y-3 border-t border-fg/10 pt-4">
      <div className="text-xs font-medium text-fg/70">{t("訂閱帳號")}</div>
      <div className="space-y-2">
        {CLI_PROVIDERS.map((p) => (
          <AccountRow key={p.id} id={p.id} label={p.label} cli={p.cli} open={open} />
        ))}
      </div>
    </section>
  );
}
