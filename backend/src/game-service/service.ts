import { createHash } from "node:crypto";
import {
  Prisma,
  type PrismaClient
} from "../generated/prisma/client.js";
import {
  GameEngineError,
  getAvailableChoices,
  getPublicReflection,
  resolveChoice
} from "../game-engine/engine.js";
import {
  InitializationError,
  initializeGameState
} from "../game-engine/initialization.js";
import type { GameState, JournalReflection } from "../game-engine/types.js";
import {
  appendGameTurnInTransaction,
  archiveCurrentGameSaveInTransaction,
  createGameSaveInTransaction,
  loadCurrentGameSaveInTransaction,
  lockCurrentGameSaveInTransaction,
  lockUserRowInTransaction,
  toInputJson,
  type PersistedGameSave
} from "../storage/prisma.js";
import {
  formatStoryValidationIssues,
  validateProfileSet,
  validateStoryPack
} from "../story/validator.js";
import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryEvent,
  StoryManifest,
  StoryReflectionTrend
} from "../story/types.js";

type IdempotencyOperation = "choose" | "restart";

export type GameServiceErrorCode =
  | "INVALID_REQUEST"
  | "USER_NOT_FOUND"
  | "SAVE_NOT_FOUND"
  | "RESTART_NOT_ALLOWED"
  | "GAME_ALREADY_ENDED"
  | "COOLDOWN_ACTIVE"
  | "EVENT_MISMATCH"
  | "CHOICE_NOT_AVAILABLE"
  | "IDEMPOTENCY_KEY_REUSED"
  | "IDEMPOTENCY_RECORD_INVALID"
  | "STORY_PACK_UNAVAILABLE"
  | "INVALID_SAVE_STATE"
  | "STORY_TRANSITION_INVALID"
  | "REFLECTION_NOT_FOUND";

export class GameServiceError extends Error {
  constructor(
    readonly code: GameServiceErrorCode,
    message: string,
    readonly details: Readonly<Record<string, string | number>> = {}
  ) {
    super(message);
    this.name = "GameServiceError";
  }
}

export type PublicGameStateDto = {
  status: "ready" | "waiting" | "ended";
  serverTime: string;
  nextAvailableAt: string | null;
  remainingMs: number;
  save: {
    id: string;
    age: number;
    storyAgeMonths: number;
    lifeIntroduction: string | null;
    health: number;
    money: number;
    mind: number;
    social: number;
    isEnded: boolean;
  };
  event: null | {
    id: string;
    age: number;
    stage: string;
    title: string;
    storyText: string;
    choices: Array<{ id: string; label: string }>;
  };
  journal: Array<{
    id: string;
    turnNumber: number;
    age: number;
    storyAgeMonths: number;
    reflectionStatus: "none" | "locked" | "available" | "viewed";
    reflectionId: string | null;
    eventTitle: string;
    choiceLabel: string;
    journalNote: string;
    consequenceText: string;
    createdAt: string;
  }>;
  ending: null | {
    id: string;
    title: string | null;
    type: "early" | "late";
    age: number;
    summary: string | null;
    causalitySummary: {
      karma: number;
      burden: number;
      morality: number;
      wisdom: number;
      willpower: number;
    };
    highlights: Array<{
      journalEntryId: string;
      ageMonths: number;
      title: string;
      summary: string;
    }>;
  };
  lastConsequence: null | { journalEntryId: string; text: string };
};

export type ProfileSelection = {
  personalOriginProfileId: string;
  familyProfileId: string;
};

export type GameServiceOptions = {
  client: PrismaClient;
  manifest: StoryManifest;
  events: readonly StoryEvent[];
  personalProfiles: readonly PersonalOriginProfile[];
  familyProfiles: readonly FamilyContextProfile[];
  initializationConfig: ExperimentalInitializationConfig;
  entryAgeMonths: number;
  selectProfiles: (
    personalProfiles: readonly PersonalOriginProfile[],
    familyProfiles: readonly FamilyContextProfile[]
  ) => ProfileSelection;
  clock: () => Date;
  idempotencyExpiresAt: (
    operation: IdempotencyOperation,
    serverNow: Date
  ) => Date;
};

