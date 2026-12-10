import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const prismaCli = resolve(backendDirectory, "../node_modules/prisma/build/index.js");
const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://life_choice_dev:change-me-local-only@localhost:5432/life_choice_game?schema=public";

// Prisma config requires a URL even though client generation does not connect to it.
const result = spawnSync(
  process.execPath,
  [prismaCli, "generate", "--schema", "prisma/schema.prisma"],
  {
    cwd: backendDirectory,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit"
  }
);

if (result.error) {
  throw result.error;
}
process.exitCode = result.status ?? 1;
