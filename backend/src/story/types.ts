export type CharacterStage = "child" | "teen" | "adult" | "senior";

export type EndingType = "early" | "late";

export type ReflectionDimension = "karma" | "burden" | "morality" | "wisdom" | "willpower";

export type ReflectionDirection = "increase" | "decrease" | "unchanged";

export type StoryManifest = {
  schemaVersion: "2.0";
  storyVersion: string;
  entryEventId: string;
  eventsFile: "storyEvents.json";
  language: "vi-VN";
};

export type StoryCondition = {
  minHealth?: number | null;
  maxHealth?: number | null;
  requiredTags?: string[];
  excludedTags?: string[];
  minKarma?: number | null;
  minBurden?: number | null;
  minMorality?: number | null;
  minWisdom?: number | null;
  minWillpower?: number | null;
  requiredFamilyTags?: string[];
  excludedFamilyTags?: string[];
};

export type VisibleStatValues = {
  health: number;
  money: number;
  mind: number;
  social: number;
};

export type HiddenStatValues = {
  karma: number;
  burden: number;
};

export type TraitValues = {
  morality: number;
  wisdom: number;
  willpower: number;
};

export type VisibleStatDeltas = VisibleStatValues;

export type HiddenStatDeltas = HiddenStatValues;

export type TraitDeltas = TraitValues;

export type StoryEffects = {
  visible: VisibleStatDeltas;
  hidden: HiddenStatDeltas;
  traits: TraitDeltas;
  addTags: string[];
  removeTags: string[];
};

export type StoryReflectionTrend = {
  dimension: ReflectionDimension;
  direction: ReflectionDirection;
  label: string;
};

export type StoryReflection = {
  unlockAfterStoryMonths: number;
  trends: StoryReflectionTrend[];
  commentary: string;
};

export type StoryChoice = {
  id: string;
  label: string;
  hiddenCondition: StoryCondition | null;
  consequenceText: string;
  journalNote: string;
  effects: StoryEffects;
  reflection: StoryReflection | null;
  cooldownHours: number;
  nextEventId: string;
};

export type StoryEvent = {
  id: string;
  ageMonths: number;
  stage: string;
  title: string;
  storyText: string;
  characterStage: CharacterStage;
  conditions: StoryCondition;
  isEnding: boolean;
  endingType: EndingType | null;
  endingTitle: string | null;
  choices: StoryChoice[];
};

export type PersonalOriginDraftStats = {
  karma: number;
  burden: number;
  morality: number;
  wisdom: number;
  willpower: number;
};

export type PersonalOriginData = {
  status: "experimental";
  description: string;
  draftStats: PersonalOriginDraftStats;
};

export type FamilyContextData = {
  status: "experimental";
  familyContext: string;
  openingDescription: string;
  familyTags: string[];
};

export type PersonalOriginProfile = {
  id: string;
  data: PersonalOriginData;
};

export type FamilyContextProfile = {
  id: string;
  data: FamilyContextData;
};

export type ExperimentalInitializationConfig = {
  status: "experimental";
  storyAgeMonths: number;
  visibleStats: VisibleStatValues;
  originConfigVersion: string;
  familyModifiers: {
    health: number;
    money: number;
    mind: number;
    social: number;
    karma: number;
    burden: number;
    morality: number;
    wisdom: number;
    willpower: number;
  };
};

export type StoryValidationIssue = {
  path: string;
  message: string;
};

export type StoryValidationResult = {
  valid: boolean;
  errors: StoryValidationIssue[];
  warnings: StoryValidationIssue[];
};