export type ChooseRequest = {
  idempotencyKey: string;
  eventId: string;
  choiceId: string;
};

export type ReflectionDto =
  | { status: "locked" }
  | {
      status: "viewed";
      trends: readonly StoryReflectionTrend[];
      commentary: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isReflectionStatus(
  value: unknown
): value is "none" | "locked" | "available" | "viewed" {
  return value === "none" || value === "locked" || value === "available" || value === "viewed";
}

function assertValidDate(value: Date, field: string): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    throw new GameServiceError("INVALID_REQUEST", `${field} must be a valid Date.`);
  }
}

function assertIdempotencyKey(value: unknown): asserts value is string {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > 128 ||
    value.trim() !== value
  ) {
    throw new GameServiceError(
      "INVALID_REQUEST",
      "Idempotency key must be a non-empty string of at most 128 characters."
    );
  }
}

function assertChooseRequest(request: ChooseRequest): void {
  if (!isRecord(request) || Object.keys(request).some(
    (field) => !["idempotencyKey", "eventId", "choiceId"].includes(field)
  )) {
    throw new GameServiceError("INVALID_REQUEST", "Choose request contains unsupported fields.");
  }
  assertIdempotencyKey(request.idempotencyKey);
  for (const [field, value] of [
    ["eventId", request.eventId],
    ["choiceId", request.choiceId]
  ] as const) {
    if (typeof value !== "string" || value.length < 1 || value.length > 100) {
      throw new GameServiceError(
        "INVALID_REQUEST",
        `${field} must be a non-empty string of at most 100 characters.`
      );
    }
  }
}

function fingerprint(operation: IdempotencyOperation, body: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify({ operation, body }))
    .digest("hex");
}

function getServerNow(clock: () => Date): Date {
  const now = clock();
  assertValidDate(now, "serverNow");
  return now;
}

function getExpiry(
  resolver: GameServiceOptions["idempotencyExpiresAt"],
  operation: IdempotencyOperation,
  now: Date
): Date {
  const expiresAt = resolver(operation, now);
  assertValidDate(expiresAt, "idempotencyExpiresAt");
  if (expiresAt.getTime() <= now.getTime()) {
    throw new GameServiceError(
      "INVALID_REQUEST",
      "The idempotency expiry resolver must return a future time."
    );
  }
  return expiresAt;
}

function getPublicLifeIntroduction(state: GameState): string | null {
  const openingDescription = state.familyContext.openingDescription;
  return typeof openingDescription === "string" ? openingDescription : null;
}

function getMetadata(
  save: PersistedGameSave,
  turnNumber: number
): PersistedGameSave["journalMetadata"][number] | undefined {
  return save.journalMetadata.find((entry) => entry.turnNumber === turnNumber);
}

function mapEngineError(error: GameEngineError): GameServiceError {
  switch (error.code) {
    case "GAME_ALREADY_ENDED":
      return new GameServiceError("GAME_ALREADY_ENDED", "The life has ended.");
    case "EVENT_MISMATCH":
      return new GameServiceError("EVENT_MISMATCH", "The event does not match the pending event.");
    case "CHOICE_NOT_AVAILABLE":
      return new GameServiceError(
        "CHOICE_NOT_AVAILABLE",
        "The choice is invalid or currently unavailable."
      );
    default:
      return new GameServiceError(
        error.code === "INVALID_STORY_DATA" || error.code === "STORY_TRANSITION_INVALID"
          ? "STORY_TRANSITION_INVALID"
          : "INVALID_SAVE_STATE",
        error.code === "INVALID_STORY_DATA" || error.code === "STORY_TRANSITION_INVALID"
          ? "The story transition is invalid."
          : "The saved game state is invalid."
      );
  }
}

function mapReflection(
  reflection: JournalReflection | null,
  storyAgeMonths: number,
  viewedAt: Date | null
): "none" | "locked" | "available" | "viewed" {
  if (reflection === null) return "none";
  if (storyAgeMonths < reflection.unlockAtStoryMonth) return "locked";
  return viewedAt ? "viewed" : "available";
}

