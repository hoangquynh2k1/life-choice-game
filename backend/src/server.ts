import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "./app.js";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

const port = Number(process.env.BACKEND_PORT ?? 3001);

app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});
