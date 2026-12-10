import type {
  StoryCondition,
  StoryEvent,
  StoryManifest,
  StoryValidationIssue,
  StoryValidationResult
} from "./types.js";

const EVENT_ID_PATTERN = /^evt_[a-z0-9_]+$/;
const CHOICE_ID_PATTERN = /^opt_[a-z0-9_]+$/;
const TAG_PATTERN = /^[a-z][a-z0-9_]*$/;
const CHARACTER_STAGES = new Set(["child", "teen", "adult", "senior"]);
const ENDING_TYPES = new Set(["early", "late"]);
const REFLECTION_DIMENSIONS = new Set(["karma", "burden", "morality", "wisdom", "willpower"]);
const REFLECTION_DIRECTIONS = new Set(["increase", "decrease", "unchanged"]);
const CONDITION_FIELDS = new Set([
  "minHealth",
  "maxHealth",
  "requiredTags",
  "excludedTags",
  "minKarma",
  "minBurden",
  "minMorality",
  "minWisdom",
  "minWillpower",
  "requiredFamilyTags",
  "excludedFamilyTags"
]);
const CONDITION_RANGES: Record<string, { min: number; max: number }> = {
  minHealth: { min: 0, max: 100 },
  maxHealth: { min: 0, max: 100 },
  minKarma: { min: 0, max: 1000 },
  minBurden: { min: 0, max: 1000 },
  minMorality: { min: 0, max: 100 },
  minWisdom: { min: 0, max: 100 },
  minWillpower: { min: 0, max: 100 }
};
const EFFECT_GROUP_FIELDS: Record<string, readonly string[]> = {
  visible: ["health", "money", "mind", "social"],
  hidden: ["karma", "burden"],
  traits: ["morality", "wisdom", "willpower"]
};
const EVENT_FIELDS = [
  "id",
  "ageMonths",
  "stage",
  "title",
  "storyText",
  "characterStage",
  "conditions",
  "isEnding",
  "endingType",
  "endingTitle",
  "choices"
];
const CHOICE_FIELDS = [
  "id",
  "label",
  "hiddenCondition",
  "consequenceText",
  "journalNote",
  "effects",
  "reflection",
  "cooldownHours",
  "nextEventId"
];

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyFields(
  value: Record<string, unknown>,
  fields: ReadonlySet<string> | readonly string[],
  path: string,
  errors: StoryValidationIssue[]
): void {
  const allowedFields = fields instanceof Set ? fields : new Set(fields);
  for (const field of Object.keys(value)) {
    if (!allowedFields.has(field)) {
      errors.push({ path: `${path}.${field}`, message: "Field này không được hỗ trợ." });
    }
  }
}

function requireFields(
  value: Record<string, unknown>,
  fields: readonly string[],
  path: string,
  errors: StoryValidationIssue[]
): void {
  for (const field of fields) {
    if (!Object.hasOwn(value, field)) {
      errors.push({ path: `${path}.${field}`, message: "Thiếu trường bắt buộc." });
    }
  }
}

function requireNonEmptyString(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push({ path, message: "Phải là chuỗi không rỗng." });
    return false;
  }
  return true;
}

function validateCondition(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): value is StoryCondition {
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là một object điều kiện." });
    return false;
  }

  hasOnlyFields(value, CONDITION_FIELDS, path, errors);

  for (const [field, range] of Object.entries(CONDITION_RANGES)) {
    if (!Object.hasOwn(value, field) || value[field] === null) {
      continue;
    }

    const threshold = value[field];
    if (
      typeof threshold !== "number" ||
      !Number.isSafeInteger(threshold) ||
      threshold < range.min ||
      threshold > range.max
    ) {
      errors.push({
        path: `${path}.${field}`,
        message: `Phải là số nguyên từ ${range.min} đến ${range.max}, hoặc null.`
      });
    }
  }

  if (
    typeof value.minHealth === "number" &&
    typeof value.maxHealth === "number" &&
    value.minHealth > value.maxHealth
  ) {
    errors.push({
      path: `${path}.maxHealth`,
      message: "maxHealth không được nhỏ hơn minHealth."
    });
  }

  validateTagPair(value, "requiredTags", "excludedTags", path, errors);
  validateTagPair(value, "requiredFamilyTags", "excludedFamilyTags", path, errors);
  return true;
}

