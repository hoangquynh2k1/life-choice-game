import assert from "node:assert/strict";
import argon2 from "argon2";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createApp } from "../src/app.js";
import { AuthService } from "../src/auth/auth-service.js";
import { rateLimitKey } from "../src/auth/login-rate-limit.js";
import { GameService } from "../src/game-service/service.js";
import { createPrismaClient } from "../src/storage/prisma.js";
import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryEvent,
  StoryManifest
} from "../src/story/types.js";
import type { Request } from "express";

const enabled =
  process.env.RUN_DATABASE_INTEGRATION_TESTS === "1" &&
  Boolean(process.env.DATABASE_URL);
const skipReason = enabled
  ? false
  : "Set RUN_DATABASE_INTEGRATION_TESTS=1 and DATABASE_URL for PostgreSQL auth integration tests.";
const csrfSecret = "auth-integration-test-csrf-secret-32-bytes-minimum";
const trustedOrigin = "http://localhost:5173";
const fixedNow = new Date(Date.UTC(2026, 0, 1));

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

function createApplication(client: ReturnType<typeof createPrismaClient>) {
  const gameService = new GameService({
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
    clock: () => new Date(fixedNow),
    idempotencyExpiresAt: (_operation, serverNow) =>
      new Date(serverNow.getTime() + 60_000)
  });
  const authService = new AuthService({
    client,
    gameService,
    csrfSecret,
    clock: () => new Date(fixedNow)
  });
  return createApp({
    service: gameService,
    authService,
    auth: {
      client,
      csrfSecret,
      trustedOrigins: [trustedOrigin],
      cookieName: "life_session",
      clock: () => new Date(fixedNow)
    },
    clientAddress: (request: Request) =>
      request.get("x-test-client") ??
      request.ip ??
      request.socket.remoteAddress ??
      "unknown"
  });
}

type TestHarness = {
  baseUrl: string;
  client: ReturnType<typeof createPrismaClient>;
  login: (
    phone: string,
    pin: string,
    clientAddress: string,
    origin?: string
  ) => Promise<Response>;
  phoneNumbers: Set<string>;
  ipKeys: Set<string>;
};

async function withAuthApi(
  run: (harness: TestHarness) => Promise<void>
): Promise<void> {
  const client = createPrismaClient(process.env.DATABASE_URL!);
  const phoneNumbers = new Set<string>();
  const ipKeys = new Set<string>();
  const server = createApplication(client).listen(0);
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;
    await run({
      baseUrl,
      client,
      phoneNumbers,
      ipKeys,
      async login(phone, pin, clientAddress, origin = trustedOrigin) {
        phoneNumbers.add(phone);
        ipKeys.add(clientAddress);
        return fetch(`${baseUrl}/api/auth/login-or-register`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: origin,
            "X-Test-Client": clientAddress
          },
          body: JSON.stringify({ phone, pin })
        });
      }
    });
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
    const users = phoneNumbers.size > 0
      ? await client.user.findMany({
          where: { phoneE164: { in: [...phoneNumbers] } },
          select: { id: true }
        })
      : [];
    for (const user of users) {
      const saves = await client.gameSave.findMany({
        where: { userId: user.id },
        select: { id: true }
      });
      const saveIds = saves.map((save) => save.id);
      await client.idempotencyRecord.deleteMany({ where: { userId: user.id } });
      if (saveIds.length > 0) {
        await client.reflectionEntry.deleteMany({ where: { saveId: { in: saveIds } } });
        await client.journalEntry.deleteMany({ where: { saveId: { in: saveIds } } });
        await client.gameSave.deleteMany({ where: { id: { in: saveIds } } });
      }
      await client.authSession.deleteMany({ where: { userId: user.id } });
      await client.user.delete({ where: { id: user.id } });
    }
    const bucketHashes = [
      ...[...phoneNumbers].map((phone) => rateLimitKey(csrfSecret, "phone", phone)),
      ...[...ipKeys].map((ip) => rateLimitKey(csrfSecret, "ip", ip))
    ];
    if (bucketHashes.length > 0) {
      await client.authRateLimitBucket.deleteMany({
        where: { keyHash: { in: bucketHashes } }
      });
    }
    await client.$disconnect();
  }
}

function randomPhone(): string {
  return `+8490${randomInt(0, 10_000_000).toString().padStart(7, "0")}`;
}

function sessionCookie(response: Response): string {
  const header = response.headers.get("set-cookie");
  assert.ok(header);
  const match = header.match(/(?:^|;\s*)life_session=([A-Za-z0-9_-]{43})(?:;|$)/);
  assert.ok(match);
  return `life_session=${match[1]}`;
}

function csrfHeaders(
  cookie: string,
  csrfToken: string,
  extra: Record<string, string> = {}
): Headers {
  const headers = new Headers(extra);
  headers.set("Cookie", cookie);
  headers.set("Origin", trustedOrigin);
  headers.set("X-CSRF-Token", csrfToken);
  return headers;
}

