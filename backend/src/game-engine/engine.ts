import type {
  StoryCondition,
  StoryEvent,
  StoryReflection
} from "../story/types.js";
import type {
  CharacterStats,
  GameEngineErrorCode,
  GameJournalEntry,
  GameState,
  JournalReflection,
  PublicChoice,
  PublicGameState,
  PublicReflection
} from "./types.js";

const INT32_MIN = -2_147_483_648;
const INT32_MAX = 2_147_483_647;
const TAG_PATTERN = /^[a-z][a-z0-9_]*$/;

export class GameEngineError extends Error {
  constructor(
    readonly code: GameEngineErrorCode,
    message: string
  ) {
    super(message);
    this.name = "GameEngineError";
  }
}

type ConditionContext = Pick<GameState, "stats" | "tags" | "familyTags">;

function isIntegerInRange(value: number, min: number, max: number): boolean {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

function assertValidStats(stats: CharacterStats): void {
  const boundedStats: Array<[keyof CharacterStats, number, number]> = [
    ["health", 0, 100],
    ["mind", 0, 100],
    ["social", 0, 100],
    ["morality", 0, 100],
    ["wisdom", 0, 100],
    ["willpower", 0, 100],
    ["karma", 0, 1000],
    ["burden", 0, 1000]
  ];

  for (const [stat, min, max] of boundedStats) {
    if (!isIntegerInRange(stats[stat], min, max)) {
      throw new GameEngineError(
        "INVALID_GAME_STATE",
        `Trạng thái có chỉ số ${stat} ngoài miền ${min}–${max}.`
      );
    }
  }

  if (!isIntegerInRange(stats.money, INT32_MIN, INT32_MAX)) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "Trạng thái có money không phải số nguyên int32."
    );
  }
}

function assertValidGameState(state: GameState): void {
  if (!Number.isSafeInteger(state.storyAgeMonths) || state.storyAgeMonths < 0) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "storyAgeMonths phải là số nguyên không âm."
    );
  }
  if (!Number.isSafeInteger(state.turnNumber) || state.turnNumber < 0) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "turnNumber phải là số nguyên không âm."
    );
  }
  if (
    typeof state.personalOriginProfileId !== "string" ||
    typeof state.familyProfileId !== "string" ||
    typeof state.originConfigVersion !== "string" ||
    typeof state.storyVersion !== "string"
  ) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "Trạng thái thiếu metadata Nhân, Duyên hoặc story version."
    );
  }
  if (!Array.isArray(state.tags) || !Array.isArray(state.familyTags) || !Array.isArray(state.journal)) {
    throw new GameEngineError("INVALID_GAME_STATE", "Trạng thái chứa danh sách không hợp lệ.");
  }
  if (
    state.tags.some((tag) => typeof tag !== "string") ||
    state.familyTags.some((tag) => typeof tag !== "string")
  ) {
    throw new GameEngineError("INVALID_GAME_STATE", "Tag trong trạng thái phải là chuỗi.");
  }
  assertValidStats(state.stats);

  if (state.ending === null && state.currentEventId === null) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "Cuộc đời đang diễn ra phải có currentEventId."
    );
  }
  if (state.ending !== null && state.currentEventId !== null) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "Cuộc đời đã kết thúc không được có currentEventId."
    );
  }
}

function indexEvents(events: readonly StoryEvent[]): Map<string, StoryEvent> {
  const eventById = new Map<string, StoryEvent>();
  for (const event of events) {
    if (eventById.has(event.id)) {
      throw new GameEngineError(
        "INVALID_STORY_DATA",
        `Story pack chứa event ID trùng "${event.id}".`
      );
    }
    eventById.set(event.id, event);
  }
  return eventById;
}

