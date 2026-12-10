import type {
  EndingType,
  HiddenStatValues,
  StoryReflectionTrend,
  TraitValues,
  VisibleStatValues
} from "../story/types.js";

export type CharacterStats = VisibleStatValues & HiddenStatValues & TraitValues;

export type GameEnding = {
  id: string;
  type: EndingType;
  title: string | null;
  summary: string | null;
  ageMonths: number;
  reason: "health_zero" | "story";
};

export type JournalReflection = {
  unlockAtStoryMonth: number;
  trends: readonly StoryReflectionTrend[];
  commentary: string;
};

export type GameJournalEntry = {
  id: string;
  turnNumber: number;
  eventId: string;
  choiceId: string;
  ageMonths: number;
  eventTitle: string;
  choiceLabel: string;
  journalNote: string;
  consequenceText: string;
  reflection: JournalReflection | null;
};

export type GameState = {
  storyAgeMonths: number;
  currentEventId: string | null;
  stats: CharacterStats;
  tags: readonly string[];
  familyTags: readonly string[];
  turnNumber: number;
  journal: readonly GameJournalEntry[];
  ending: GameEnding | null;
  personalOriginProfileId: string;
  familyProfileId: string;
  originConfigVersion: string;
  originSnapshot: Readonly<Record<string, unknown>>;
  familyContext: Readonly<Record<string, unknown>>;
  storyVersion: string;
};

export type PublicReflection =
  | { status: "locked" }
  | {
      status: "available";
      trends: readonly StoryReflectionTrend[];
      commentary: string;
    };

export type PublicJournalEntry = {
  turnNumber: number;
  ageMonths: number;
  eventTitle: string;
  choiceLabel: string;
  journalNote: string;
  consequenceText: string;
  reflection: PublicReflection | null;
};

export type PublicGameState = {
  storyAgeMonths: number;
  currentEventId: string | null;
  visibleStats: VisibleStatValues;
  isEnded: boolean;
  ending: {
    id: string;
    type: EndingType;
    title: string | null;
    summary: string | null;
    ageMonths: number;
  } | null;
  journal: PublicJournalEntry[];
};

export type PublicChoice = {
  id: string;
  label: string;
};

export type GameEngineErrorCode =
  | "INVALID_GAME_STATE"
  | "INVALID_STORY_DATA"
  | "GAME_ALREADY_ENDED"
  | "EVENT_NOT_FOUND"
  | "EVENT_MISMATCH"
  | "EVENT_NOT_AVAILABLE"
  | "CHOICE_NOT_AVAILABLE"
  | "STORY_TRANSITION_INVALID"
  | "MONEY_OVERFLOW";