function buildPublicState(
  save: PersistedGameSave,
  events: readonly StoryEvent[],
  now: Date
): PublicGameStateDto {
  const state = save.state;
  const ended = state.ending !== null;
  const waiting =
    !ended &&
    save.nextAvailableAt !== null &&
    now.getTime() < save.nextAvailableAt.getTime();
  const status = ended ? "ended" : waiting ? "waiting" : "ready";
  const remainingMs = waiting
    ? Math.max(0, save.nextAvailableAt!.getTime() - now.getTime())
    : 0;
  let event: PublicGameStateDto["event"] = null;
  if (status === "ready") {
    const pending = events.find((item) => item.id === state.currentEventId);
    if (!pending || pending.isEnding || pending.ageMonths !== state.storyAgeMonths) {
      throw new GameServiceError(
        "INVALID_SAVE_STATE",
        "The current save does not match a playable story event."
      );
    }
    let choices;
    try {
      choices = getAvailableChoices(state, pending.id, events);
    } catch (error) {
      if (error instanceof GameEngineError) throw mapEngineError(error);
      throw error;
    }
    event = {
      id: pending.id,
      age: Math.floor(pending.ageMonths / 12),
      stage: pending.stage,
      title: pending.title,
      storyText: pending.storyText,
      choices
    };
  }

  const journal = state.journal.map((entry) => {
    const metadata = getMetadata(save, entry.turnNumber);
    if (!metadata) {
      throw new GameServiceError(
        "INVALID_SAVE_STATE",
        `Journal metadata is missing for turn ${entry.turnNumber}.`
      );
    }
    return {
      id: metadata.id,
      turnNumber: entry.turnNumber,
      age: Math.floor(entry.ageMonths / 12),
      storyAgeMonths: entry.ageMonths,
      reflectionStatus: mapReflection(
        entry.reflection,
        state.storyAgeMonths,
        metadata.reflection?.viewedAt ?? null
      ),
      reflectionId: metadata.reflection?.id ?? null,
      eventTitle: entry.eventTitle,
      choiceLabel: entry.choiceLabel,
      journalNote: entry.journalNote,
      consequenceText: entry.consequenceText,
      createdAt: metadata.createdAt.toISOString()
    };
  });
  const latest = state.journal.at(-1);
  const latestMetadata = latest ? getMetadata(save, latest.turnNumber) : undefined;

  return {
    status,
    serverTime: now.toISOString(),
    nextAvailableAt: ended || !save.nextAvailableAt
      ? null
      : save.nextAvailableAt.toISOString(),
    remainingMs,
    save: {
      id: save.id,
      age: Math.floor(state.storyAgeMonths / 12),
      storyAgeMonths: state.storyAgeMonths,
      lifeIntroduction: getPublicLifeIntroduction(state),
      health: state.stats.health,
      money: state.stats.money,
      mind: state.stats.mind,
      social: state.stats.social,
      isEnded: ended
    },
    event,
    journal,
    ending: state.ending
      ? {
          id: state.ending.id,
          title: state.ending.title,
          type: state.ending.type,
          age: Math.floor(state.ending.ageMonths / 12),
          summary: state.ending.summary,
          causalitySummary: {
            karma: state.stats.karma,
            burden: state.stats.burden,
            morality: state.stats.morality,
            wisdom: state.stats.wisdom,
            willpower: state.stats.willpower
          },
          highlights: []
        }
      : null,
    lastConsequence: latest && latestMetadata
      ? { journalEntryId: latestMetadata.id, text: latest.consequenceText }
      : null
  };
}

