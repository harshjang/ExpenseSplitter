import { defineConfig } from "vite";

export default defineConfig({
  root: "frontend",
  server: { proxy: { "/api": `http://127.0.0.1:${process.env.E2E_API_PORT || "5000"}` } },
  build: { outDir: "dist", emptyOutDir: true },
});
