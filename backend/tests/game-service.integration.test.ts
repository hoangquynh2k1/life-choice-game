import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { GameService, GameServiceError } from "../src/game-service/service.js";
import {
  createPrismaClient,
  loadCurrentGameSave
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
  : "Set RUN_DATABASE_INTEGRATION_TESTS=1 and DATABASE_URL for PostgreSQL integration tests.";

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

function createServiceFixture(client: ReturnType<typeof createPrismaClient>) {
  let now = new Date(Date.UTC(2026, 0, 1));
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
    clock: () => new Date(now),
    idempotencyExpiresAt: (_operation, serverNow) =>
      new Date(serverNow.getTime() + 60_000)
  });
  return {
    service,
    setNow(value: Date) {
      now = new Date(value);
    }
  };
}

async function createTestUser(
  client: ReturnType<typeof createPrismaClient>
): Promise<string> {
  const phoneSuffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const user = await client.user.create({
    data: {
      phoneE164: `+1${phoneSuffix}`,
      pinHash: "test-only-hash"
    }
  });
  return user.id;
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
  if (saveIds.length > 0) {
    await client.idempotencyRecord.deleteMany({ where: { userId } });
    await client.reflectionEntry.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.journalEntry.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.gameSave.deleteMany({ where: { id: { in: saveIds } } });
  }
  await client.authSession.deleteMany({ where: { userId } });
  await client.user.delete({ where: { id: userId } });
}

async function assertServiceError(
  operation: Promise<unknown>,
  code: GameServiceError["code"]
): Promise<void> {
  await assert.rejects(
    operation,
    (error: unknown) =>
      error instanceof GameServiceError && error.code === code
  );
}

test(
  "creates, loads, and applies one idempotent choice with privacy and cooldown",
  { skip: skipReason },
  async () => {
    const client = createPrismaClient(process.env.DATABASE_URL!);
    let userId: string | null = null;
    try {
      userId = await createTestUser(client);
      const { service, setNow } = createServiceFixture(client);
      const started = await service.startNewLife(userId, "initial-life");
      assert.equal(started.status, "ready");
      assert.equal(started.save.storyAgeMonths, initializationConfig.storyAgeMonths);
      assert.equal(started.save.lifeIntroduction, familyProfiles[0].data.openingDescription);
      assert.equal(started.event?.id, manifest.entryEventId);
      assert.doesNotMatch(
        JSON.stringify(started),
        /"karma"|"burden"|"morality"|"wisdom"|"willpower"|"personalOriginProfileId"/
      );
      assert.deepEqual(
        await service.startNewLife(userId, "initial-life"),
        started
      );
      assert.equal(await client.gameSave.count({ where: { userId } }), 1);

      const loaded = await service.getCurrentState(userId);
      assert.equal(loaded.save.id, started.save.id);
      assert.deepEqual(loaded, started);

      await assertServiceError(
        service.choose(userId, {
          idempotencyKey: "bad-choice",
          eventId: started.event!.id,
          choiceId: "opt_unknown"
        }),
        "CHOICE_NOT_AVAILABLE"
      );
      assert.equal(await client.journalEntry.count({ where: { saveId: started.save.id } }), 0);

      const request = {
        idempotencyKey: "turn-one",
        eventId: started.event!.id,
        choiceId: "opt_a"
      };
      const chosen = await service.choose(userId, request);
      assert.equal(chosen.status, "waiting");
      assert.equal(chosen.event, null);
      assert.ok(chosen.nextAvailableAt);
      assert.equal(chosen.journal.length, 1);
      assert.equal(
        await client.journalEntry.count({ where: { saveId: started.save.id } }),
        1
      );
      const persisted = await loadCurrentGameSave(client, userId);
      assert.ok(persisted);
      assert.equal(persisted.state.turnNumber, 1);
      assert.equal(
        persisted.state.stats.mind,
        initializationConfig.visibleStats.mind + 1
      );

      await assertServiceError(
        service.choose(userId, { ...request, choiceId: "opt_b" }),
        "IDEMPOTENCY_KEY_REUSED"
      );
      assert.deepEqual(await service.choose(userId, request), chosen);
      await assertServiceError(
        service.choose(userId, {
          idempotencyKey: "turn-one-new-key",
          eventId: started.event!.id,
          choiceId: "opt_b"
        }),
        "COOLDOWN_ACTIVE"
      );
      const waiting = await service.getCurrentState(userId);
      assert.equal(waiting.status, "waiting");
      assert.equal(waiting.event, null);
      assert.ok(waiting.remainingMs > 0);
      assert.doesNotMatch(
        JSON.stringify(waiting),
        /"karma"|"burden"|"morality"|"wisdom"|"willpower"/
      );
      setNow(new Date(chosen.nextAvailableAt!));
      assert.equal((await service.getCurrentState(userId)).status, "ready");
    } finally {
      if (userId) await cleanUser(client, userId);
      await client.$disconnect();
    }
  }
);