function validateTagPair(
  value: Record<string, unknown>,
  requiredField: string,
  excludedField: string,
  path: string,
  errors: StoryValidationIssue[]
): void {
  const required = validateTagArray(value[requiredField], `${path}.${requiredField}`, errors);
  const excluded = validateTagArray(value[excludedField], `${path}.${excludedField}`, errors);

  if (required && excluded) {
    const requiredTags = new Set(required);
    for (const tag of excluded) {
      if (requiredTags.has(tag)) {
        errors.push({
          path: `${path}.${excludedField}`,
          message: `Tag "${tag}" đồng thời được yêu cầu và loại trừ.`
        });
      }
    }
  }
}

function validateTagArray(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): string[] | null {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    errors.push({ path, message: "Phải là mảng tag." });
    return null;
  }

  const seen = new Set<string>();
  const validTags: string[] = [];
  value.forEach((tag, index) => {
    const tagPath = `${path}[${index}]`;
    if (typeof tag !== "string" || !TAG_PATTERN.test(tag)) {
      errors.push({
        path: tagPath,
        message: "Tag phải khớp định dạng snake_case: chữ thường, số và dấu gạch dưới."
      });
      return;
    }
    if (seen.has(tag)) {
      errors.push({ path: tagPath, message: `Tag "${tag}" bị lặp.` });
      return;
    }
    seen.add(tag);
    validTags.push(tag);
  });
  return validTags;
}

function validateEffects(value: unknown, path: string, errors: StoryValidationIssue[]): void {
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là object effects." });
    return;
  }

  hasOnlyFields(value, ["visible", "hidden", "traits", "addTags", "removeTags"], path, errors);
  requireFields(value, ["visible", "hidden", "traits", "addTags", "removeTags"], path, errors);

  for (const [group, numericFields] of Object.entries(EFFECT_GROUP_FIELDS)) {
    const groupPath = `${path}.${group}`;
    const deltas = value[group];
    if (!isRecord(deltas)) {
      errors.push({ path: groupPath, message: "Phải là object delta." });
      continue;
    }

    hasOnlyFields(deltas, numericFields, groupPath, errors);
    requireFields(deltas, numericFields, groupPath, errors);
    for (const field of numericFields) {
      const delta = deltas[field];
      if (typeof delta !== "number" || !Number.isSafeInteger(delta)) {
        errors.push({
          path: `${groupPath}.${field}`,
          message: "Delta phải là số nguyên an toàn; delta âm được phép."
        });
      }
    }
  }

  const addedTags = validateTagArray(value.addTags, `${path}.addTags`, errors);
  const removedTags = validateTagArray(value.removeTags, `${path}.removeTags`, errors);
  if (addedTags && removedTags) {
    const additions = new Set(addedTags);
    for (const tag of removedTags) {
      if (additions.has(tag)) {
        errors.push({
          path: `${path}.removeTags`,
          message: `Tag "${tag}" không thể vừa được thêm vừa bị xóa.`
        });
      }
    }
  }
}

function validateReflection(value: unknown, path: string, errors: StoryValidationIssue[]): void {
  if (value === null) {
    return;
  }
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là null hoặc object chiêm nghiệm." });
    return;
  }

  hasOnlyFields(value, ["unlockAfterStoryMonths", "trends", "commentary"], path, errors);
  requireFields(value, ["unlockAfterStoryMonths", "trends", "commentary"], path, errors);

  if (
    typeof value.unlockAfterStoryMonths !== "number" ||
    !Number.isSafeInteger(value.unlockAfterStoryMonths) ||
    value.unlockAfterStoryMonths < 0
  ) {
    errors.push({
      path: `${path}.unlockAfterStoryMonths`,
      message: "Phải là số nguyên không âm tính theo tháng truyện."
    });
  }

  if (!Array.isArray(value.trends) || value.trends.length === 0) {
    errors.push({ path: `${path}.trends`, message: "Phải có ít nhất một xu hướng." });
  } else {
    value.trends.forEach((trend, index) => {
      const trendPath = `${path}.trends[${index}]`;
      if (!isRecord(trend)) {
        errors.push({ path: trendPath, message: "Phải là object xu hướng." });
        return;
      }

      hasOnlyFields(trend, ["dimension", "direction", "label"], trendPath, errors);
      requireFields(trend, ["dimension", "direction", "label"], trendPath, errors);
      if (!REFLECTION_DIMENSIONS.has(String(trend.dimension))) {
        errors.push({
          path: `${trendPath}.dimension`,
          message: "Phải là karma, burden, morality, wisdom hoặc willpower."
        });
      }
      if (!REFLECTION_DIRECTIONS.has(String(trend.direction))) {
        errors.push({
          path: `${trendPath}.direction`,
          message: "Phải là increase, decrease hoặc unchanged."
        });
      }
      requireNonEmptyString(trend.label, `${trendPath}.label`, errors);
    });
  }

  requireNonEmptyString(value.commentary, `${path}.commentary`, errors);
}

