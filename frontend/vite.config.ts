import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const env = loadEnv(mode, projectRoot, "");
  const backendPort = env.BACKEND_PORT ?? "3001";
  const frontendPort = Number(env.FRONTEND_PORT ?? 5173);

  return {
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      port: frontendPort,
      strictPort: true,
      proxy: {
        "/api": `http://127.0.0.1:${backendPort}`
      }
    }
  };
});