function getCurrentEvent(
  state: GameState,
  requestedEventId: string,
  eventById: ReadonlyMap<string, StoryEvent>
): StoryEvent {
  if (state.ending !== null) {
    throw new GameEngineError("GAME_ALREADY_ENDED", "Cuộc đời đã kết thúc.");
  }
  if (state.currentEventId !== requestedEventId) {
    throw new GameEngineError("EVENT_MISMATCH", "Event không khớp sự kiện đang chờ.");
  }

  const event = eventById.get(requestedEventId);
  if (!event) {
    throw new GameEngineError("EVENT_NOT_FOUND", "Không tìm thấy event trong Story Pack.");
  }
  if (event.ageMonths !== state.storyAgeMonths) {
    throw new GameEngineError(
      "INVALID_GAME_STATE",
      "Tuổi truyện không khớp với sự kiện đang chờ."
    );
  }
  if (event.isEnding) {
    throw new GameEngineError(
      "EVENT_NOT_AVAILABLE",
      "Ending event được xử lý tự động, không nhận lựa chọn."
    );
  }
  if (!matchesConditions(state, event.conditions)) {
    throw new GameEngineError(
      "EVENT_NOT_AVAILABLE",
      "Điều kiện của sự kiện đang chờ không còn thỏa mãn."
    );
  }
  return event;
}

function getUniqueChoice(event: StoryEvent, choiceId: string) {
  const matches = event.choices.filter((choice) => choice.id === choiceId);
  if (matches.length !== 1) {
    throw new GameEngineError(
      "CHOICE_NOT_AVAILABLE",
      "Lựa chọn không hợp lệ hoặc hiện không khả dụng."
    );
  }
  return matches[0];
}

function clampDelta(current: number, delta: number, min: number, max: number): number {
  if (!Number.isSafeInteger(delta)) {
    throw new GameEngineError(
      "INVALID_STORY_DATA",
      "Effect delta phải là số nguyên an toàn."
    );
  }
  if (delta > max - current) {
    return max;
  }
  if (delta < min - current) {
    return min;
  }
  return current + delta;
}

function addMoney(current: number, delta: number): number {
  if (!Number.isSafeInteger(delta)) {
    throw new GameEngineError(
      "INVALID_STORY_DATA",
      "Effect delta của money phải là số nguyên an toàn."
    );
  }
  if (delta > INT32_MAX - current || delta < INT32_MIN - current) {
    throw new GameEngineError("MONEY_OVERFLOW", "Effect làm money vượt miền int32.");
  }
  return current + delta;
}

function applyEffects(state: GameState, choice: StoryEvent["choices"][number]): CharacterStats {
  const effects = choice.effects;
  return {
    health: clampDelta(state.stats.health, effects.visible.health, 0, 100),
    money: addMoney(state.stats.money, effects.visible.money),
    mind: clampDelta(state.stats.mind, effects.visible.mind, 0, 100),
    social: clampDelta(state.stats.social, effects.visible.social, 0, 100),
    karma: clampDelta(state.stats.karma, effects.hidden.karma, 0, 1000),
    burden: clampDelta(state.stats.burden, effects.hidden.burden, 0, 1000),
    morality: clampDelta(state.stats.morality, effects.traits.morality, 0, 100),
    wisdom: clampDelta(state.stats.wisdom, effects.traits.wisdom, 0, 100),
    willpower: clampDelta(state.stats.willpower, effects.traits.willpower, 0, 100)
  };
}

function applyTagEffects(
  stateTags: readonly string[],
  addTags: readonly string[],
  removeTags: readonly string[]
): string[] {
  const removed = new Set(removeTags);
  const added = new Set(addTags);
  for (const tag of added) {
    if (!TAG_PATTERN.test(tag)) {
      throw new GameEngineError("INVALID_STORY_DATA", `Tag không hợp lệ: "${tag}".`);
    }
    if (removed.has(tag)) {
      throw new GameEngineError(
        "INVALID_STORY_DATA",
        `Tag "${tag}" không thể vừa được thêm vừa bị xóa.`
      );
    }
  }
  for (const tag of removed) {
    if (!TAG_PATTERN.test(tag)) {
      throw new GameEngineError("INVALID_STORY_DATA", `Tag không hợp lệ: "${tag}".`);
    }
  }

  const result = new Set(stateTags);
  for (const tag of removed) {
    result.delete(tag);
  }
  for (const tag of added) {
    result.add(tag);
  }
  return [...result];
}

