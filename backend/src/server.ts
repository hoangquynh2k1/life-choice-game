import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRuntimeApp } from "./http/runtime.js";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

const port = Number(process.env.BACKEND_PORT ?? 3001);
const runtime = createRuntimeApp();

const server = runtime.app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});

server.on("close", () => {
  void runtime.close();
});
