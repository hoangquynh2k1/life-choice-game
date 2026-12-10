import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { initializeGameState } from "../src/game-engine/initialization.js";
import {
  createGameSave,
  createPrismaClient,
  loadCurrentGameSave
} from "../src/storage/prisma.js";
import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryManifest
} from "../src/story/types.js";
import type { GameState } from "../src/game-engine/types.js";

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
const config = loadJson<ExperimentalInitializationConfig>(
  "../../story/initializationConfig.json"
);
const personalProfiles = loadJson<PersonalOriginProfile[]>(
  "../../story/personalOrigins.json"
);
const familyProfiles = loadJson<FamilyContextProfile[]>(
  "../../story/familyProfiles.json"
);
const entryAgeMonths = config.storyAgeMonths;

function createInitialState(): GameState {
  return initializeGameState(
    personalProfiles,
    familyProfiles,
    personalProfiles[0].id,
    familyProfiles[0].id,
    config,
    manifest,
    entryAgeMonths
  );
}

function withJournal(state: GameState): GameState {
  return {
    ...state,
    turnNumber: 1,
    journal: [
      {
        id: "turn_1",
        turnNumber: 1,
        eventId: "evt_06_first_day",
        choiceId: "opt_a",
        ageMonths: entryAgeMonths,
        eventTitle: "Ngày đầu đến lớp",
        choiceLabel: "Kể với người thân điều mình mong chờ",
        journalNote: "Bạn chia sẻ với người thân về ngày đầu đến lớp.",
        consequenceText: "Cuộc trò chuyện giúp bạn gọi tên điều mình tò mò.",
        reflection: {
          unlockAtStoryMonth: entryAgeMonths + 12,
          trends: [
            {
              dimension: "wisdom",
              direction: "increase",
              label: "Một xu hướng"
            }
          ],
          commentary: "Một lời bình thử nghiệm."
        }
      }
    ]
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
    await client.idempotencyRecord.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.reflectionEntry.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.journalEntry.deleteMany({ where: { saveId: { in: saveIds } } });
    await client.gameSave.deleteMany({ where: { id: { in: saveIds } } });
  }
  await client.authSession.deleteMany({ where: { userId } });
  await client.user.delete({ where: { id: userId } });
}

test(
  "persists and reloads a full GameState, journal, reflection, and hidden stats",
  { skip: skipReason },
  async () => {
    const client = createPrismaClient(process.env.DATABASE_URL!);
    let userId: string | null = null;
    try {
      userId = await createTestUser(client);
      const initialState = createInitialState();
      const state = withJournal({
        ...initialState,
        stats: { ...initialState.stats, money: -25 }
      });
      const nextAvailableAt = new Date(Date.UTC(2026, 0, 1));
      const created = await createGameSave(client, userId, state, nextAvailableAt);
      const loaded = await loadCurrentGameSave(client, userId);

      assert.ok(loaded);
      assert.equal(loaded.id, created.id);
      assert.equal(loaded.isCurrent, true);
      assert.equal(loaded.version, 0);
      assert.equal(loaded.nextAvailableAt?.toISOString(), nextAvailableAt.toISOString());
      assert.equal(loaded.state.storyAgeMonths, state.storyAgeMonths);
      assert.equal(loaded.state.currentEventId, state.currentEventId);
      assert.deepEqual(loaded.state.stats, state.stats);
      assert.deepEqual(loaded.state.tags, state.tags);
      assert.deepEqual(loaded.state.familyTags, state.familyTags);
      assert.equal(loaded.state.personalOriginProfileId, state.personalOriginProfileId);
      assert.equal(loaded.state.familyProfileId, state.familyProfileId);
      assert.equal(loaded.state.storyVersion, state.storyVersion);
      assert.deepEqual(loaded.state.journal[0].reflection, state.journal[0].reflection);
    } finally {
      if (userId) await cleanUser(client, userId);
      await client.$disconnect();
    }
  }
);

test(
  "enforces one current save, stat ranges, and preserves ended lives including health-zero metadata",
  { skip: skipReason },
  async () => {
    const client = createPrismaClient(process.env.DATABASE_URL!);
    let userId: string | null = null;
    try {
      userId = await createTestUser(client);
      const initialState = createInitialState();
      const firstSave = await createGameSave(
        client,
        userId,
        initialState,
        new Date(Date.UTC(2026, 0, 1))
      );

      await assert.rejects(() =>
        createGameSave(
          client,
          userId!,
          initialState,
          new Date(Date.UTC(2026, 0, 1))
        )
      );

      await assert.rejects(() =>
        createGameSave(
          client,
          userId!,
          { ...initialState, stats: { ...initialState.stats, morality: 101 } },
          new Date(Date.UTC(2026, 0, 1)),
          { isCurrent: false }
        )
      );

      await client.gameSave.update({
        where: { id: firstSave.id },
        data: { isCurrent: false, version: { increment: 1 } }
      });
      const nextSave = await createGameSave(
        client,
        userId,
        initialState,
        new Date(Date.UTC(2026, 0, 2))
      );
      assert.equal(nextSave.isCurrent, true);
      assert.equal(
        await client.gameSave.count({ where: { userId, isCurrent: true } }),
        1
      );
      assert.ok(await client.gameSave.findUnique({ where: { id: firstSave.id } }));

      const expiresAt = new Date(Date.UTC(2026, 0, 3));
      const requestKey = randomUUID();
      const idempotencyData = {
        userId,
        saveId: nextSave.id,
        operation: "restart",
        requestKey,
        requestFingerprint: "a".repeat(64),
        responseBody: { status: "ended" },
        expiresAt
      };
      await client.idempotencyRecord.create({ data: idempotencyData });
      await assert.rejects(() =>
        client.idempotencyRecord.create({ data: idempotencyData })
      );
      await assert.rejects(() =>
        client.idempotencyRecord.create({
          data: {
            ...idempotencyData,
            requestKey: randomUUID(),
            operation: "unsupported"
          }
        })
      );

      await client.gameSave.update({
        where: { id: nextSave.id },
        data: {
          isCurrent: false,
          isEnded: true,
          currentEventId: null,
          health: 0,
          nextAvailableAt: null,
          endingId: "ending_health_zero",
          endingType: "early",
          endingTitle: null,
          endingSummary: null
        }
      });
      const endedSave = await client.gameSave.findUnique({ where: { id: nextSave.id } });
      assert.equal(endedSave?.isEnded, true);
      assert.equal(endedSave?.endingId, "ending_health_zero");
      assert.equal(endedSave?.endingTitle, null);
      assert.equal(endedSave?.endingSummary, null);
    } finally {
      if (userId) await cleanUser(client, userId);
      await client.$disconnect();
    }
  }
);