function createJournalReflection(
  eventAgeMonths: number,
  reflection: StoryReflection | null
): JournalReflection | null {
  if (reflection === null) {
    return null;
  }
  if (
    !Number.isSafeInteger(reflection.unlockAfterStoryMonths) ||
    reflection.unlockAfterStoryMonths < 0
  ) {
    throw new GameEngineError(
      "INVALID_STORY_DATA",
      "unlockAfterStoryMonths phải là số nguyên không âm."
    );
  }

  const unlockAtStoryMonth = eventAgeMonths + reflection.unlockAfterStoryMonths;
  if (!Number.isSafeInteger(unlockAtStoryMonth)) {
    throw new GameEngineError(
      "INVALID_STORY_DATA",
      "Mốc mở khóa reflection vượt miền số nguyên an toàn."
    );
  }

  return {
    unlockAtStoryMonth,
    trends: reflection.trends.map((trend) => ({ ...trend })),
    commentary: reflection.commentary
  };
}

export function matchesConditions(
  context: ConditionContext,
  conditions: StoryCondition
): boolean {
  const stats = context.stats;
  if (conditions.minHealth != null && stats.health < conditions.minHealth) return false;
  if (conditions.maxHealth != null && stats.health > conditions.maxHealth) return false;
  if (conditions.minKarma != null && stats.karma < conditions.minKarma) return false;
  if (conditions.minBurden != null && stats.burden < conditions.minBurden) return false;
  if (conditions.minMorality != null && stats.morality < conditions.minMorality) return false;
  if (conditions.minWisdom != null && stats.wisdom < conditions.minWisdom) return false;
  if (conditions.minWillpower != null && stats.willpower < conditions.minWillpower) return false;

  const tags = new Set(context.tags);
  const familyTags = new Set(context.familyTags);
  if ((conditions.requiredTags ?? []).some((tag) => !tags.has(tag))) return false;
  if ((conditions.excludedTags ?? []).some((tag) => tags.has(tag))) return false;
  if ((conditions.requiredFamilyTags ?? []).some((tag) => !familyTags.has(tag))) return false;
  if ((conditions.excludedFamilyTags ?? []).some((tag) => familyTags.has(tag))) return false;
  return true;
}

export function getAvailableChoices(
  state: GameState,
  eventId: string,
  events: readonly StoryEvent[]
): PublicChoice[] {
  assertValidGameState(state);
  const eventById = indexEvents(events);
  const event = getCurrentEvent(state, eventId, eventById);

  return event.choices
    .filter(
      (choice) =>
        choice.hiddenCondition === null ||
        matchesConditions(state, choice.hiddenCondition)
    )
    .map(({ id, label }) => ({ id, label }));
}