test(
  "registers with Argon2id, creates the first life and session, then supports me and logout",
  { skip: skipReason },
  async () => {
    await withAuthApi(async ({ baseUrl, client, login }) => {
      const phone = randomPhone();
      const pin = "0042";
      const registered = await login(phone, pin, randomUUID());
      assert.equal(registered.status, 201);
      assert.equal(registered.headers.get("cache-control"), "no-store");
      const registrationBody = await registered.json();
      assert.equal(registrationBody.kind, "registered");
      assert.equal(registrationBody.user.phoneMasked.endsWith(phone.slice(-3)), true);
      assert.equal("phoneVerified" in registrationBody.user, false);
      assert.doesNotMatch(
        JSON.stringify(registrationBody),
        /"karma"|"burden"|"morality"|"wisdom"|"willpower"|"personalOriginProfileId"|"familyProfileId"/
      );

      const cookie = sessionCookie(registered);
      const rawToken = cookie.slice("life_session=".length);
      const cookieHeader = registered.headers.get("set-cookie")!;
      assert.match(cookieHeader, /HttpOnly/i);
      assert.match(cookieHeader, /SameSite=Lax/i);
      assert.match(cookieHeader, /Path=\//i);
      assert.match(cookieHeader, /Max-Age=604800/i);
      assert.doesNotMatch(cookieHeader, /;\s*Secure(?:;|$)/i);

      const user = await client.user.findUniqueOrThrow({
        where: { phoneE164: phone }
      });
      assert.match(user.pinHash, /^\$argon2id\$/);
      assert.equal(await argon2.verify(user.pinHash, pin), true);
      assert.equal(user.pinHash.includes(pin), false);
      const save = await client.gameSave.findFirstOrThrow({
        where: { userId: user.id, isCurrent: true }
      });
      assert.ok(personalProfiles.some((profile) => profile.id === save.personalOriginProfileId));
      assert.ok(familyProfiles.some((profile) => profile.id === save.familyProfileId));
      assert.equal(save.storyAgeMonths, initializationConfig.storyAgeMonths);
      assert.equal(await client.gameSave.count({ where: { userId: user.id } }), 1);
      const session = await client.authSession.findFirstOrThrow({
        where: { userId: user.id }
      });
      assert.equal(
        session.tokenHash,
        createHash("sha256").update(rawToken).digest("hex")
      );
      assert.notEqual(session.tokenHash, rawToken);
      assert.equal(
        session.expiresAt.getTime(),
        Date.parse(registrationBody.serverTime) + 7 * 24 * 60 * 60 * 1000
      );

      const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: cookie }
      });
      assert.equal(meResponse.status, 200);
      const me = await meResponse.json();
      assert.deepEqual(me.user, registrationBody.user);
      assert.equal(me.csrfToken, registrationBody.csrfToken);
      assert.equal("sessionToken" in me, false);

      const prematureRestart = await fetch(`${baseUrl}/api/game/restart`, {
        method: "POST",
        headers: csrfHeaders(cookie, me.csrfToken, {
          "Content-Type": "application/json",
          "Idempotency-Key": "early-restart"
        }),
        body: "{}"
      });
      assert.equal(prematureRestart.status, 409);
      assert.equal((await prematureRestart.json()).error.code, "RESTART_NOT_ALLOWED");
      assert.equal(await client.gameSave.count({ where: { userId: user.id } }), 1);

      const logout = await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: csrfHeaders(cookie, me.csrfToken)
      });
      assert.equal(logout.status, 204);
      assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0/i);
      assert.ok((await client.authSession.findUniqueOrThrow({
        where: { id: session.id }
      })).revokedAt);
      const afterLogout = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: cookie }
      });
      assert.equal(afterLogout.status, 401);
    });
  }
);

test(
  "logs in existing accounts, rejects wrong PIN without exposing account details, and enforces phone lockout",
  { skip: skipReason },
  async () => {
    await withAuthApi(async ({ baseUrl, client, login }) => {
      const phone = randomPhone();
      const ipKey = randomUUID();
      const first = await login(phone, "1234", ipKey);
      assert.equal(first.status, 201);
      const userBefore = await client.user.findUniqueOrThrow({
        where: { phoneE164: phone }
      });
      const anotherIp = randomUUID();
      const anotherIpLogin = await login(phone, "1234", anotherIp);
      assert.equal(anotherIpLogin.status, 200);
      assert.equal((await anotherIpLogin.json()).kind, "logged_in");
      const failedMessages: string[] = [];
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const wrong = await login(phone, "9999", ipKey);
        assert.equal(wrong.status, 401);
        const body = await wrong.json();
        assert.equal(body.error.code, "INVALID_CREDENTIALS");
        failedMessages.push(body.error.message);
        assert.doesNotMatch(JSON.stringify(body), /pinHash|phoneE164|tokenHash/);
      }
      assert.equal(new Set(failedMessages).size, 1);
      const locked = await login(phone, "1234", ipKey);
      assert.equal(locked.status, 429);
      assert.equal((await locked.json()).error.code, "RATE_LIMITED");
      assert.ok(Number(locked.headers.get("retry-after")) > 0);

      const lockedFromAnotherIp = await login(phone, "1234", anotherIp);
      assert.equal(lockedFromAnotherIp.status, 429);
      const userAfter = await client.user.findUniqueOrThrow({
        where: { phoneE164: phone }
      });
      assert.equal(userAfter.id, userBefore.id);
      assert.equal(await client.gameSave.count({ where: { userId: userBefore.id } }), 1);
    });
  }
);