function validateReflectionConsistency(
  reflection: unknown,
  effects: unknown,
  path: string,
  errors: StoryValidationIssue[]
): void {
  if (!isRecord(reflection) || !Array.isArray(reflection.trends) || !isRecord(effects)) {
    return;
  }

  const statGroups: Record<string, string> = {
    karma: "hidden",
    burden: "hidden",
    morality: "traits",
    wisdom: "traits",
    willpower: "traits"
  };
  reflection.trends.forEach((trend, index) => {
    if (!isRecord(trend) || typeof trend.dimension !== "string" || typeof trend.direction !== "string") {
      return;
    }

    const group = statGroups[trend.dimension];
    const deltas = group ? effects[group] : undefined;
    if (!isRecord(deltas)) {
      return;
    }

    const delta = deltas[trend.dimension];
    if (typeof delta !== "number") {
      return;
    }
    const contradictsDelta =
      (delta === 0 && trend.direction !== "unchanged") ||
      (delta > 0 && trend.direction === "decrease") ||
      (delta < 0 && trend.direction === "increase");
    if (contradictsDelta) {
      errors.push({
        path: `${path}.trends[${index}].direction`,
        message: `Hướng "${trend.direction}" không nhất quán với delta ${delta} của ${trend.dimension}.`
      });
    }
  });
}

function validateChoice(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): value is Record<string, unknown> {
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là object choice." });
    return false;
  }

  hasOnlyFields(value, CHOICE_FIELDS, path, errors);
  requireFields(value, CHOICE_FIELDS, path, errors);

  if (requireNonEmptyString(value.id, `${path}.id`, errors) && !CHOICE_ID_PATTERN.test(value.id)) {
    errors.push({
      path: `${path}.id`,
      message: "Choice ID phải khớp định dạng opt_{slug} bằng chữ thường, số và dấu gạch dưới."
    });
  }
  requireNonEmptyString(value.label, `${path}.label`, errors);
  requireNonEmptyString(value.consequenceText, `${path}.consequenceText`, errors);
  requireNonEmptyString(value.journalNote, `${path}.journalNote`, errors);

  if (value.hiddenCondition !== null) {
    validateCondition(value.hiddenCondition, `${path}.hiddenCondition`, errors);
  }
  validateEffects(value.effects, `${path}.effects`, errors);
  validateReflection(value.reflection, `${path}.reflection`, errors);
  validateReflectionConsistency(value.reflection, value.effects, `${path}.reflection`, errors);

  if (
    typeof value.cooldownHours !== "number" ||
    !Number.isFinite(value.cooldownHours) ||
    value.cooldownHours < 0
  ) {
    errors.push({
      path: `${path}.cooldownHours`,
      message: "Phải là số hữu hạn không âm."
    });
  }
  requireNonEmptyString(value.nextEventId, `${path}.nextEventId`, errors);
  return true;
}