function parseStoredResponse(value: Prisma.JsonValue): PublicGameStateDto {
  const invalid = (): never => {
    throw new GameServiceError(
      "IDEMPOTENCY_RECORD_INVALID",
      "The stored idempotency response is invalid."
    );
  };
  const requiredString = (record: Record<string, unknown>, key: string): string => {
    const field = record[key];
    if (typeof field !== "string") return invalid();
    return field;
  };
  const requiredInteger = (
    record: Record<string, unknown>,
    key: string,
    min = 0,
    max = Number.MAX_SAFE_INTEGER
  ): number => {
    const field = record[key];
    if (typeof field !== "number" || !Number.isSafeInteger(field) || field < min || field > max) {
      return invalid();
    }
    return field;
  };
  const nullableString = (
    record: Record<string, unknown>,
    key: string
  ): string | null => {
    const field = record[key];
    if (field !== null && typeof field !== "string") return invalid();
    return field;
  };
  const validTimeString = (record: Record<string, unknown>, key: string): string => {
    const value = requiredString(record, key);
    if (!Number.isFinite(Date.parse(value))) return invalid();
    return value;
  };
  if (!isRecord(value) || !isRecord(value.save) || !Array.isArray(value.journal)) {
    return invalid();
  }
  const status = value.status;
  if (status !== "ready" && status !== "waiting" && status !== "ended") {
    return invalid();
  }
  const save = value.save;
  if (typeof save.isEnded !== "boolean") return invalid();
  const saveDto = {
    id: requiredString(save, "id"),
    age: requiredInteger(save, "age"),
    storyAgeMonths: requiredInteger(save, "storyAgeMonths"),
    lifeIntroduction: nullableString(save, "lifeIntroduction"),
    health: requiredInteger(save, "health", 0, 100),
    money: requiredInteger(save, "money", -2_147_483_648, 2_147_483_647),
    mind: requiredInteger(save, "mind", 0, 100),
    social: requiredInteger(save, "social", 0, 100),
    isEnded: save.isEnded
  };

  const event = value.event === null
    ? null
    : (() => {
        if (!isRecord(value.event) || !Array.isArray(value.event.choices)) {
          return invalid();
        }
        return {
          id: requiredString(value.event, "id"),
          age: requiredInteger(value.event, "age"),
          stage: requiredString(value.event, "stage"),
          title: requiredString(value.event, "title"),
          storyText: requiredString(value.event, "storyText"),
          choices: value.event.choices.map((choice) => {
            if (!isRecord(choice)) return invalid();
            return {
              id: requiredString(choice, "id"),
              label: requiredString(choice, "label")
            };
          })
        };
      })();
  const journal = value.journal.map((entry) => {
    if (!isRecord(entry)) return invalid();
    const reflectionStatus = entry.reflectionStatus;
    if (!isReflectionStatus(reflectionStatus)) return invalid();
    return {
      id: requiredString(entry, "id"),
      turnNumber: requiredInteger(entry, "turnNumber"),
      age: requiredInteger(entry, "age"),
      storyAgeMonths: requiredInteger(entry, "storyAgeMonths"),
      reflectionStatus,
      reflectionId: nullableString(entry, "reflectionId"),
      eventTitle: requiredString(entry, "eventTitle"),
      choiceLabel: requiredString(entry, "choiceLabel"),
      journalNote: requiredString(entry, "journalNote"),
      consequenceText: requiredString(entry, "consequenceText"),
      createdAt: validTimeString(entry, "createdAt")
    };
  });
  let ending: PublicGameStateDto["ending"] = null;
  if (value.ending !== null) {
    if (
      !isRecord(value.ending) ||
      (value.ending.type !== "early" && value.ending.type !== "late") ||
      !isRecord(value.ending.causalitySummary) ||
      !Array.isArray(value.ending.highlights)
    ) {
      return invalid();
    }
    const causality = value.ending.causalitySummary;
    ending = {
      id: requiredString(value.ending, "id"),
      title: nullableString(value.ending, "title"),
      type: value.ending.type,
      age: requiredInteger(value.ending, "age"),
      summary: nullableString(value.ending, "summary"),
      causalitySummary: {
        karma: requiredInteger(causality, "karma", 0, 1000),
        burden: requiredInteger(causality, "burden", 0, 1000),
        morality: requiredInteger(causality, "morality", 0, 100),
        wisdom: requiredInteger(causality, "wisdom", 0, 100),
        willpower: requiredInteger(causality, "willpower", 0, 100)
      },
      highlights: value.ending.highlights.map((highlight) => {
        if (!isRecord(highlight)) return invalid();
        return {
          journalEntryId: requiredString(highlight, "journalEntryId"),
          ageMonths: requiredInteger(highlight, "ageMonths"),
          title: requiredString(highlight, "title"),
          summary: requiredString(highlight, "summary")
        };
      })
    };
  }
  let lastConsequence: PublicGameStateDto["lastConsequence"] = null;
  if (value.lastConsequence !== null) {
    if (!isRecord(value.lastConsequence)) return invalid();
    lastConsequence = {
      journalEntryId: requiredString(value.lastConsequence, "journalEntryId"),
      text: requiredString(value.lastConsequence, "text")
    };
  }
  const nextAvailableAt = nullableString(value, "nextAvailableAt");
  if (
    (status === "ended" && (!saveDto.isEnded || event !== null || ending === null || nextAvailableAt !== null)) ||
    (status === "waiting" && (saveDto.isEnded || event !== null || ending !== null || nextAvailableAt === null)) ||
    (status === "ready" && (saveDto.isEnded || event === null || ending !== null))
  ) {
    return invalid();
  }
  return {
    status,
    serverTime: validTimeString(value, "serverTime"),
    nextAvailableAt,
    remainingMs: requiredInteger(value, "remainingMs"),
    save: saveDto,
    event,
    journal,
    ending,
    lastConsequence
  };
}