test(
  "limits login requests by IP and returns 429 after the approved threshold",
  { skip: skipReason },
  async () => {
    await withAuthApi(async ({ login }) => {
      const phone = randomPhone();
      const ipKey = randomUUID();
      assert.equal((await login(phone, "1234", ipKey)).status, 201);
      for (let attempt = 0; attempt < 9; attempt += 1) {
        const response = await login(phone, "1234", ipKey);
        assert.equal(response.status, 200);
      }
      const limited = await login(phone, "1234", ipKey);
      assert.equal(limited.status, 429);
      assert.equal((await limited.json()).error.code, "RATE_LIMITED");
      assert.ok(Number(limited.headers.get("retry-after")) > 0);
    });
  }
);

test(
  "serializes concurrent registration for one phone without creating duplicate current lives",
  { skip: skipReason },
  async () => {
    await withAuthApi(async ({ client, login }) => {
      const phone = randomPhone();
      const [first, second] = await Promise.all([
        login(phone, "2468", randomUUID()),
        login(phone, "2468", randomUUID())
      ]);
      assert.deepEqual(
        [first.status, second.status].sort(),
        [200, 201]
      );
      const user = await client.user.findUniqueOrThrow({
        where: { phoneE164: phone }
      });
      assert.equal(await client.user.count({ where: { phoneE164: phone } }), 1);
      assert.equal(
        await client.gameSave.count({ where: { userId: user.id, isCurrent: true } }),
        1
      );
      assert.equal(await client.gameSave.count({ where: { userId: user.id } }), 1);
      assert.equal(await client.authSession.count({ where: { userId: user.id } }), 2);
    });
  }
);

test(
  "rejects login CSRF and invalid PIN formats; checks expired and revoked sessions",
  { skip: skipReason },
  async () => {
    await withAuthApi(async ({ baseUrl, client, login }) => {
      const phone = randomPhone();
      for (const [origin, fetchSite] of [
        [undefined, undefined],
        ["https://attacker.example", "cross-site"]
      ]) {
        const headers = new Headers({ "Content-Type": "application/json" });
        if (origin) headers.set("Origin", origin);
        if (fetchSite) headers.set("Sec-Fetch-Site", fetchSite);
        const response = await fetch(`${baseUrl}/api/auth/login-or-register`, {
          method: "POST",
          headers,
          body: JSON.stringify({ phone, pin: "1234" })
        });
        assert.equal(response.status, 403);
        assert.equal((await response.json()).error.code, "CSRF_INVALID");
      }
      assert.equal(await client.user.count({ where: { phoneE164: phone } }), 0);

      const invalidPin = await login(phone, "١٢٣٤", randomUUID());
      assert.equal(invalidPin.status, 400);
      assert.equal((await invalidPin.json()).error.code, "INVALID_REQUEST");
      const registered = await login(phone, "1234", randomUUID());
      assert.equal(registered.status, 201);
      const userId = (await client.user.findUniqueOrThrow({
        where: { phoneE164: phone },
        select: { id: true }
      })).id;

      const cookie = sessionCookie(registered);
      const session = await client.authSession.findFirstOrThrow({
        where: { userId },
        orderBy: { createdAt: "desc" }
      });
      await client.authSession.update({
        where: { id: session.id },
        data: { expiresAt: new Date(fixedNow.getTime() - 1) }
      });
      const expired = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: cookie }
      });
      assert.equal(expired.status, 401);

      const loggedIn = await login(phone, "1234", randomUUID());
      assert.equal(loggedIn.status, 200);
      const revokedCookie = sessionCookie(loggedIn);
      const activeSession = await client.authSession.findFirstOrThrow({
        where: { userId, revokedAt: null },
        orderBy: { createdAt: "desc" }
      });
      await client.authSession.update({
        where: { id: activeSession.id },
        data: { revokedAt: fixedNow }
      });
      const revoked = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: revokedCookie }
      });
      assert.equal(revoked.status, 401);
    });
  }
);