function validateEvent(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): value is StoryEvent {
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là object event." });
    return false;
  }

  hasOnlyFields(value, EVENT_FIELDS, path, errors);
  requireFields(value, EVENT_FIELDS, path, errors);

  if (requireNonEmptyString(value.id, `${path}.id`, errors) && !EVENT_ID_PATTERN.test(value.id)) {
    errors.push({
      path: `${path}.id`,
      message: "Event ID phải khớp định dạng evt_{slug} bằng chữ thường, số và dấu gạch dưới."
    });
  }
  if (
    typeof value.ageMonths !== "number" ||
    !Number.isSafeInteger(value.ageMonths) ||
    value.ageMonths < 0
  ) {
    errors.push({
      path: `${path}.ageMonths`,
      message: "Phải là số nguyên không âm tính theo tháng truyện."
    });
  }

  for (const field of ["stage", "title", "storyText"]) {
    requireNonEmptyString(value[field], `${path}.${field}`, errors);
  }
  if (!CHARACTER_STAGES.has(String(value.characterStage))) {
    errors.push({
      path: `${path}.characterStage`,
      message: "Phải là child, teen, adult hoặc senior."
    });
  }
  validateCondition(value.conditions, `${path}.conditions`, errors);

  const isEnding = value.isEnding;
  if (typeof isEnding !== "boolean") {
    errors.push({ path: `${path}.isEnding`, message: "Phải là boolean." });
  }

  if (!Array.isArray(value.choices)) {
    errors.push({ path: `${path}.choices`, message: "Phải là mảng choices." });
  } else {
    const choiceIds = new Set<string>();
    let ordinaryChoices = 0;
    value.choices.forEach((choice, index) => {
      const choicePath = `${path}.choices[${index}]`;
      if (!validateChoice(choice, choicePath, errors)) {
        return;
      }

      if (typeof choice.id === "string") {
        if (choiceIds.has(choice.id)) {
          errors.push({
            path: `${choicePath}.id`,
            message: `Choice ID "${choice.id}" bị lặp trong event này.`
          });
        }
        choiceIds.add(choice.id);
      }
      if (choice.hiddenCondition === null) {
        ordinaryChoices += 1;
      }
    });

    if (isEnding === true && value.choices.length !== 0) {
      errors.push({ path: `${path}.choices`, message: "Ending event phải có choices rỗng." });
    }
    if (isEnding === false && ordinaryChoices < 2) {
      errors.push({
        path: `${path}.choices`,
        message: "Event thường phải có ít nhất hai choice cơ bản (hiddenCondition: null)."
      });
    }
  }

  if (isEnding === true) {
    if (!ENDING_TYPES.has(String(value.endingType))) {
      errors.push({ path: `${path}.endingType`, message: "Ending type phải là early hoặc late." });
    }
    requireNonEmptyString(value.endingTitle, `${path}.endingTitle`, errors);
  } else if (isEnding === false) {
    if (value.endingType !== null) {
      errors.push({ path: `${path}.endingType`, message: "Event thường phải có endingType: null." });
    }
    if (value.endingTitle !== null) {
      errors.push({ path: `${path}.endingTitle`, message: "Event thường phải có endingTitle: null." });
    }
  }

  return true;
}

function validateManifest(
  value: unknown,
  errors: StoryValidationIssue[]
): value is StoryManifest {
  const path = "manifest";
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là object story manifest." });
    return false;
  }

  const fields = ["schemaVersion", "storyVersion", "entryEventId", "eventsFile", "language"];
  hasOnlyFields(value, fields, path, errors);
  requireFields(value, fields, path, errors);

  if (value.schemaVersion !== "2.0") {
    errors.push({ path: `${path}.schemaVersion`, message: 'Phải là "2.0".' });
  }
  requireNonEmptyString(value.storyVersion, `${path}.storyVersion`, errors);
  if (
    requireNonEmptyString(value.entryEventId, `${path}.entryEventId`, errors) &&
    !EVENT_ID_PATTERN.test(value.entryEventId)
  ) {
    errors.push({ path: `${path}.entryEventId`, message: "Phải là một event ID hợp lệ." });
  }
  if (value.eventsFile !== "storyEvents.json") {
    errors.push({ path: `${path}.eventsFile`, message: 'MVP yêu cầu "storyEvents.json".' });
  }
  if (value.language !== "vi-VN") {
    errors.push({ path: `${path}.language`, message: 'MVP yêu cầu "vi-VN".' });
  }
  return true;
}

function isJsonValue(value: unknown, ancestors: Set<object>): boolean {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (typeof value !== "object") {
    return false;
  }
  if (ancestors.has(value)) {
    return false;
  }

  ancestors.add(value);
  const isValid = Array.isArray(value)
    ? value.every((item) => isJsonValue(item, ancestors))
    : isRecord(value) && Object.values(value).every((item) => isJsonValue(item, ancestors));
  ancestors.delete(value);
  return isValid;
}

type ProfileEnvelope = {
  id: string;
  data: Record<string, unknown>;
};

