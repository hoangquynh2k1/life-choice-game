import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  validateCompleteFamilyContextProfile,
  validateCompletePersonalOriginProfile,
  validateFamilyContextProfile,
  validatePersonalOriginProfile,
  validateProfileSet,
  validateStoryPack
} from "../src/story/validator.js";
import type { StoryChoice, StoryEvent, StoryManifest } from "../src/story/types.js";

function createEffects() {
  return {
    visible: { health: 0, money: 0, mind: 0, social: 0 },
    hidden: { karma: 0, burden: 0 },
    traits: { morality: 0, wisdom: 0, willpower: 0 },
    addTags: [],
    removeTags: []
  };
}

function createChoice(id: string, nextEventId: string): StoryChoice {
  return {
    id,
    label: `Lựa chọn ${id}`,
    hiddenCondition: null,
    consequenceText: "Hệ quả của lựa chọn.",
    journalNote: "Ghi chép lựa chọn.",
    effects: createEffects(),
    reflection: null,
    cooldownHours: 0,
    nextEventId
  };
}

function createEvent(id: string, ageMonths: number, isEnding = false): StoryEvent {
  return {
    id,
    ageMonths,
    stage: "Giai đoạn",
    title: `Sự kiện ${id}`,
    storyText: "Nội dung sự kiện.",
    characterStage: "adult",
    conditions: {
      minHealth: null,
      maxHealth: null,
      requiredTags: [],
      excludedTags: [],
      minKarma: null,
      minBurden: null,
      minMorality: null,
      minWisdom: null,
      minWillpower: null,
      requiredFamilyTags: [],
      excludedFamilyTags: []
    },
    isEnding,
    endingType: isEnding ? "late" : null,
    endingTitle: isEnding ? "Kết thúc" : null,
    choices: isEnding
      ? []
      : [createChoice("opt_a", "evt_ending"), createChoice("opt_b", "evt_ending")]
  };
}

function createValidPack() {
  const manifest: StoryManifest = {
    schemaVersion: "2.0",
    storyVersion: "test-1",
    entryEventId: "evt_entry",
    eventsFile: "storyEvents.json",
    language: "vi-VN"
  };
  const entry = createEvent("evt_entry", 216);
  const ending = createEvent("evt_ending", 864, true);
  return { manifest, events: [entry, ending] };
}

function getErrorPaths(result: ReturnType<typeof validateStoryPack>): string[] {
  return result.errors.map((error) => error.path);
}

test("accepts a structurally valid Story Schema 2.0 pack", () => {
  const { manifest, events } = createValidPack();
  const result = validateStoryPack(manifest, events);

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("rejects missing fields, unsupported properties, and invalid event values with paths", () => {
  const { manifest, events } = createValidPack();
  const invalidEvent = { ...events[0] } as Record<string, unknown>;
  delete invalidEvent.title;
  invalidEvent.ageMonths = -1;
  invalidEvent.composure = 50;

  const result = validateStoryPack(manifest, [invalidEvent, events[1]]);
  const errorPaths = getErrorPaths(result);

  assert.equal(result.valid, false);
  assert.ok(errorPaths.includes("events[0].title"));
  assert.ok(errorPaths.includes("events[0].ageMonths"));
  assert.ok(errorPaths.includes("events[0].composure"));
});

test("rejects duplicate event IDs, duplicate choice IDs, and missing next-event references", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices[1].id = entry.choices[0].id;
  entry.choices[0].nextEventId = "evt_missing";

  const result = validateStoryPack(manifest, [entry, structuredClone(entry), events[1]]);
  const errorPaths = getErrorPaths(result);

  assert.ok(errorPaths.includes("events[1].id"));
  assert.ok(errorPaths.includes("events[0].choices[1].id"));
  assert.ok(errorPaths.includes("events[0].choices[0].nextEventId"));
});

test("accepts minBurden null, zero, and 1000, and rejects out-of-range values", () => {
  for (const minBurden of [null, 0, 1000]) {
    const { manifest, events } = createValidPack();
    const entry = structuredClone(events[0]);
    (entry.conditions as Record<string, unknown>).minBurden = minBurden;
    assert.equal(validateStoryPack(manifest, [entry, events[1]]).valid, true);
  }

  for (const minBurden of [-1, 1001, 1.5, "2"]) {
    const { manifest, events } = createValidPack();
    const entry = structuredClone(events[0]);
    (entry.conditions as Record<string, unknown>).minBurden = minBurden;
    const result = validateStoryPack(manifest, [entry, events[1]]);
    assert.ok(
      getErrorPaths(result).includes("events[0].conditions.minBurden"),
      `Expected invalid minBurden ${String(minBurden)} to be rejected`
    );
  }
});

test("rejects maxBurden and legacy composure conditions", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  (entry.conditions as Record<string, unknown>).maxBurden = 100;
  entry.choices[0].hiddenCondition = { minComposure: 50 } as never;

  const result = validateStoryPack(manifest, [entry, events[1]]);
  const errorPaths = getErrorPaths(result);

  assert.ok(errorPaths.includes("events[0].conditions.maxBurden"));
  assert.ok(errorPaths.includes("events[0].choices[0].hiddenCondition.minComposure"));
});

