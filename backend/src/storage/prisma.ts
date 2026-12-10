import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  Prisma
} from "../generated/prisma/client.js";

export function createPrismaClient(databaseUrl: string): PrismaClient {
  if (!databaseUrl.trim()) {
    throw new Error("DATABASE_URL must be provided to create the Prisma client.");
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl })
  });
}

export type PersistedGameSave = {
  id: string;
  isCurrent: boolean;
  version: number;
  nextAvailableAt: Date | null;
  state: import("../game-engine/types.js").GameState;
  journalMetadata: Array<{
    turnNumber: number;
    id: string;
    createdAt: Date;
    reflection: { id: string; viewedAt: Date | null } | null;
  }>;
};

export class PersistenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersistenceError";
  }
}

export function toInputJson(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new PersistenceError("A persisted JSON value cannot be undefined.");
  }
  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

function toJsonRecord(value: Prisma.JsonValue, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new PersistenceError(`Persisted ${field} must be a JSON object.`);
  }
  return value;
}

function toStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new PersistenceError(`Persisted ${field} must be an array of strings.`);
  }
  const tags = value.map((entry: unknown) => {
    if (typeof entry !== "string") {
      throw new PersistenceError(`Persisted ${field} must be an array of strings.`);
    }
    return entry;
  });
  if (new Set(tags).size !== tags.length) {
    throw new PersistenceError(`Persisted ${field} must not contain duplicate values.`);
  }
  return [...tags];
}

function mapJournalEntry(
  row: {
    id: string;
    sequence: number;
    eventId: string;
    choiceId: string;
    storyAgeMonths: number;
    eventTitle: string;
    choiceLabel: string;
    journalNote: string;
    consequenceText: string;
    createdAt: Date;
    reflection: {
      id: string;
      unlockAtStoryMonth: number;
      trends: Prisma.JsonValue;
      commentary: string;
      viewedAt: Date | null;
    } | null;
  }
): import("../game-engine/types.js").GameJournalEntry {
  let reflection: import("../game-engine/types.js").JournalReflection | null = null;
  if (row.reflection) {
    if (!Array.isArray(row.reflection.trends)) {
      throw new PersistenceError(`Reflection for journal row ${row.id} has invalid trends.`);
    }
    reflection = {
      unlockAtStoryMonth: row.reflection.unlockAtStoryMonth,
      trends: row.reflection.trends as import("../story/types.js").StoryReflectionTrend[],
      commentary: row.reflection.commentary
    };
  }

  return {
    id: row.id,
    turnNumber: row.sequence,
    eventId: row.eventId,
    choiceId: row.choiceId,
    ageMonths: row.storyAgeMonths,
    eventTitle: row.eventTitle,
    choiceLabel: row.choiceLabel,
    journalNote: row.journalNote,
    consequenceText: row.consequenceText,
    reflection
  };
}

function mapGameSave(
  row: Prisma.GameSaveGetPayload<{
    include: {
      journalEntries: {
        orderBy: { sequence: "asc" };
        include: { reflection: true };
      };
    };
  }>
): PersistedGameSave {
  const familyContext = toJsonRecord(row.familyContext, "familyContext");
  const ending = row.isEnded
    ? {
        id: row.endingId,
        type: row.endingType,
        title: row.endingTitle,
        summary: row.endingSummary
      }
    : null;

  if (
    row.isEnded &&
    (!ending ||
      ending.id === null ||
      (ending.type !== "early" && ending.type !== "late"))
  ) {
    throw new PersistenceError(`Ended save ${row.id} has incomplete ending metadata.`);
  }
  if (
    ending &&
    ((ending.id === "ending_health_zero" &&
      (ending.type !== "early" ||
        ending.title !== null ||
        ending.summary !== null)) ||
      (ending.id !== "ending_health_zero" &&
        (!ending.title?.trim() || ending.summary === null)))
  ) {
    throw new PersistenceError(`Ended save ${row.id} has invalid ending snapshots.`);
  }

  return {
    id: row.id,
    journalMetadata: row.journalEntries.map((entry) => ({
      turnNumber: entry.sequence,
      id: entry.id,
      createdAt: entry.createdAt,
      reflection: entry.reflection
        ? { id: entry.reflection.id, viewedAt: entry.reflection.viewedAt }
        : null
    })),
    isCurrent: row.isCurrent,
    version: row.version,
    nextAvailableAt: row.nextAvailableAt,
    state: {
      storyAgeMonths: row.storyAgeMonths,
      currentEventId: row.currentEventId,
      stats: {
        health: row.health,
        money: row.money,
        mind: row.mind,
        social: row.social,
        karma: row.karma,
        burden: row.burden,
        morality: row.morality,
        wisdom: row.wisdom,
        willpower: row.willpower
      },
      tags: toStringArray(row.tags, "tags"),
      familyTags: toStringArray(familyContext.familyTags, "familyContext.familyTags"),
      turnNumber: row.journalEntries.at(-1)?.sequence ?? 0,
      journal: row.journalEntries.map(mapJournalEntry),
      ending: ending
        ? {
            id: ending.id as string,
            type: ending.type as "early" | "late",
            title: ending.title,
            summary: ending.summary,
            ageMonths: row.storyAgeMonths,
            reason: ending.id === "ending_health_zero" ? "health_zero" : "story"
          }
        : null,
      personalOriginProfileId: row.personalOriginProfileId,
      familyProfileId: row.familyProfileId,
      originConfigVersion: row.originConfigVersion,
      originSnapshot: toJsonRecord(row.originSnapshot, "originSnapshot"),
      familyContext,
      storyVersion: row.storyVersion
    }
  };
}