function validateProfileEnvelope(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): value is ProfileEnvelope {
  if (!isRecord(value)) {
    errors.push({ path, message: "Phải là object hồ sơ." });
    return false;
  }

  hasOnlyFields(value, ["id", "data"], path, errors);
  requireFields(value, ["id", "data"], path, errors);
  const validId = requireNonEmptyString(value.id, `${path}.id`, errors);
  if (!isRecord(value.data)) {
    errors.push({ path: `${path}.data`, message: "Phải là JSON object, không phải array hoặc null." });
  } else if (!isJsonValue(value.data, new Set())) {
    errors.push({ path: `${path}.data`, message: "Phải chứa các giá trị JSON hợp lệ." });
  }
  return validId && isRecord(value.data);
}

function validateExperimentalStatus(
  value: Record<string, unknown>,
  path: string,
  errors: StoryValidationIssue[]
): void {
  if (value.status !== "experimental") {
    errors.push({
      path: `${path}.status`,
      message: 'Dữ liệu hồ sơ M2.2 phải được đánh dấu "experimental".'
    });
  }
}

function validateDraftStat(
  stats: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
  path: string,
  errors: StoryValidationIssue[]
): void {
  const value = stats[field];
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    errors.push({
      path: `${path}.${field}`,
      message: `Phải là số nguyên từ ${min} đến ${max}.`
    });
  }
}

function validatePersonalOriginProfileAt(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): void {
  if (!validateProfileEnvelope(value, path, errors)) {
    return;
  }

  const dataPath = `${path}.data`;
  const data = value.data;
  hasOnlyFields(data, ["status", "description", "draftStats"], dataPath, errors);
  requireFields(data, ["status", "description", "draftStats"], dataPath, errors);
  validateExperimentalStatus(data, dataPath, errors);
  requireNonEmptyString(data.description, `${dataPath}.description`, errors);

  if (!isRecord(data.draftStats)) {
    errors.push({ path: `${dataPath}.draftStats`, message: "Phải là object chỉ số Nhân." });
    return;
  }

  const statsPath = `${dataPath}.draftStats`;
  const statFields = ["karma", "burden", "morality", "wisdom", "willpower"];
  hasOnlyFields(data.draftStats, statFields, statsPath, errors);
  requireFields(data.draftStats, statFields, statsPath, errors);
  validateDraftStat(data.draftStats, "karma", 0, 1000, statsPath, errors);
  validateDraftStat(data.draftStats, "burden", 0, 1000, statsPath, errors);
  validateDraftStat(data.draftStats, "morality", 0, 100, statsPath, errors);
  validateDraftStat(data.draftStats, "wisdom", 0, 100, statsPath, errors);
  validateDraftStat(data.draftStats, "willpower", 0, 100, statsPath, errors);
}

function validateFamilyContextProfileAt(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[]
): void {
  if (!validateProfileEnvelope(value, path, errors)) {
    return;
  }

  const dataPath = `${path}.data`;
  const data = value.data;
  hasOnlyFields(data, ["status", "familyContext", "openingDescription", "familyTags"], dataPath, errors);
  requireFields(data, ["status", "familyContext", "openingDescription", "familyTags"], dataPath, errors);
  validateExperimentalStatus(data, dataPath, errors);
  requireNonEmptyString(data.familyContext, `${dataPath}.familyContext`, errors);
  requireNonEmptyString(data.openingDescription, `${dataPath}.openingDescription`, errors);

  const tags = validateTagArray(data.familyTags, `${dataPath}.familyTags`, errors);
  if (tags && tags.length === 0) {
    errors.push({
      path: `${dataPath}.familyTags`,
      message: "Cần ít nhất một family tag mô tả bối cảnh cho sự kiện tuổi thơ."
    });
  }
}

function validateProfileGroup(
  value: unknown,
  path: string,
  errors: StoryValidationIssue[],
  validateItem: (profile: unknown, path: string, errors: StoryValidationIssue[]) => void
): void {
  if (!Array.isArray(value)) {
    errors.push({ path, message: "Phải là mảng hồ sơ." });
    return;
  }
  if (value.length !== 3) {
    errors.push({ path, message: "Bộ hồ sơ phải chứa đúng 3 hồ sơ." });
  }

  const ids = new Set<string>();
  value.forEach((profile, index) => {
    const profilePath = `${path}[${index}]`;
    validateItem(profile, profilePath, errors);
    if (isRecord(profile) && typeof profile.id === "string") {
      if (ids.has(profile.id)) {
        errors.push({
          path: `${profilePath}.id`,
          message: `Profile ID "${profile.id}" bị lặp trong nhóm này.`
        });
      }
      ids.add(profile.id);
    }
  });
}

