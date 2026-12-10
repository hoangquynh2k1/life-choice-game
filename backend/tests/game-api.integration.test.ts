import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createApp } from "../src/app.js";
import { AuthService } from "../src/auth/auth-service.js";
import { GameService } from "../src/game-service/service.js";
import { createCsrfToken } from "../src/http/game-auth.js";
import {
  createPrismaClient
} from "../src/storage/prisma.js";
import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryEvent,
  StoryManifest
} from "../src/story/types.js";

const enabled =
  process.env.RUN_DATABASE_INTEGRATION_TESTS === "1" &&
  Boolean(process.env.DATABASE_URL);
const skipReason = enabled
  ? false
  : "Set RUN_DATABASE_INTEGRATION_TESTS=1 and DATABASE_URL for PostgreSQL API integration tests.";
const csrfSecret = "api-integration-test-csrf-secret-32-bytes-minimum";
const trustedOrigin = "http://localhost:5173";

function loadJson<T>(relativePath: string): T {
  return JSON.parse(
    readFileSync(new URL(relativePath, import.meta.url), "utf8")
  ) as T;
}

const manifest = loadJson<StoryManifest>("../../story/storyManifest.json");
const events = loadJson<StoryEvent[]>("../../story/storyEvents.json");
const initializationConfig = loadJson<ExperimentalInitializationConfig>(
  "../../story/initializationConfig.json"
);
const personalProfiles = loadJson<PersonalOriginProfile[]>(
  "../../story/personalOrigins.json"
);
const familyProfiles = loadJson<FamilyContextProfile[]>(
  "../../story/familyProfiles.json"
);

type TestSession = { userId: string; cookie: string; csrfToken: string };

async function createTestSession(
  client: ReturnType<typeof createPrismaClient>
): Promise<TestSession> {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const user = await client.user.create({
    data: { phoneE164: `+1${suffix}`, pinHash: "test-only-hash" }
  });
  const rawToken = randomBytes(32).toString("base64url");
  const session = await client.authSession.create({
    data: {
      userId: user.id,
      tokenHash: createHash("sha256").update(rawToken).digest("hex"),
      expiresAt: new Date(Date.UTC(2030, 0, 1))
    }
  });
  return {
    userId: user.id,
    cookie: `life_session=${rawToken}`,
    csrfToken: createCsrfToken(csrfSecret, session.id, user.id)
  };
}

async function cleanUser(
  client: ReturnType<typeof createPrismaClient>,
  userId: string
): Promise<void> {
  const saves = await client.gameSave.findMany({
    where: { userId },
    select: { id: true }
  });
  const saveIds = saves.map((save) => save.id);
  await client.idempotencyRecord.deleteMany({ where: { userId } });
  if (saveIds.length > 0) {
    await client.reflectionEntry.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.journalEntry.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.gameSave.deleteMany({ where: { id: { in: saveIds } } });
  }
  await client.authSession.deleteMany({ where: { userId } });
  await client.user.delete({ where: { id: userId } });
}

function createApi(
  client: ReturnType<typeof createPrismaClient>
) {
  const service = new GameService({
    client,
    manifest,
    events,
    personalProfiles,
    familyProfiles,
    initializationConfig,
    entryAgeMonths: initializationConfig.storyAgeMonths,
    selectProfiles: (personal, family) => ({
      personalOriginProfileId: personal[0].id,
      familyProfileId: family[0].id
    }),
    clock: () => apiNow,
    idempotencyExpiresAt: (_operation, serverNow) =>
      new Date(serverNow.getTime() + 60_000)
  });
  const app = createApp({
    service,
    authService: new AuthService({
      client,
      gameService: service,
      csrfSecret,
      clock: () => apiNow
    }),
    auth: {
      client,
      csrfSecret,
      trustedOrigins: [trustedOrigin],
      cookieName: "life_session",
      clock: () => apiNow
    },
    clientAddress: () => "game-api-integration"
  });
  return { app, service };
}

let apiNow = new Date(Date.UTC(2026, 0, 1));