test("validates condition ranges, mutually exclusive tags, and supported fields", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  (entry.conditions as Record<string, unknown>).minHealth = 101;
  (entry.conditions as Record<string, unknown>).maxHealth = 20;
  entry.conditions.requiredTags = ["returned_wallet"];
  entry.conditions.excludedTags = ["returned_wallet"];
  entry.choices[0].hiddenCondition = { minKarma: 1001 } as never;

  const result = validateStoryPack(manifest, [entry, events[1]]);
  const errorPaths = getErrorPaths(result);

  assert.ok(errorPaths.includes("events[0].conditions.minHealth"));
  assert.ok(errorPaths.includes("events[0].conditions.maxHealth"));
  assert.ok(errorPaths.includes("events[0].conditions.excludedTags"));
  assert.ok(errorPaths.includes("events[0].choices[0].hiddenCondition.minKarma"));
});

test("accepts negative deltas without applying current-stat ranges to them", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices[0].effects.visible.health = -125;
  entry.choices[0].effects.visible.money = -500;
  entry.choices[0].effects.hidden.karma = -20;
  entry.choices[0].effects.traits.willpower = -110;

  const result = validateStoryPack(manifest, [entry, events[1]]);
  assert.equal(result.valid, true);
});

test("rejects non-integer effect deltas and conflicting tags", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices[0].effects.visible.health = 1.5;
  entry.choices[0].effects.addTags = ["same_tag"];
  entry.choices[0].effects.removeTags = ["same_tag"];

  const result = validateStoryPack(manifest, [entry, events[1]]);
  const errorPaths = getErrorPaths(result);

  assert.ok(errorPaths.includes("events[0].choices[0].effects.visible.health"));
  assert.ok(errorPaths.includes("events[0].choices[0].effects.removeTags"));
});

test("requires valid reflection age and non-empty trend content", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices[0].reflection = {
    unlockAfterStoryMonths: -1,
    trends: [],
    commentary: ""
  } as never;

  const result = validateStoryPack(manifest, [entry, events[1]]);
  const errorPaths = getErrorPaths(result);

  assert.ok(errorPaths.includes("events[0].choices[0].reflection.unlockAfterStoryMonths"));
  assert.ok(errorPaths.includes("events[0].choices[0].reflection.trends"));
  assert.ok(errorPaths.includes("events[0].choices[0].reflection.commentary"));
});

test("checks reflection directions against their hidden-stat and trait deltas", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices[0].effects.traits.morality = 2;
  entry.choices[0].reflection = {
    unlockAfterStoryMonths: 6,
    trends: [{ dimension: "morality", direction: "decrease", label: "Đạo đức giảm" }],
    commentary: "Một lời bình không chứa điểm số."
  };

  const result = validateStoryPack(manifest, [entry, ...events.slice(1)]);
  assert.ok(
    result.errors.some((error) =>
      error.path.endsWith(".reflection.trends[0].direction")
    )
  );
});

test("requires endings to have no choices and ordinary events to have two base choices", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices = [createChoice("opt_a", "evt_ending")];
  const ending = structuredClone(events[1]);
  ending.choices = [createChoice("opt_a", "evt_entry")];

  const result = validateStoryPack(manifest, [entry, ending]);
  const errorPaths = getErrorPaths(result);

  assert.ok(errorPaths.includes("events[0].choices"));
  assert.ok(errorPaths.includes("events[1].choices"));
});

test("rejects age regressions and cycles in the story graph", () => {
  const { manifest, events } = createValidPack();
  const entry = structuredClone(events[0]);
  entry.choices[0].nextEventId = "evt_entry";
  const ending = structuredClone(events[1]);
  ending.ageMonths = 100;

  const result = validateStoryPack(manifest, [entry, ending]);
  assert.ok(result.errors.some((error) => error.message.includes("Tuổi truyện giảm")));
  assert.ok(
    result.errors.some((error) => error.path.includes(".choices") && error.message.includes("chu trình"))
  );
});

test("validates individual origin and family profiles without locking their opaque data", () => {
  assert.equal(
    validatePersonalOriginProfile({ id: "origin_one", data: {} }).valid,
    true
  );
  assert.equal(
    validateFamilyContextProfile({ id: "family_one", data: { futureSchema: [1, null] } }).valid,
    true
  );
});

