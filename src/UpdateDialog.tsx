import { useEffect, useRef, useState } from "react";
import { Channel } from "@tauri-apps/api/core";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { Button, Modal } from "./ui/index";
import { toast, uiConfirm } from "./ui";
import { api, type UpdateInstallKind, type UpdateProgress, type UpdateSupport } from "./api";
import { TextBlock } from "./MarkdownLite";
import { dismissVersion, useUpdateDialog } from "./updateCheck";
import { useT } from "./i18n";
import { APP_NAME } from "./brand";

// 有新版時的更新對話框：更新內容（Release 說明）+「立即更新」。後端 update_install 從 GitHub Release
// 下載這台電腦用的安裝檔、驗 SHA-256 後安裝：Windows 安裝版啟動安裝程式後關閉 App、裝完由安裝程式重新開啟；
// Windows 免安裝版（portable）、Linux（AppImage / .deb / .rpm）與 macOS（.app）在後端裝好，再由 App
// 自己重新啟動。.deb / .rpm 通常不用密碼（套件裡的更新小幫手有 polkit 規則），沒有規則時才提醒會要求輸入
// 系統管理員密碼。不支援自動安裝的（開發版 / 放在不可寫資料夾的免安裝版 / macOS 上換不了 .app）只給「前往下載」。

type Phase =
  | { kind: "idle" }
  | { kind: "downloading"; downloaded: number; total: number }
  | { kind: "installing" }
  | { kind: "launching" }
  | { kind: "failed"; message: string };

/** 後端自己裝好再重新啟動的安裝方式（不是交給安裝程式）：Windows 免安裝版、Linux、macOS。 */
const SELF_INSTALL = new Set<UpdateInstallKind>(["portable", "appimage", "deb", "rpm", "macos"]);

function mb(n: number): string {
  return (n / 1024 / 1024).toFixed(1);
}

function errText(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return String(e);
}