test(
  "commits state, journal, reflection, and idempotency atomically; reflection reads ignore cooldown",
  { skip: skipReason },
  async () => {
    const client = createPrismaClient(process.env.DATABASE_URL!);
    let userId: string | null = null;
    try {
      userId = await createTestUser(client);
      const { service, setNow } = createServiceFixture(client);
      let state = await service.startNewLife(userId, "start");
      for (let turn = 0; turn < 3; turn += 1) {
        const event = state.event;
        assert.ok(event);
        state = await service.choose(userId, {
          idempotencyKey: `advance-${turn}`,
          eventId: event.id,
          choiceId: "opt_a"
        });
        if (state.nextAvailableAt) setNow(new Date(state.nextAvailableAt));
        state = await service.getCurrentState(userId);
      }

      assert.equal(state.event?.id, "evt_16_responsibility");
      const response = await service.choose(userId, {
        idempotencyKey: "reflection-turn",
        eventId: state.event!.id,
        choiceId: "opt_a"
      });
      assert.equal(response.status, "waiting");
      const reflectionRow = await client.reflectionEntry.findFirst({
        where: { saveId: response.save.id },
        include: { journalEntry: true }
      });
      assert.ok(reflectionRow);
      assert.equal(reflectionRow.journalEntry.sequence, 4);
      assert.equal(reflectionRow.unlockAtStoryMonth, 204);
      assert.ok(response.nextAvailableAt);
      const reflection = await service.getReflection(
        userId,
        reflectionRow.journalEntryId
      );
      assert.equal(reflection.status, "viewed");
      if (reflection.status === "viewed") {
        assert.equal(reflection.trends[0].dimension, "morality");
        assert.doesNotMatch(
          JSON.stringify(reflection),
          /"delta"|"karma":\d|"burden":\d|"morality":\d|"wisdom":\d|"willpower":\d/
        );
      }
      const journal = await client.journalEntry.findMany({
        where: { saveId: response.save.id },
        orderBy: { sequence: "asc" },
        include: { reflection: true }
      });
      assert.equal(journal.length, 4);
      assert.equal(journal.filter((entry) => entry.reflection !== null).length, 1);
      assert.ok(journal[3].reflection?.viewedAt);
      assert.equal(await client.idempotencyRecord.count({ where: { saveId: response.save.id } }), 5);
      const loaded = await loadCurrentGameSave(client, userId);
      assert.equal(loaded?.state.journal.length, 4);
      assert.equal(loaded?.state.journal[3].reflection?.unlockAtStoryMonth, 204);
    } finally {
      if (userId) await cleanUser(client, userId);
      await client.$disconnect();
    }
  }
);

