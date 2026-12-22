// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import path from "node:path";
import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, transformWithOxc, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function serviceWorkerPlugin(): Plugin {
  return {
    name: "chisel-service-worker",
    apply: "build" as const,
    async generateBundle() {
      const source = readFileSync(
        path.resolve(import.meta.dirname, "src/sw.ts"),
        "utf8",
      );
      const result = await transformWithOxc(source, "sw.ts", { lang: "ts" });
      this.emitFile({ type: "asset", fileName: "sw.js", source: result.code });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerPlugin()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8090",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
