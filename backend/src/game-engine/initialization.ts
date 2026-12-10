import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryManifest
} from "../story/types.js";
import type { CharacterStats, GameState } from "./types.js";

export type InitializationValidationErrorCode =
  | "PROFILE_NOT_FOUND"
  | "INVALID_INITIALIZATION_CONFIG";

export class InitializationError extends Error {
  constructor(
    readonly code: InitializationValidationErrorCode,
    message: string
  ) {
    super(message);
    this.name = "InitializationError";
  }
}

function requireIntegerInRange(
  value: unknown,
  min: number,
  max: number,
  field: string
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      `${field} phải là số nguyên từ ${min} đến ${max}.`
    );
  }
}

function validateExperimentalConfig(
  config: ExperimentalInitializationConfig
): void {
  if (config.status !== "experimental") {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      "Chỉ cấu hình khởi tạo experimental mới được nạp ở M3.2."
    );
  }
  if (!Number.isSafeInteger(config.storyAgeMonths) || config.storyAgeMonths < 0) {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      "storyAgeMonths phải là số nguyên không âm."
    );
  }
  requireIntegerInRange(config.visibleStats.health, 0, 100, "visibleStats.health");
  requireIntegerInRange(config.visibleStats.money, -2_147_483_648, 2_147_483_647, "visibleStats.money");
  requireIntegerInRange(config.visibleStats.mind, 0, 100, "visibleStats.mind");
  requireIntegerInRange(config.visibleStats.social, 0, 100, "visibleStats.social");

  for (const [field, delta] of Object.entries(config.familyModifiers)) {
    if (delta !== 0) {
      throw new InitializationError(
        "INVALID_INITIALIZATION_CONFIG",
        `Gia đình không được thêm modifier thử nghiệm cho ${field}; M3.2 giữ mọi modifier gia đình bằng 0.`
      );
    }
  }
  if (
    typeof config.originConfigVersion !== "string" ||
    config.originConfigVersion.trim().length === 0
  ) {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      "originConfigVersion phải là chuỗi không rỗng."
    );
  }
}

export function initializeGameState(
  personalProfiles: readonly PersonalOriginProfile[],
  familyProfiles: readonly FamilyContextProfile[],
  personalOriginProfileId: string,
  familyProfileId: string,
  config: ExperimentalInitializationConfig,
  manifest: StoryManifest,
  entryAgeMonths: number
): GameState {
  validateExperimentalConfig(config);
  if (!manifest.storyVersion) {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      "Story manifest phải có storyVersion."
    );
  }
  if (config.storyAgeMonths !== entryAgeMonths) {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      "Tuổi khởi tạo thử nghiệm không khớp tuổi entry event."
    );
  }

  const personalProfile = personalProfiles.find(
    (profile) => profile.id === personalOriginProfileId
  );
  if (!personalProfile) {
    throw new InitializationError(
      "PROFILE_NOT_FOUND",
      `Không tìm thấy hồ sơ Nhân "${personalOriginProfileId}".`
    );
  }
  if (personalProfile.data.status !== "experimental") {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      `Hồ sơ Nhân "${personalOriginProfileId}" không được đánh dấu experimental.`
    );
  }

  const familyProfile = familyProfiles.find(
    (profile) => profile.id === familyProfileId
  );
  if (!familyProfile) {
    throw new InitializationError(
      "PROFILE_NOT_FOUND",
      `Không tìm thấy hồ sơ Duyên "${familyProfileId}".`
    );
  }
  if (familyProfile.data.status !== "experimental") {
    throw new InitializationError(
      "INVALID_INITIALIZATION_CONFIG",
      `Hồ sơ Duyên "${familyProfileId}" không được đánh dấu experimental.`
    );
  }

  const draftStats = personalProfile.data.draftStats;
  const stats: CharacterStats = {
    health: config.visibleStats.health,
    money: config.visibleStats.money,
    mind: config.visibleStats.mind,
    social: config.visibleStats.social,
    karma: draftStats.karma,
    burden: draftStats.burden,
    morality: draftStats.morality,
    wisdom: draftStats.wisdom,
    willpower: draftStats.willpower
  };

  return {
    storyAgeMonths: config.storyAgeMonths,
    currentEventId: manifest.entryEventId,
    stats,
    tags: [],
    familyTags: [...familyProfile.data.familyTags],
    turnNumber: 0,
    journal: [],
    ending: null,
    personalOriginProfileId: personalProfile.id,
    familyProfileId: familyProfile.id,
    originConfigVersion: config.originConfigVersion,
    originSnapshot: {
      status: personalProfile.data.status,
      description: personalProfile.data.description,
      draftStats: { ...draftStats }
    },
    familyContext: {
      status: familyProfile.data.status,
      familyContext: familyProfile.data.familyContext,
      openingDescription: familyProfile.data.openingDescription,
      familyTags: [...familyProfile.data.familyTags]
    },
    storyVersion: manifest.storyVersion
  };
}