async function withApi(
  run: (
    baseUrl: string,
    client: ReturnType<typeof createPrismaClient>,
    users: TestSession[],
    service: GameService
  ) => Promise<void>
): Promise<void> {
  const client = createPrismaClient(process.env.DATABASE_URL!);
  const users: TestSession[] = [];
  apiNow = new Date(Date.UTC(2026, 0, 1));
  const runtime = createApi(client);
  const server = runtime.app.listen(0);
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const first = await createTestSession(client);
    users.push(first);
    const second = await createTestSession(client);
    users.push(second);
    await run(`http://127.0.0.1:${address.port}`, client, users, runtime.service);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
    for (const user of users) await cleanUser(client, user.userId);
    await client.$disconnect();
  }
}

function makeRequest(
  baseUrl: string,
  session: TestSession,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Cookie", session.cookie);
  if (init.method && init.method !== "GET") {
    headers.set("Origin", trustedOrigin);
    headers.set("X-CSRF-Token", session.csrfToken);
  }
  return fetch(`${baseUrl}/api${path}`, { ...init, headers });
}

test(
  "protects gameplay routes, validates strict requests, and replays idempotent choice responses",
  { skip: skipReason },
  async () => {
    await withApi(async (baseUrl, _client, [owner, other], service) => {
      const anonymous = await fetch(`${baseUrl}/api/game/state`);
      assert.equal(anonymous.status, 401);
      assert.equal(anonymous.headers.get("cache-control"), "no-store");

      const badOrigin = await fetch(`${baseUrl}/api/game/restart`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "wrong-origin",
          Origin: "https://attacker.example",
          Cookie: owner.cookie,
          "X-CSRF-Token": owner.csrfToken
        },
        body: "{}"
      });
      assert.equal(badOrigin.status, 403);
      assert.equal((await badOrigin.json()).error.code, "CSRF_INVALID");

      const badCsrf = await fetch(`${baseUrl}/api/game/restart`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "wrong-csrf",
          Origin: trustedOrigin,
          Cookie: owner.cookie,
          "X-CSRF-Token": "0".repeat(64)
        },
        body: "{}"
      });
      assert.equal(badCsrf.status, 403);

      const missingSave = await makeRequest(baseUrl, other, "/game/state");
      assert.equal(missingSave.status, 404);
      assert.equal((await missingSave.json()).error.code, "SAVE_NOT_FOUND");

      const started = await service.startNewLife(owner.userId, "fixture-initial-life");
      assert.equal(started.status, "ready");
      const earlyRestart = await makeRequest(baseUrl, owner, "/game/restart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "early-restart"
        },
        body: "{}"
      });
      assert.equal(earlyRestart.status, 409);
      assert.equal((await earlyRestart.json()).error.code, "RESTART_NOT_ALLOWED");

      const stateResponse = await makeRequest(baseUrl, owner, "/game/state");
      assert.equal(stateResponse.status, 200);
      const state = await stateResponse.json();
      assert.equal(state.save.id, started.save.id);
      assert.doesNotMatch(
        JSON.stringify(state),
        /"karma"|"burden"|"morality"|"wisdom"|"willpower"|"personalOriginProfileId"/
      );

      const invalidFields = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "extra-fields"
        },
        body: JSON.stringify({
          eventId: state.event.id,
          choiceId: "opt_a",
          nextEventId: "evt_ending_life_reflection",
          effects: { hidden: { karma: 1000 } }
        })
      });
      assert.equal(invalidFields.status, 400);
      assert.equal((await invalidFields.json()).error.code, "INVALID_REQUEST");

      const missingKey = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: state.event.id, choiceId: "opt_a" })
      });
      assert.equal(missingKey.status, 400);

      const invalidJson = await fetch(`${baseUrl}/api/game/restart`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "invalid-json",
          Origin: trustedOrigin,
          Cookie: owner.cookie,
          "X-CSRF-Token": owner.csrfToken
        },
        body: "{"
      });
      assert.equal(invalidJson.status, 400);

      const chooseHeaders = {
        "Content-Type": "application/json",
        "Idempotency-Key": "api-choice"
      };
      const chooseBody = JSON.stringify({
        eventId: state.event.id,
        choiceId: "opt_a"
      });
      const chosenResponse = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: chooseHeaders,
        body: chooseBody
      });
      assert.equal(chosenResponse.status, 200);
      const chosen = await chosenResponse.json();
      assert.equal(chosen.status, "waiting");
      assert.equal(chosen.event, null);
      assert.doesNotMatch(
        JSON.stringify(chosen),
        /"karma"|"burden"|"morality"|"wisdom"|"willpower"/
      );

      const replay = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: chooseHeaders,
        body: chooseBody
      });
      assert.equal(replay.status, 200);
      assert.deepEqual(await replay.json(), chosen);

      const reusedKey = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: chooseHeaders,
        body: JSON.stringify({ eventId: state.event.id, choiceId: "opt_b" })
      });
      assert.equal(reusedKey.status, 409);
      assert.equal((await reusedKey.json()).error.code, "IDEMPOTENCY_KEY_REUSED");

      const cooldown = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "new-during-cooldown"
        },
        body: JSON.stringify({ eventId: state.event.id, choiceId: "opt_b" })
      });
      assert.equal(cooldown.status, 409);
      const cooldownBody = await cooldown.json();
      assert.equal(cooldownBody.error.code, "COOLDOWN_ACTIVE");
      assert.equal(typeof cooldownBody.remainingMs, "number");
      assert.doesNotMatch(JSON.stringify(cooldownBody), /karma|burden|morality|wisdom|willpower/);
    });
  }
);