function readTrends(value: Prisma.JsonValue): StoryReflectionTrend[] {
  if (!Array.isArray(value)) {
    throw new GameServiceError("INVALID_SAVE_STATE", "A stored reflection has invalid trends.");
  }
  return value as StoryReflectionTrend[];
}

export class GameService {
  private readonly eventById: ReadonlyMap<string, StoryEvent>;

  constructor(private readonly options: GameServiceOptions) {
    if (typeof options.idempotencyExpiresAt !== "function") {
      throw new Error("An idempotency expiry resolver must be provided; no TTL is configured.");
    }
    if (typeof options.selectProfiles !== "function") {
      throw new Error("A profile selector must be provided.");
    }
    const storyResult = validateStoryPack(options.manifest, options.events);
    const profileResult = validateProfileSet(
      options.personalProfiles,
      options.familyProfiles
    );
    if (!storyResult.valid) {
      throw new Error(
        `Story pack ${options.manifest.storyVersion} is invalid:\n${formatStoryValidationIssues(storyResult.errors)}`
      );
    }
    if (!profileResult.valid) {
      throw new Error(
        `Profile set is invalid:\n${formatStoryValidationIssues(profileResult.errors)}`
      );
    }
    this.eventById = new Map(options.events.map((event) => [event.id, event]));
  }

  private initializeNewLife(): GameState {
    const selection = this.options.selectProfiles(
      this.options.personalProfiles,
      this.options.familyProfiles
    );
    try {
      return initializeGameState(
        this.options.personalProfiles,
        this.options.familyProfiles,
        selection.personalOriginProfileId,
        selection.familyProfileId,
        this.options.initializationConfig,
        this.options.manifest,
        this.options.entryAgeMonths
      );
    } catch (error) {
      if (!(error instanceof InitializationError)) throw error;
      throw new GameServiceError(
        "STORY_PACK_UNAVAILABLE",
        "The configured profiles or initialization data are unavailable.",
        { reason: error.code }
      );
    }
  }

  async createInitialLifeInTransaction(
    transaction: Prisma.TransactionClient,
    userId: string,
    now: Date
  ): Promise<PublicGameStateDto> {
    assertValidDate(now, "serverNow");
    if (!await lockUserRowInTransaction(transaction, userId)) {
      throw new GameServiceError("USER_NOT_FOUND", "The user does not exist.");
    }
    if (await loadCurrentGameSaveInTransaction(transaction, userId)) {
      throw new GameServiceError(
        "RESTART_NOT_ALLOWED",
        "The user already has a current life."
      );
    }
    const created = await createGameSaveInTransaction(
      transaction,
      userId,
      this.initializeNewLife(),
      now,
      { isCurrent: true, version: 0 }
    );
    return buildPublicState(created, this.options.events, now);
  }

