import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// App version always comes from package.json (exposed to the UI as __APP_VERSION__).
const appVersion = (
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version?: string }
).version || "0.0.0";

// Tauri expects a fixed dev port and ignores src-tauri changes.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = (env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  return {
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    clearScreen: false,
    server: {
      port: 5173,
      strictPort: true,
      // Browser dev: same-origin /ph-api → real API (avoids CORS to VPS).
      proxy: {
        "/ph-api": {
          target: apiTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ph-api/, ""),
        },
      },
    },
    optimizeDeps: { include: ["pdfjs-dist/legacy/build/pdf.mjs"] },
    envPrefix: ["VITE_", "TAURI_ENV_*"],
    build: {
      target: "es2021",
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (
              id.includes("/node_modules/react/") ||
              id.includes("/node_modules/react-dom/") ||
              id.includes("/node_modules/scheduler/")
            ) {
              return "vendor-react";
            }
            if (
              id.includes("/node_modules/pdf-lib/") ||
              id.includes("/node_modules/@pdf-lib/") ||
              id.includes("/node_modules/pako/")
            ) {
              return "vendor-pdf-lib";
            }
            if (id.includes("/node_modules/pdfjs-dist/")) {
              return "vendor-pdfjs";
            }
            if (id.includes("/node_modules/lucide-react/")) {
              return "vendor-icons";
            }
            if (id.includes("/node_modules/qrcode/")) {
              return "vendor-qrcode";
            }
            if (id.includes("/node_modules/jsqr/")) {
              return "vendor-jsqr";
            }
            if (id.includes("/node_modules/@tauri-apps/")) {
              return "vendor-tauri";
            }
          },
        },
      },
    },
  };
});