/** `events` must be validator-approved server data; request input is limited to event and choice IDs. */
export function resolveChoice(
  state: GameState,
  eventId: string,
  choiceId: string,
  events: readonly StoryEvent[]
): GameState {
  assertValidGameState(state);
  const eventById = indexEvents(events);
  const event = getCurrentEvent(state, eventId, eventById);
  const choice = getUniqueChoice(event, choiceId);
  if (choice.hiddenCondition !== null && !matchesConditions(state, choice.hiddenCondition)) {
    throw new GameEngineError(
      "CHOICE_NOT_AVAILABLE",
      "Lựa chọn không hợp lệ hoặc hiện không khả dụng."
    );
  }

  const nextEvent = eventById.get(choice.nextEventId);
  if (
    !nextEvent ||
    !Number.isSafeInteger(nextEvent.ageMonths) ||
    nextEvent.ageMonths < 0 ||
    nextEvent.ageMonths < event.ageMonths
  ) {
    throw new GameEngineError(
      "STORY_TRANSITION_INVALID",
      "Event đích không tồn tại hoặc có tuổi truyện không hợp lệ."
    );
  }

  const stats = applyEffects(state, choice);
  const tags = applyTagEffects(state.tags, choice.effects.addTags, choice.effects.removeTags);
  const nextTurnNumber = state.turnNumber + 1;
  if (!Number.isSafeInteger(nextTurnNumber)) {
    throw new GameEngineError("INVALID_GAME_STATE", "turnNumber đã vượt miền số nguyên an toàn.");
  }
  const journalEntryId = `turn_${nextTurnNumber}`;
  if (state.journal.some((entry) => entry.id === journalEntryId)) {
    throw new GameEngineError("INVALID_GAME_STATE", "ID journal bị trùng trong trạng thái.");
  }

  const journalEntry: GameJournalEntry = {
    id: journalEntryId,
    turnNumber: nextTurnNumber,
    eventId: event.id,
    choiceId: choice.id,
    ageMonths: event.ageMonths,
    eventTitle: event.title,
    choiceLabel: choice.label,
    journalNote: choice.journalNote,
    consequenceText: choice.consequenceText,
    reflection: createJournalReflection(event.ageMonths, choice.reflection)
  };
  const journal = [...state.journal, journalEntry];

  if (stats.health <= 0) {
    return {
      storyAgeMonths: event.ageMonths,
      currentEventId: null,
      stats,
      tags,
      familyTags: [...state.familyTags],
      turnNumber: nextTurnNumber,
      journal,
      ending: {
        id: "ending_health_zero",
        type: "early",
        title: null,
        summary: null,
        ageMonths: event.ageMonths,
        reason: "health_zero"
      },
      personalOriginProfileId: state.personalOriginProfileId,
      familyProfileId: state.familyProfileId,
      originConfigVersion: state.originConfigVersion,
      originSnapshot: state.originSnapshot,
      familyContext: state.familyContext,
      storyVersion: state.storyVersion
    };
  }

  const nextContext: ConditionContext = {
    stats,
    tags,
    familyTags: state.familyTags
  };
  if (!matchesConditions(nextContext, nextEvent.conditions)) {
    throw new GameEngineError(
      "STORY_TRANSITION_INVALID",
      "Điều kiện của event đích không thỏa mãn sau khi áp dụng effects."
    );
  }

  if (nextEvent.isEnding) {
    if (nextEvent.endingType === null || nextEvent.endingTitle === null) {
      throw new GameEngineError(
        "INVALID_STORY_DATA",
        `Ending event "${nextEvent.id}" thiếu loại hoặc tiêu đề.`
      );
    }
    return {
      storyAgeMonths: nextEvent.ageMonths,
      currentEventId: null,
      stats,
      tags,
      familyTags: [...state.familyTags],
      turnNumber: nextTurnNumber,
      journal,
      ending: {
        id: nextEvent.id,
        type: nextEvent.endingType,
        title: nextEvent.endingTitle,
        summary: nextEvent.storyText,
        ageMonths: nextEvent.ageMonths,
        reason: "story"
      },
      personalOriginProfileId: state.personalOriginProfileId,
      familyProfileId: state.familyProfileId,
      originConfigVersion: state.originConfigVersion,
      originSnapshot: state.originSnapshot,
      familyContext: state.familyContext,
      storyVersion: state.storyVersion
    };
  }

  return {
    storyAgeMonths: nextEvent.ageMonths,
    currentEventId: nextEvent.id,
    stats,
    tags,
    familyTags: [...state.familyTags],
    turnNumber: nextTurnNumber,
    journal,
    ending: null,
    personalOriginProfileId: state.personalOriginProfileId,
    familyProfileId: state.familyProfileId,
    originConfigVersion: state.originConfigVersion,
    originSnapshot: state.originSnapshot,
    familyContext: state.familyContext,
    storyVersion: state.storyVersion
  };
}

export function getPublicReflection(
  reflection: JournalReflection | null,
  storyAgeMonths: number
): PublicReflection | null {
  if (reflection === null) {
    return null;
  }
  if (storyAgeMonths < reflection.unlockAtStoryMonth) {
    return { status: "locked" };
  }
  return {
    status: "available",
    trends: reflection.trends.map((trend) => ({ ...trend })),
    commentary: reflection.commentary
  };
}

export function toPublicGameState(state: GameState): PublicGameState {
  assertValidGameState(state);
  return {
    storyAgeMonths: state.storyAgeMonths,
    currentEventId: state.currentEventId,
    visibleStats: {
      health: state.stats.health,
      money: state.stats.money,
      mind: state.stats.mind,
      social: state.stats.social
    },
    isEnded: state.ending !== null,
    ending: state.ending
      ? {
          id: state.ending.id,
          type: state.ending.type,
          title: state.ending.title,
          summary: state.ending.summary,
          ageMonths: state.ending.ageMonths
        }
      : null,
    journal: state.journal.map((entry) => ({
      turnNumber: entry.turnNumber,
      ageMonths: entry.ageMonths,
      eventTitle: entry.eventTitle,
      choiceLabel: entry.choiceLabel,
      journalNote: entry.journalNote,
      consequenceText: entry.consequenceText,
      reflection: getPublicReflection(entry.reflection, state.storyAgeMonths)
    }))
  };
}