  async startNewLife(
    userId: string,
    idempotencyKey: string,
    options: { requireEndedCurrentLife?: boolean } = {}
  ): Promise<PublicGameStateDto> {
    assertIdempotencyKey(idempotencyKey);
    const requestFingerprint = fingerprint("restart", {});
    return this.options.client.$transaction(async (transaction) => {
      if (!await lockUserRowInTransaction(transaction, userId)) {
        throw new GameServiceError("USER_NOT_FOUND", "The user does not exist.");
      }
      const now = getServerNow(this.options.clock);
      const existing = await transaction.idempotencyRecord.findUnique({
        where: {
          userId_operation_requestKey: {
            userId,
            operation: "restart",
            requestKey: idempotencyKey
          }
        }
      });
      if (existing) {
        if (existing.expiresAt.getTime() > now.getTime()) {
          if (existing.requestFingerprint !== requestFingerprint) {
            throw new GameServiceError(
              "IDEMPOTENCY_KEY_REUSED",
              "The idempotency key was already used for a different request."
            );
          }
          return parseStoredResponse(existing.responseBody);
        }
        await transaction.idempotencyRecord.delete({ where: { id: existing.id } });
      }

      await lockCurrentGameSaveInTransaction(transaction, userId);
      const current = await loadCurrentGameSaveInTransaction(transaction, userId);
      if (!current && options.requireEndedCurrentLife) {
        throw new GameServiceError("SAVE_NOT_FOUND", "No current save was found.");
      }
      if (current && !current.state.ending) {
        throw new GameServiceError(
          "RESTART_NOT_ALLOWED",
          "The current life has not ended."
        );
      }

      const initialState = this.initializeNewLife();

      if (current) {
        await archiveCurrentGameSaveInTransaction(
          transaction,
          current.id,
          current.version,
          now
        );
      }
      const created = await createGameSaveInTransaction(
        transaction,
        userId,
        initialState,
        now,
        { isCurrent: true, version: 0 }
      );
      const response = buildPublicState(created, this.options.events, now);
      const expiresAt = getExpiry(
        this.options.idempotencyExpiresAt,
        "restart",
        now
      );
      await transaction.idempotencyRecord.create({
        data: {
          userId,
          saveId: current?.id ?? created.id,
          operation: "restart",
          requestKey: idempotencyKey,
          requestFingerprint,
          responseBody: toInputJson(response),
          expiresAt
        }
      });
      return response;
    });
  }

  async getCurrentState(userId: string): Promise<PublicGameStateDto> {
    const save = await this.options.client.$transaction(
      (transaction) => loadCurrentGameSaveInTransaction(transaction, userId),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    );
    if (!save) {
      throw new GameServiceError("SAVE_NOT_FOUND", "No current save was found.");
    }
    return buildPublicState(save, this.options.events, getServerNow(this.options.clock));
  }