function validateStoryGraph(
  manifest: unknown,
  events: readonly StoryEvent[],
  errors: StoryValidationIssue[],
  warnings: StoryValidationIssue[]
): void {
  const eventById = new Map<string, StoryEvent>();
  events.forEach((event) => {
    if (!eventById.has(event.id)) {
      eventById.set(event.id, event);
    }
  });

  if (isRecord(manifest) && typeof manifest.entryEventId === "string") {
    const entry = eventById.get(manifest.entryEventId);
    if (!entry) {
      errors.push({
        path: "manifest.entryEventId",
        message: `Không tìm thấy event "${manifest.entryEventId}".`
      });
    } else if (entry.isEnding) {
      errors.push({ path: "manifest.entryEventId", message: "Entry event không được là ending." });
    }
  }

  const edges = new Map<string, string[]>();
  events.forEach((event) => {
    const nextIds: string[] = [];
    event.choices.forEach((choice, choiceIndex) => {
      const target = eventById.get(choice.nextEventId);
      const choicePath = `events[${events.indexOf(event)}].choices[${choiceIndex}]`;
      if (!target) {
        return;
      }
      if (target.ageMonths < event.ageMonths) {
        errors.push({
          path: `${choicePath}.nextEventId`,
          message: `Tuổi truyện giảm từ ${event.ageMonths} xuống ${target.ageMonths} tháng.`
        });
      }
      nextIds.push(target.id);
    });
    edges.set(event.id, nextIds);
  });

  const visited = new Set<string>();
  const active = new Set<string>();
  const visit = (eventId: string): void => {
    if (active.has(eventId)) {
      errors.push({
        path: `events[${events.findIndex((event) => event.id === eventId)}].id`,
        message: `Phát hiện chu trình đi qua event "${eventId}".`
      });
      return;
    }
    if (visited.has(eventId)) {
      return;
    }
    active.add(eventId);
    for (const targetId of edges.get(eventId) ?? []) {
      if (active.has(targetId)) {
        errors.push({
          path: `events[${events.findIndex((event) => event.id === eventId)}].choices`,
          message: `Chuyển tiếp tới "${targetId}" tạo chu trình.`
        });
      } else {
        visit(targetId);
      }
    }
    active.delete(eventId);
    visited.add(eventId);
  };
  events.forEach((event) => visit(event.id));

  const entryId = isRecord(manifest) ? manifest.entryEventId : undefined;
  if (typeof entryId !== "string" || !eventById.has(entryId)) {
    return;
  }

  const reachable = new Set<string>();
  const walk = (eventId: string): void => {
    if (reachable.has(eventId)) {
      return;
    }
    reachable.add(eventId);
    for (const targetId of edges.get(eventId) ?? []) {
      walk(targetId);
    }
  };
  walk(entryId);

  events.forEach((event, index) => {
    if (!reachable.has(event.id)) {
      warnings.push({
        path: `events[${index}].id`,
        message: "Event không thể tới được từ entry event."
      });
    }
  });

  const canReachEnding = new Set(events.filter((event) => event.isEnding).map((event) => event.id));
  if (canReachEnding.size === 0) {
    errors.push({
      path: "events",
      message: "Story pack phải có ít nhất một ending."
    });
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [eventId, targets] of edges) {
      if (!canReachEnding.has(eventId) && targets.some((targetId) => canReachEnding.has(targetId))) {
        canReachEnding.add(eventId);
        changed = true;
      }
    }
  }

  if (events.some((event) => event.isEnding) && !canReachEnding.has(entryId)) {
    errors.push({
      path: "manifest.entryEventId",
      message: "Không có đường chuyển tiếp cấu trúc từ entry event tới ending."
    });
  }
  events.forEach((event, index) => {
    if (reachable.has(event.id) && !canReachEnding.has(event.id)) {
      errors.push({
        path: `events[${index}].id`,
        message: "Event có thể tới từ entry nhưng không có đường cấu trúc tới ending."
      });
    }
  });

  const createdTags = new Set<string>();
  const requiredTags = new Map<string, string>();
  events.forEach((event, eventIndex) => {
    event.choices.forEach((choice, choiceIndex) => {
      choice.effects.addTags.forEach((tag) => createdTags.add(tag));
      const conditions: Array<{ value: StoryCondition; path: string }> = [
        { value: event.conditions, path: `events[${eventIndex}].conditions` }
      ];
      if (choice.hiddenCondition !== null) {
        conditions.push({
          value: choice.hiddenCondition,
          path: `events[${eventIndex}].choices[${choiceIndex}].hiddenCondition`
        });
      }
      for (const condition of conditions) {
        for (const tag of [
          ...(condition.value.requiredTags ?? []),
          ...(condition.value.requiredFamilyTags ?? [])
        ]) {
          if (!requiredTags.has(tag)) {
            requiredTags.set(tag, condition.path);
          }
        }
      }
    });
  });
  for (const [tag, path] of requiredTags) {
    if (!createdTags.has(tag)) {
      warnings.push({
        path,
        message: `Tag "${tag}" không được tạo bởi effects trong story pack; có thể đến từ hồ sơ Duyên opaque.`
      });
    }
  }
}

