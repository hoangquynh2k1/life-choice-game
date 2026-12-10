import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "../app.js";
import { GameService, type ProfileSelection } from "../game-service/service.js";
import { createPrismaClient } from "../storage/prisma.js";
import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryEvent,
  StoryManifest
} from "../story/types.js";
import type { GameApiOptions } from "./game-routes.js";

function readStoryFile<T>(name: string): T {
  const file = new URL(`../../../story/${name}`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(file), "utf8")) as T;
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} must be configured before gameplay APIs can start.`);
  }
  return value;
}

function requiredPositiveInteger(name: string): number {
  const raw = requiredEnvironment(name);
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive safe integer.`);
  }
  return parsed;
}

function configuredProfileSelection(): ProfileSelection {
  return {
    personalOriginProfileId: requiredEnvironment("PERSONAL_ORIGIN_PROFILE_ID"),
    familyProfileId: requiredEnvironment("FAMILY_PROFILE_ID")
  };
}

export function createRuntimeApp() {
  const databaseUrl = requiredEnvironment("DATABASE_URL");
  const csrfSecret = requiredEnvironment("CSRF_SECRET");
  const trustedOrigins = requiredEnvironment("TRUSTED_WEB_ORIGINS")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const idempotencyRetentionMs = requiredPositiveInteger(
    "IDEMPOTENCY_RETENTION_MS"
  );
  const personalProfiles = readStoryFile<PersonalOriginProfile[]>("personalOrigins.json");
  const familyProfiles = readStoryFile<FamilyContextProfile[]>("familyProfiles.json");
  const manifest = readStoryFile<StoryManifest>("storyManifest.json");
  const events = readStoryFile<StoryEvent[]>("storyEvents.json");
  const initializationConfig = readStoryFile<ExperimentalInitializationConfig>(
    "initializationConfig.json"
  );
  const client = createPrismaClient(databaseUrl);
  const service = new GameService({
    client,
    manifest,
    events,
    personalProfiles,
    familyProfiles,
    initializationConfig,
    entryAgeMonths: initializationConfig.storyAgeMonths,
    selectProfiles: () => configuredProfileSelection(),
    clock: () => new Date(),
    idempotencyExpiresAt: (_operation, serverNow) =>
      new Date(serverNow.getTime() + idempotencyRetentionMs)
  });
  const auth: GameApiOptions["auth"] = {
    client,
    csrfSecret,
    trustedOrigins,
    cookieName: process.env.NODE_ENV === "production"
      ? "__Host-life_session"
      : "life_session"
  };
  return {
    app: createApp({ service, auth }),
    async close() {
      await client.$disconnect();
    }
  };
}

