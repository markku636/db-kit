import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 版本號單一事實來源：讀 package.json（打包腳本 build-installer.ps1 會把
// package.json / tauri.conf.json / Cargo.toml 三者同步），於建置期注入成 __APP_VERSION__。
const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf-8"),
) as { version: string };

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Windows 上 Rust 增量建置會鎖住 target/ 內的執行檔，Vite 的檔案監看若掃進去會
    // 以 EBUSY 直接讓 dev server 崩潰（tauri dev 同時在跑 cargo）。Rust 端由 Tauri CLI 監控。
    watch: { ignored: ["**/src-tauri/**"] },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // 外部 gateway（External）連線類型的顯示開關。開源版預設不顯示（無內建驅動，選了也僅回 Unsupported）；
    // 提供私有 gateway 驅動的下游打包可設 DBKIT_EXTERNAL=1 於建置期開啟。
    __EXTERNAL__: JSON.stringify(process.env.DBKIT_EXTERNAL === "1"),
  },
  // noVNC 1.7（遠端桌面 VNC 分頁）的 core/util/browser.js 有 top-level await（偵測 WebCodecs H.264），
  // Vite 預設的建置目標不吃；es2022 起支援。WebView2（Chromium）與 macOS 12+ 的 WKWebView 都在範圍內。
  optimizeDeps: { esbuildOptions: { target: "es2022" } },
  build: {
    target: "es2022",
    rollupOptions: {
      // 兩個頁面：主視窗（index.html）與 SFTP 獨立視窗（sftp.html，只載 SFTP 面板，不帶主介面）。
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        sftp: fileURLToPath(new URL("./sftp.html", import.meta.url)),
      },
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          // CodeMirror 全家桶（含 @lezer 語法樹核心）獨立一包：只有 lazy 的
          // SqlEditor / MongoQueryEditor 等 chunk 依賴它，不進 initial load。
          if (/@codemirror|@uiw|@lezer|[\\/]node_modules[\\/]codemirror/.test(id)) return "codemirror";
          // xterm.js 全家桶獨立一包：只有 lazy 的 SshTerminalPane 依賴它，沒開終端機就不下載。
          if (/[\\/]node_modules[\\/]@xterm[\\/]/.test(id)) return "xterm";
          // noVNC 獨立一包：只有 lazy 的 VncView 依賴它，沒開 VNC 分頁就不下載。
          if (/[\\/]node_modules[\\/]@novnc[\\/]/.test(id)) return "novnc";
          // React 核心獨立一包：快取穩定（App 改版時 vendor chunk hash 不變）。
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react-vendor";
        },
      },
    },
    chunkSizeWarningLimit: 700,
  },
});