function createResult(
  errors: StoryValidationIssue[],
  warnings: StoryValidationIssue[] = []
): StoryValidationResult {
  return { valid: errors.length === 0, errors, warnings };
}

export function validateStoryPack(manifestInput: unknown, eventsInput: unknown): StoryValidationResult {
  const errors: StoryValidationIssue[] = [];
  const warnings: StoryValidationIssue[] = [];
  validateManifest(manifestInput, errors);

  if (!Array.isArray(eventsInput) || eventsInput.length === 0) {
    errors.push({ path: "events", message: "Phải là mảng event không rỗng." });
    return createResult(errors, warnings);
  }

  const eventIds = new Set<string>();
  const validEvents: StoryEvent[] = [];
  eventsInput.forEach((event, index) => {
    if (isRecord(event) && typeof event.id === "string") {
      if (eventIds.has(event.id)) {
        errors.push({
          path: `events[${index}].id`,
          message: `Event ID "${event.id}" bị lặp.`
        });
      }
      eventIds.add(event.id);
    }

    const errorsBeforeEvent = errors.length;
    if (!validateEvent(event, `events[${index}]`, errors)) {
      return;
    }
    if (errors.length !== errorsBeforeEvent) {
      return;
    }
    validEvents.push(event);
  });

  eventsInput.forEach((event, eventIndex) => {
    if (!isRecord(event) || !Array.isArray(event.choices)) {
      return;
    }
    event.choices.forEach((choice, choiceIndex) => {
      if (!isRecord(choice) || typeof choice.nextEventId !== "string") {
        return;
      }
      if (!eventIds.has(choice.nextEventId)) {
        errors.push({
          path: `events[${eventIndex}].choices[${choiceIndex}].nextEventId`,
          message: `Không tìm thấy event đích "${choice.nextEventId}".`
        });
      }
    });
  });

  if (validEvents.length === eventsInput.length) {
    validateStoryGraph(manifestInput, validEvents, errors, warnings);
  }
  return createResult(errors, warnings);
}

export function validatePersonalOriginProfile(value: unknown): StoryValidationResult {
  const errors: StoryValidationIssue[] = [];
  validateProfileEnvelope(value, "personalOriginProfile", errors);
  return createResult(errors);
}

export function validateFamilyContextProfile(value: unknown): StoryValidationResult {
  const errors: StoryValidationIssue[] = [];
  validateProfileEnvelope(value, "familyContextProfile", errors);
  return createResult(errors);
}

export function validateCompletePersonalOriginProfile(value: unknown): StoryValidationResult {
  const errors: StoryValidationIssue[] = [];
  validatePersonalOriginProfileAt(value, "personalOriginProfile", errors);
  return createResult(errors);
}

export function validateCompleteFamilyContextProfile(value: unknown): StoryValidationResult {
  const errors: StoryValidationIssue[] = [];
  validateFamilyContextProfileAt(value, "familyContextProfile", errors);
  return createResult(errors);
}

export function validateProfileSet(
  personalOriginsInput: unknown,
  familyProfilesInput: unknown
): StoryValidationResult {
  const errors: StoryValidationIssue[] = [];
  validateProfileGroup(
    personalOriginsInput,
    "personalOrigins",
    errors,
    validatePersonalOriginProfileAt
  );
  validateProfileGroup(
    familyProfilesInput,
    "familyProfiles",
    errors,
    validateFamilyContextProfileAt
  );
  return createResult(errors);
}

export function formatStoryValidationIssues(issues: readonly StoryValidationIssue[]): string {
  return issues.map(({ path, message }) => `${path}: ${message}`).join("\n");
}
