import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  // Empty inline config so Vite ignores the postcss.config.mjs of the parent D:\Code folder.
  css: { postcss: {} },
  build: { outDir: "../agent/public", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:4747", "/pair": "http://localhost:4747" } },
});