  async choose(userId: string, request: ChooseRequest): Promise<PublicGameStateDto> {
    assertChooseRequest(request);
    const requestFingerprint = fingerprint("choose", {
      eventId: request.eventId,
      choiceId: request.choiceId
    });
    return this.options.client.$transaction(async (transaction) => {
      if (!await lockUserRowInTransaction(transaction, userId)) {
        throw new GameServiceError("USER_NOT_FOUND", "The user does not exist.");
      }
      const now = getServerNow(this.options.clock);
      const existing = await transaction.idempotencyRecord.findUnique({
        where: {
          userId_operation_requestKey: {
            userId,
            operation: "choose",
            requestKey: request.idempotencyKey
          }
        }
      });
      if (existing) {
        if (existing.expiresAt.getTime() > now.getTime()) {
          if (existing.requestFingerprint !== requestFingerprint) {
            throw new GameServiceError(
              "IDEMPOTENCY_KEY_REUSED",
              "The idempotency key was already used for a different request."
            );
          }
          return parseStoredResponse(existing.responseBody);
        }
        await transaction.idempotencyRecord.delete({ where: { id: existing.id } });
      }

      await lockCurrentGameSaveInTransaction(transaction, userId);
      const current = await loadCurrentGameSaveInTransaction(transaction, userId);
      if (!current) {
        throw new GameServiceError("SAVE_NOT_FOUND", "No current save was found.");
      }
      if (current.state.ending) {
        throw new GameServiceError("GAME_ALREADY_ENDED", "The life has ended.");
      }
      if (
        current.nextAvailableAt &&
        now.getTime() < current.nextAvailableAt.getTime()
      ) {
        throw new GameServiceError(
          "COOLDOWN_ACTIVE",
          "The next choice is not available yet.",
          {
            serverTime: now.toISOString(),
            nextAvailableAt: current.nextAvailableAt.toISOString(),
            remainingMs: current.nextAvailableAt.getTime() - now.getTime()
          }
        );
      }

      const currentEvent = current.state.currentEventId
        ? this.eventById.get(current.state.currentEventId)
        : undefined;
      if (!currentEvent || currentEvent.id !== request.eventId) {
        throw new GameServiceError(
          "EVENT_MISMATCH",
          "The event does not match the pending event."
        );
      }

      let nextState: GameState;
      try {
        nextState = resolveChoice(
          current.state,
          request.eventId,
          request.choiceId,
          this.options.events
        );
      } catch (error) {
        if (error instanceof GameEngineError) throw mapEngineError(error);
        throw error;
      }
      const selectedChoice = currentEvent.choices.find(
        (choice) => choice.id === request.choiceId
      );
      if (!selectedChoice) {
        throw new GameServiceError(
          "CHOICE_NOT_AVAILABLE",
          "The choice is invalid or currently unavailable."
        );
      }
      const nextAvailableAt = nextState.ending
        ? null
        : new Date(
            now.getTime() + Math.round(selectedChoice.cooldownHours * 3_600_000)
          );
      const updated = await appendGameTurnInTransaction(
        transaction,
        current.id,
        current.version,
        nextState,
        nextAvailableAt,
        now
      );
      const response = buildPublicState(updated, this.options.events, now);
      const expiresAt = getExpiry(
        this.options.idempotencyExpiresAt,
        "choose",
        now
      );
      await transaction.idempotencyRecord.create({
        data: {
          userId,
          saveId: current.id,
          operation: "choose",
          requestKey: request.idempotencyKey,
          requestFingerprint,
          responseBody: toInputJson(response),
          expiresAt
        }
      });
      return response;
    });
  }

  async getReflection(
    userId: string,
    journalEntryId: string
  ): Promise<ReflectionDto> {
    if (typeof journalEntryId !== "string" || journalEntryId.length < 1) {
      throw new GameServiceError("INVALID_REQUEST", "A journal entry ID is required.");
    }
    return this.options.client.$transaction(async (transaction) => {
      const reflection = await transaction.reflectionEntry.findUnique({
        where: { journalEntryId },
        include: {
          save: { select: { userId: true, storyAgeMonths: true } }
        }
      });
      if (!reflection || reflection.save.userId !== userId) {
        throw new GameServiceError(
          "REFLECTION_NOT_FOUND",
          "The reflection was not found."
        );
      }
      if (reflection.save.storyAgeMonths < reflection.unlockAtStoryMonth) {
        return { status: "locked" };
      }
      if (!reflection.viewedAt) {
        const now = getServerNow(this.options.clock);
        await transaction.reflectionEntry.updateMany({
          where: { id: reflection.id, viewedAt: null },
          data: { viewedAt: now }
        });
      }
      const publicReflection = getPublicReflection(
        {
          unlockAtStoryMonth: reflection.unlockAtStoryMonth,
          trends: readTrends(reflection.trends),
          commentary: reflection.commentary
        },
        reflection.save.storyAgeMonths
      );
      if (!publicReflection || publicReflection.status !== "available") {
        throw new GameServiceError(
          "INVALID_SAVE_STATE",
          "The stored reflection could not be opened."
        );
      }
      return {
        status: "viewed",
        trends: publicReflection.trends,
        commentary: publicReflection.commentary
      };
    });
  }
}
