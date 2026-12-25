import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:4710" } },
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { include: ["testes/**/*.test.ts"], environment: "node", testTimeout: 20000, hookTimeout: 30000 },
} as any);