function createPayload(
  state: import("../game-engine/types.js").GameState,
  nextAvailableAt: Date | null,
  isCurrent: boolean,
  version: number
) {
  const ending = state.ending;
  if (
    (ending === null && nextAvailableAt === null) ||
    (ending !== null && nextAvailableAt !== null)
  ) {
    throw new PersistenceError(
      "A live save requires nextAvailableAt; an ended save must not have it."
    );
  }

  return {
    isCurrent,
    storyAgeMonths: state.storyAgeMonths,
    currentEventId: state.currentEventId,
    health: state.stats.health,
    money: state.stats.money,
    mind: state.stats.mind,
    social: state.stats.social,
    karma: state.stats.karma,
    burden: state.stats.burden,
    morality: state.stats.morality,
    wisdom: state.stats.wisdom,
    willpower: state.stats.willpower,
    personalOriginProfileId: state.personalOriginProfileId,
    familyProfileId: state.familyProfileId,
    originConfigVersion: state.originConfigVersion,
    originSnapshot: toInputJson(state.originSnapshot),
    familyContext: toInputJson({
      ...state.familyContext,
      familyTags: [...state.familyTags]
    }),
    tags: toInputJson([...state.tags]),
    storyVersion: state.storyVersion,
    nextAvailableAt,
    isEnded: ending !== null,
    endingId: ending?.id ?? null,
    endingTitle: ending?.title ?? null,
    endingType: ending?.type ?? null,
    endingSummary: ending?.summary ?? null,
    version,
  };
}

const persistedJournalInclude = {
  journalEntries: {
    orderBy: { sequence: "asc" as const },
    include: { reflection: true }
  }
};

async function findPersistedGameSave(
  transaction: Prisma.TransactionClient,
  saveId: string
): Promise<PersistedGameSave> {
  const row = await transaction.gameSave.findUniqueOrThrow({
    where: { id: saveId },
    include: persistedJournalInclude
  });
  return mapGameSave(row);
}

export async function createGameSaveInTransaction(
  transaction: Prisma.TransactionClient,
  userId: string,
  state: import("../game-engine/types.js").GameState,
  nextAvailableAt: Date | null,
  options: { isCurrent?: boolean; version?: number } = {}
): Promise<PersistedGameSave> {
  const created = await transaction.gameSave.create({
    data: {
      user: { connect: { id: userId } },
      ...createPayload(
        state,
        nextAvailableAt,
        options.isCurrent ?? true,
        options.version ?? 0
      ),
      journalEntries: {
        create: state.journal.map((entry) => ({
          sequence: entry.turnNumber,
          eventId: entry.eventId,
          choiceId: entry.choiceId,
          storyAgeMonths: entry.ageMonths,
          eventTitle: entry.eventTitle,
          choiceLabel: entry.choiceLabel,
          journalNote: entry.journalNote,
          consequenceText: entry.consequenceText
        }))
      }
    },
    include: { journalEntries: true }
  });

  for (const journalEntry of state.journal) {
    if (!journalEntry.reflection) continue;
    const persistedJournal = created.journalEntries.find(
      (entry) => entry.sequence === journalEntry.turnNumber
    );
    if (!persistedJournal) {
      throw new PersistenceError(
        `Could not persist reflection for journal sequence ${journalEntry.turnNumber}.`
      );
    }

    await transaction.reflectionEntry.create({
      data: {
        saveId: created.id,
        journalEntryId: persistedJournal.id,
        unlockAtStoryMonth: journalEntry.reflection.unlockAtStoryMonth,
        trends: toInputJson(journalEntry.reflection.trends),
        commentary: journalEntry.reflection.commentary
      }
    });
  }

  return findPersistedGameSave(transaction, created.id);
}