test("rejects empty or duplicate profile IDs, non-object data, and unknown profile fields", () => {
  const invalidProfiles = [
    { id: "", data: {} },
    { id: "origin_one", data: null },
    { id: "origin_one", data: [] },
    { id: "origin_one", data: {}, karma: 10 }
  ];

  for (const profile of invalidProfiles) {
    const result = validatePersonalOriginProfile(profile);
    assert.equal(result.valid, false);
  }

  const profiles = [
    { id: "origin_one", data: {} },
    { id: "origin_one", data: {} },
    { id: "origin_three", data: {} }
  ];
  const families = [
    { id: "family_one", data: {} },
    { id: "family_two", data: {} },
    { id: "family_three", data: {} }
  ];
  const result = validateProfileSet(profiles, families);
  assert.ok(result.errors.some((error) => error.path === "personalOrigins[1].id"));
});

test("requires exactly three profiles in each group", () => {
  const twoProfiles = [
    { id: "origin_one", data: {} },
    { id: "origin_two", data: {} }
  ];
  const threeFamilies = [
    { id: "family_one", data: {} },
    { id: "family_two", data: {} },
    { id: "family_three", data: {} }
  ];

  const result = validateProfileSet(twoProfiles, threeFamilies);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.path === "personalOrigins"));

  const threeOrigins = [
    { id: "origin_one", data: {} },
    { id: "origin_two", data: {} },
    { id: "origin_three", data: {} }
  ];
  const twoFamilies = [
    { id: "family_one", data: {} },
    { id: "family_two", data: {} }
  ];
  const familyResult = validateProfileSet(threeOrigins, twoFamilies);
  assert.ok(familyResult.errors.some((error) => error.path === "familyProfiles"));
});

test("validates the experimental origin and family profile files across all nine pairings", () => {
  const personalOrigins: unknown = JSON.parse(
    readFileSync(new URL("../../story/personalOrigins.json", import.meta.url), "utf8")
  );
  const familyProfiles: unknown = JSON.parse(
    readFileSync(new URL("../../story/familyProfiles.json", import.meta.url), "utf8")
  );

  const result = validateProfileSet(personalOrigins, familyProfiles);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
  assert.ok(Array.isArray(personalOrigins));
  assert.ok(Array.isArray(familyProfiles));

  let validPairings = 0;
  for (const personalOrigin of personalOrigins) {
    for (const familyProfile of familyProfiles) {
      assert.equal(validateCompletePersonalOriginProfile(personalOrigin).valid, true);
      assert.equal(validateCompleteFamilyContextProfile(familyProfile).valid, true);
      validPairings += 1;
    }
  }
  assert.equal(validPairings, 9);
});

test("rejects out-of-range experimental stats and malformed family context data", () => {
  const invalidOrigin = {
    id: "origin_test",
    data: {
      status: "experimental",
      description: "Hồ sơ kiểm thử.",
      draftStats: {
        karma: 1001,
        burden: -1,
        morality: 101,
        wisdom: 50,
        willpower: 50
      }
    }
  };
  const invalidFamily = {
    id: "family_test",
    data: {
      status: "experimental",
      familyContext: "Bối cảnh.",
      openingDescription: "Mở đầu.",
      familyTags: ["invalid-tag"]
    }
  };

  const originResult = validateCompletePersonalOriginProfile(invalidOrigin);
  const familyResult = validateCompleteFamilyContextProfile(invalidFamily);
  assert.ok(
    originResult.errors.some((error) => error.path.endsWith(".draftStats.karma"))
  );
  assert.ok(
    originResult.errors.some((error) => error.path.endsWith(".draftStats.burden"))
  );
  assert.ok(
    originResult.errors.some((error) => error.path.endsWith(".draftStats.morality"))
  );
  assert.ok(familyResult.errors.some((error) => error.path.endsWith(".familyTags[0]")));
});

test("rejects duplicate IDs in a complete experimental profile set", () => {
  const personalOrigins: unknown = JSON.parse(
    readFileSync(new URL("../../story/personalOrigins.json", import.meta.url), "utf8")
  );
  const familyProfiles: unknown = JSON.parse(
    readFileSync(new URL("../../story/familyProfiles.json", import.meta.url), "utf8")
  );
  assert.ok(Array.isArray(personalOrigins));
  assert.ok(Array.isArray(familyProfiles));

  const duplicateOrigins = structuredClone(personalOrigins);
  duplicateOrigins[1].id = duplicateOrigins[0].id;

  const result = validateProfileSet(duplicateOrigins, familyProfiles);
  assert.ok(result.errors.some((error) => error.path === "personalOrigins[1].id"));
});