test(
  "serves only owned reflections and reveals hidden stats only in an ended summary",
  { skip: skipReason },
  async () => {
    await withApi(async (baseUrl, client, [owner, other], service) => {
      let state = await service.startNewLife(owner.userId, "fixture-reflection-life");

      for (let turn = 0; turn < 4; turn += 1) {
        assert.ok(state.event);
        const chosen = await makeRequest(baseUrl, owner, "/game/choose", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": `reflection-turn-${turn}`
          },
          body: JSON.stringify({ eventId: state.event.id, choiceId: "opt_a" })
        });
        assert.equal(chosen.status, 200);
        state = await chosen.json();
        if (state.nextAvailableAt) apiNow = new Date(state.nextAvailableAt);
        const current = await makeRequest(baseUrl, owner, "/game/state");
        assert.equal(current.status, 200);
        state = await current.json();
      }

      assert.ok(state.event);
      assert.equal(state.event.id, "evt_30_community_project");
      const reflectionRow = await client.reflectionEntry.findFirst({
        where: { saveId: state.save.id },
        include: { journalEntry: true }
      });
      assert.ok(reflectionRow);
      const reflectionPath = `/journal/reflections/${reflectionRow.journalEntryId}`;
      const foreignRead = await makeRequest(baseUrl, other, reflectionPath);
      assert.equal(foreignRead.status, 404);
      assert.equal((await foreignRead.json()).error.code, "REFLECTION_NOT_FOUND");

      const reflectionResponse = await makeRequest(baseUrl, owner, reflectionPath);
      assert.equal(reflectionResponse.status, 200);
      const reflection = await reflectionResponse.json();
      assert.equal(reflection.status, "viewed");
      assert.equal(reflection.trends[0].dimension, "morality");
      assert.doesNotMatch(
        JSON.stringify(reflection),
        /"karma":\d|"burden":\d|"morality":\d|"wisdom":\d|"willpower":\d|"delta"/
      );

      const endingResponse = await makeRequest(baseUrl, owner, "/game/choose", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "final-choice"
        },
        body: JSON.stringify({ eventId: state.event.id, choiceId: "opt_a" })
      });
      assert.equal(endingResponse.status, 200);
      const ended = await endingResponse.json();
      assert.equal(ended.status, "ended");
      assert.equal(ended.ending.id, "evt_ending_life_reflection");
      assert.deepEqual(ended.ending.highlights, []);
      assert.deepEqual(Object.keys(ended.ending.causalitySummary).sort(), [
        "burden",
        "karma",
        "morality",
        "willpower",
        "wisdom"
      ]);

      const restart = await makeRequest(baseUrl, owner, "/game/restart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "after-ending"
        },
        body: "{}"
      });
      assert.equal(restart.status, 201);
      const restarted = await restart.json();
      assert.notEqual(restarted.save.id, ended.save.id);
      const restartReplay = await makeRequest(baseUrl, owner, "/game/restart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "after-ending"
        },
        body: "{}"
      });
      assert.equal(restartReplay.status, 201);
      assert.deepEqual(await restartReplay.json(), restarted);
      assert.equal(
        await client.gameSave.count({
          where: { userId: owner.userId, isCurrent: true }
        }),
        1
      );
    });
  }
);