test(
  "serializes concurrent duplicate choices and rejects a different stale choice",
  { skip: skipReason },
  async () => {
    const client = createPrismaClient(process.env.DATABASE_URL!);
    let userId: string | null = null;
    try {
      userId = await createTestUser(client);
      const { service } = createServiceFixture(client);
      const started = await service.startNewLife(userId, "start");
      const request = {
        idempotencyKey: "simultaneous-same-action",
        eventId: started.event!.id,
        choiceId: "opt_a"
      };
      const [first, second] = await Promise.all([
        service.choose(userId, request),
        service.choose(userId, request)
      ]);
      assert.deepEqual(first, second);
      assert.equal(
        await client.journalEntry.count({ where: { saveId: started.save.id } }),
        1
      );

      const secondUserId = await createTestUser(client);
      try {
        const secondFixture = createServiceFixture(client);
        const secondStarted = await secondFixture.service.startNewLife(
          secondUserId,
          "start"
        );
        const choices = await Promise.allSettled([
          secondFixture.service.choose(secondUserId, {
            idempotencyKey: "parallel-a",
            eventId: secondStarted.event!.id,
            choiceId: "opt_a"
          }),
          secondFixture.service.choose(secondUserId, {
            idempotencyKey: "parallel-b",
            eventId: secondStarted.event!.id,
            choiceId: "opt_b"
          })
        ]);
        assert.equal(choices.filter((result) => result.status === "fulfilled").length, 1);
        assert.equal(choices.filter((result) => result.status === "rejected").length, 1);
        assert.equal(
          await client.journalEntry.count({ where: { saveId: secondStarted.save.id } }),
          1
        );
      } finally {
        await cleanUser(client, secondUserId);
      }
    } finally {
      if (userId) await cleanUser(client, userId);
      await client.$disconnect();
    }
  }
);

test(
  "ends a life with hidden summary, archives it on restart, and replays restart",
  { skip: skipReason },
  async () => {
    const client = createPrismaClient(process.env.DATABASE_URL!);
    let userId: string | null = null;
    try {
      userId = await createTestUser(client);
      const { service, setNow } = createServiceFixture(client);
      let state = await service.startNewLife(userId, "start");
      let turn = 0;
      while (state.status !== "ended") {
        if (state.status === "waiting") {
          assert.ok(state.nextAvailableAt);
          setNow(new Date(state.nextAvailableAt));
          state = await service.getCurrentState(userId);
        }
        assert.equal(state.status, "ready");
        assert.ok(state.event);
        state = await service.choose(userId, {
          idempotencyKey: `ending-${turn}`,
          eventId: state.event.id,
          choiceId: "opt_a"
        });
        turn += 1;
      }

      assert.equal(turn, 5);
      assert.equal(state.event, null);
      assert.equal(state.ending?.id, "evt_ending_life_reflection");
      assert.deepEqual(state.ending?.highlights, []);
      assert.deepEqual(Object.keys(state.ending!.causalitySummary).sort(), [
        "burden",
        "karma",
        "morality",
        "willpower",
        "wisdom"
      ]);
      assert.equal(
        state.ending!.causalitySummary.karma,
        personalProfiles[0].data.draftStats.karma
      );
      const endedSave = await client.gameSave.findUnique({
        where: { id: state.save.id }
      });
      assert.equal(endedSave?.isEnded, true);
      assert.equal(endedSave?.isCurrent, true);

      const newLife = await service.startNewLife(userId, "restart-key");
      assert.equal(newLife.status, "ready");
      assert.notEqual(newLife.save.id, state.save.id);
      assert.deepEqual(
        await service.startNewLife(userId, "restart-key"),
        newLife
      );
      const oldSave = await client.gameSave.findUnique({
        where: { id: state.save.id }
      });
      assert.equal(oldSave?.isCurrent, false);
      assert.equal(
        await client.journalEntry.count({ where: { saveId: state.save.id } }),
        5
      );
      assert.equal(await client.gameSave.count({ where: { userId } }), 2);
      assert.equal(
        await client.gameSave.count({ where: { userId, isCurrent: true } }),
        1
      );
      await assertServiceError(
        service.startNewLife(userId, "another-restart"),
        "RESTART_NOT_ALLOWED"
      );
    } finally {
      if (userId) await cleanUser(client, userId);
      await client.$disconnect();
    }
  }
);