export default function UpdateDialog() {
  const t = useT();
  const info = useUpdateDialog((s) => s.info);
  const close = useUpdateDialog((s) => s.close);
  // undefined = 還在問後端；null = 不支援自動安裝。
  const [support, setSupport] = useState<UpdateSupport | null | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  // 取消下載時，後端的 update_install 會以「更新已取消」 reject；別把它當成錯誤顯示。
  const cancelling = useRef(false);
  useEffect(() => {
    let alive = true;
    api.updateSupport().then((k) => { if (alive) setSupport(k ?? null); }).catch(() => { if (alive) setSupport(null); });
    return () => { alive = false; };
  }, []);
  if (!info) return null;

  const busy = phase.kind === "downloading" || phase.kind === "installing" || phase.kind === "launching";
  const selfInstall = !!support && SELF_INSTALL.has(support.kind);
  const password = !!support?.password;
  // 下載中可以取消：先問一次，確認後叫後端停止下載（不會安裝、也不會關 App），再關對話框。
  // 安裝中 / 準備重開真的不能關——這時關視窗只會讓更新裝一半。
  const later = async () => {
    if (phase.kind === "installing" || phase.kind === "launching") {
      // 這兩個階段真的不能關（裝一半 / 安裝程式已啟動），但至少要告訴使用者為什麼 X 沒反應。
      toast.info(t("正在安裝更新，請等更新完成"));
      return;
    }
    if (phase.kind === "downloading") {
      const ok = await uiConfirm(t("正在下載更新，確定要取消嗎？"), {
        title: t("取消更新"),
        confirmText: t("取消下載"),
        danger: true,
      });
      if (!ok) return;
      cancelling.current = true;
      await api.updateCancel().catch(() => {});
      setPhase({ kind: "idle" });
    }
    // 手動從「關於」/標題列開的也算「稍後」：別等下輪自動檢查又跳同一版。
    dismissVersion(info.version);
    close();
  };
  const install = async () => {
    cancelling.current = false;
    setPhase({ kind: "downloading", downloaded: 0, total: 0 });
    const ch = new Channel<UpdateProgress>();
    ch.onmessage = (p) =>
      setPhase((cur) => {
        if (cur.kind !== "downloading") return cur;
        return p.installing ? { kind: "installing" } : { kind: "downloading", downloaded: p.downloaded, total: p.total };
      });
    try {
      await api.updateInstall(info.version, ch);
      setPhase({ kind: "launching" });
    } catch (e) {
      if (cancelling.current) {
        cancelling.current = false;
        return;
      }
      setPhase({ kind: "failed", message: errText(e) });
    }
  };
  const openPage = () => api.openExternal(info.url).catch(() => {});
  const pct = phase.kind === "downloading" && phase.total > 0 ? Math.min(100, (phase.downloaded / phase.total) * 100) : null;

  return (
    <Modal
      open
      onClose={later}
      title={t("有新版 v{version}", { version: info.version })}
      icon={RefreshCw}
      size="md"
      noMaximize
      dismissOnBackdrop={false}
      bodyClassName="p-5 space-y-3 overflow-auto"
      footer={
        <>
          <Button variant="secondary" className="mr-auto" icon={ExternalLink} onClick={openPage}>{t("在 GitHub 查看")}</Button>
          <Button variant="secondary" data-update-later="" disabled={phase.kind === "installing" || phase.kind === "launching"}
            onClick={() => void later()}>
            {phase.kind === "downloading" ? t("取消下載") : t("稍後")}
          </Button>
          {support === null ? (
            <Button variant="primary" icon={Download} onClick={openPage}>{t("前往下載")}</Button>
          ) : (
            <Button variant="primary" icon={Download} data-update-install="" loading={busy} disabled={support === undefined || busy}
              onClick={() => void install()}>
              {phase.kind === "failed" ? t("重試") : t("立即更新")}
            </Button>
          )}
        </>
      }
    >
      <div className="text-sm text-fg/70" data-update-current="">
        {t("目前版本 v{current}，最新版本 v{latest}", { current: __APP_VERSION__, latest: info.version })}
      </div>
      {info.notes?.trim() ? (
        <div className="max-h-[45vh] overflow-auto rounded border border-fg/10 bg-fg/[0.03] px-3 py-2 select-text" data-update-notes="">
          <TextBlock text={info.notes.trim()} />
        </div>
      ) : null}
      {support === null && (
        <div className="text-sm text-fg/60" data-update-manual="">
          {t("這個版本的 {app} 無法自動安裝更新（開發版，或放在沒有寫入權限的資料夾），請下載新版自行安裝。", { app: APP_NAME })}
        </div>
      )}
      {support && phase.kind === "idle" && (
        <div className="text-xs text-fg/50" data-update-hint="">
          {selfInstall
            ? t("按「立即更新」會下載新版並確認檔案完整，裝好後 {app} 會重新開啟。", { app: APP_NAME })
            : t("按「立即更新」會下載安裝檔並確認檔案完整，接著關閉 {app} 進行安裝，裝完自動重新開啟。", { app: APP_NAME })}
          {password && " " + t("安裝時系統會要求輸入系統管理員密碼。")}
        </div>
      )}
      {phase.kind === "downloading" && (
        <div className="space-y-1" data-update-progress="">
          <div className="h-1.5 rounded bg-fg/10 overflow-hidden">
            <div className={`h-full bg-accent ${pct === null ? "w-1/3 animate-pulse" : ""}`} style={pct === null ? undefined : { width: `${pct}%` }} />
          </div>
          <div className="text-xs text-fg/60 tabular-nums">
            {phase.total > 0
              ? t("下載中 {done} / {total} MB", { done: mb(phase.downloaded), total: mb(phase.total) })
              : t("下載中 {done} MB", { done: mb(phase.downloaded) })}
          </div>
        </div>
      )}
      {phase.kind === "installing" && (
        <div className="text-sm text-fg/70" data-update-installing="">
          {password
            ? t("正在安裝：請在系統跳出的視窗輸入系統管理員密碼。")
            : t("正在安裝…")}
        </div>
      )}
      {phase.kind === "launching" && (
        <div className="text-sm text-success" data-update-launching="">
          {selfInstall
            ? t("更新完成：{app} 即將重新開啟。", { app: APP_NAME })
            : t("已啟動安裝程式：{app} 即將關閉，更新完成後會自動重新開啟。", { app: APP_NAME })}
        </div>
      )}
      {phase.kind === "failed" && <div className="text-sm text-danger break-words" data-update-error="">{phase.message}</div>}
    </Modal>
  );
}