export async function appendGameTurnInTransaction(
  transaction: Prisma.TransactionClient,
  saveId: string,
  expectedVersion: number,
  state: import("../game-engine/types.js").GameState,
  nextAvailableAt: Date | null,
  updatedAt: Date
): Promise<PersistedGameSave> {
  const latestEntry = state.journal.at(-1);
  if (!latestEntry) {
    throw new PersistenceError("An updated save must include its latest journal entry.");
  }
  const changed = await transaction.gameSave.updateMany({
    where: { id: saveId, isCurrent: true, version: expectedVersion },
    data: {
      ...createPayload(state, nextAvailableAt, true, expectedVersion + 1),
      updatedAt
    }
  });
  if (changed.count !== 1) {
    throw new PersistenceError("The save version changed during the game turn.");
  }
  const journalEntry = await transaction.journalEntry.create({
    data: {
      saveId,
      sequence: latestEntry.turnNumber,
      eventId: latestEntry.eventId,
      choiceId: latestEntry.choiceId,
      storyAgeMonths: latestEntry.ageMonths,
      eventTitle: latestEntry.eventTitle,
      choiceLabel: latestEntry.choiceLabel,
      journalNote: latestEntry.journalNote,
      consequenceText: latestEntry.consequenceText
    }
  });
  if (latestEntry.reflection) {
    await transaction.reflectionEntry.create({
      data: {
        saveId,
        journalEntryId: journalEntry.id,
        unlockAtStoryMonth: latestEntry.reflection.unlockAtStoryMonth,
        trends: toInputJson(latestEntry.reflection.trends),
        commentary: latestEntry.reflection.commentary
      }
    });
  }
  return findPersistedGameSave(transaction, saveId);
}

export async function archiveCurrentGameSaveInTransaction(
  transaction: Prisma.TransactionClient,
  saveId: string,
  expectedVersion: number,
  updatedAt: Date
): Promise<void> {
  const archived = await transaction.gameSave.updateMany({
    where: { id: saveId, isCurrent: true, isEnded: true, version: expectedVersion },
    data: { isCurrent: false, version: { increment: 1 }, updatedAt }
  });
  if (archived.count !== 1) {
    throw new PersistenceError("The ended current save changed before it could be archived.");
  }
}

export async function lockUserRowInTransaction(
  transaction: Prisma.TransactionClient,
  userId: string
): Promise<boolean> {
  const rows = await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE
  `;
  return rows.length === 1;
}

export async function lockCurrentGameSaveInTransaction(
  transaction: Prisma.TransactionClient,
  userId: string
): Promise<void> {
  await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "game_saves"
    WHERE "user_id" = ${userId}::uuid AND "is_current" = TRUE
    FOR UPDATE
  `;
}

export async function loadCurrentGameSaveInTransaction(
  transaction: Prisma.TransactionClient,
  userId: string
): Promise<PersistedGameSave | null> {
  const row = await transaction.gameSave.findFirst({
    where: { userId, isCurrent: true },
    include: persistedJournalInclude
  });
  return row ? mapGameSave(row) : null;
}

export async function createGameSave(
  client: PrismaClient,
  userId: string,
  state: import("../game-engine/types.js").GameState,
  nextAvailableAt: Date | null,
  options: { isCurrent?: boolean; version?: number } = {}
): Promise<PersistedGameSave> {
  return client.$transaction((transaction) =>
    createGameSaveInTransaction(transaction, userId, state, nextAvailableAt, options)
  );
}

export async function loadCurrentGameSave(
  client: PrismaClient,
  userId: string
): Promise<PersistedGameSave | null> {
  return client.$transaction(
    (transaction) => loadCurrentGameSaveInTransaction(transaction, userId),
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}
