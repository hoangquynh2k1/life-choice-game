import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateStoryPack } from "../src/story/validator.js";
import type {
  StoryChoice,
  StoryCondition,
  StoryEffects,
  StoryEvent,
  StoryManifest,
  StoryReflection
} from "../src/story/types.js";
import {
  GameEngineError,
  getAvailableChoices,
  getPublicReflection,
  matchesConditions,
  resolveChoice,
  toPublicGameState
} from "../src/game-engine/engine.js";
import type { CharacterStats, GameState } from "../src/game-engine/types.js";

const BASE_STATS: CharacterStats = {
  health: 50,
  money: 0,
  mind: 50,
  social: 50,
  karma: 500,
  burden: 500,
  morality: 50,
  wisdom: 50,
  willpower: 50
};

type EffectsOverrides = Omit<Partial<StoryEffects>, "visible" | "hidden" | "traits"> & {
  visible?: Partial<StoryEffects["visible"]>;
  hidden?: Partial<StoryEffects["hidden"]>;
  traits?: Partial<StoryEffects["traits"]>;
};

function effects(overrides: EffectsOverrides = {}): StoryEffects {
  return {
    visible: { health: 0, money: 0, mind: 0, social: 0, ...overrides.visible },
    hidden: { karma: 0, burden: 0, ...overrides.hidden },
    traits: { morality: 0, wisdom: 0, willpower: 0, ...overrides.traits },
    addTags: overrides.addTags ?? [],
    removeTags: overrides.removeTags ?? []
  };
}

function choice(
  id: string,
  nextEventId: string,
  options: {
    hiddenCondition?: StoryCondition | null;
    effects?: StoryEffects;
    reflection?: StoryReflection | null;
  } = {}
): StoryChoice {
  return {
    id,
    label: `Choice ${id}`,
    hiddenCondition: options.hiddenCondition ?? null,
    consequenceText: "Consequence",
    journalNote: "Journal note",
    effects: options.effects ?? effects(),
    reflection: options.reflection ?? null,
    cooldownHours: 0,
    nextEventId
  };
}

function event(
  id: string,
  ageMonths: number,
  choices: StoryChoice[],
  options: {
    conditions?: StoryCondition;
    isEnding?: boolean;
    endingType?: StoryEvent["endingType"];
    endingTitle?: string | null;
  } = {}
): StoryEvent {
  const isEnding = options.isEnding ?? false;
  return {
    id,
    ageMonths,
    stage: "Test",
    title: `Event ${id}`,
    storyText: "Story text",
    characterStage: "adult",
    conditions: options.conditions ?? {},
    isEnding,
    endingType: isEnding ? options.endingType ?? "late" : null,
    endingTitle: isEnding ? options.endingTitle ?? "Test ending" : null,
    choices: isEnding ? [] : choices
  };
}

type GameStateOverrides = Omit<Partial<GameState>, "stats"> & {
  stats?: Partial<CharacterStats>;
};

function state(overrides: GameStateOverrides = {}): GameState {
  return {
    storyAgeMonths: overrides.storyAgeMonths ?? 180,
    currentEventId: overrides.currentEventId === undefined ? "evt_start" : overrides.currentEventId,
    stats: { ...BASE_STATS, ...overrides.stats },
    tags: overrides.tags ?? [],
    familyTags: overrides.familyTags ?? [],
    turnNumber: overrides.turnNumber ?? 0,
    journal: overrides.journal ?? [],
    ending: overrides.ending ?? null,
    personalOriginProfileId: overrides.personalOriginProfileId ?? "origin_test",
    familyProfileId: overrides.familyProfileId ?? "family_test",
    originConfigVersion: overrides.originConfigVersion ?? "0.1.0-experimental",
    originSnapshot: overrides.originSnapshot ?? {},
    familyContext: overrides.familyContext ?? {},
    storyVersion: overrides.storyVersion ?? "0.1.0-experimental"
  };
}

function assertEngineError(
  operation: () => unknown,
  code: ConstructorParameters<typeof GameEngineError>[0]
): void {
  assert.throws(operation, (error: unknown) =>
    error instanceof GameEngineError && error.code === code
  );
}

function loadExperimentalEvents(): StoryEvent[] {
  const manifest: unknown = JSON.parse(
    readFileSync(new URL("../../story/storyManifest.json", import.meta.url), "utf8")
  );
  const events: unknown = JSON.parse(
    readFileSync(new URL("../../story/storyEvents.json", import.meta.url), "utf8")
  );
  const result = validateStoryPack(manifest, events);
  assert.equal(result.valid, true, result.errors.map((issue) => issue.message).join("\n"));
  return events as StoryEvent[];
}

test("evaluates numeric, action-tag, and family-tag conditions with inclusive thresholds", () => {
  const context = state({
    stats: { burden: 80, morality: 30, wisdom: 40, willpower: 70 },
    tags: ["helped_friend"],
    familyTags: ["family_disagreement"]
  });
  const conditions: StoryCondition = {
    minHealth: 0,
    maxHealth: 100,
    minBurden: 80,
    minMorality: 30,
    minWisdom: 40,
    minWillpower: 70,
    requiredTags: ["helped_friend"],
    excludedTags: ["kept_wallet"],
    requiredFamilyTags: ["family_disagreement"],
    excludedFamilyTags: ["family_warm"]
  };

  assert.equal(matchesConditions(context, conditions), true);
  assert.equal(matchesConditions({ ...context, stats: { ...context.stats, burden: 79 } }, conditions), false);
  assert.equal(matchesConditions({ ...context, familyTags: [] }, conditions), false);
  assert.equal(matchesConditions({ ...context, tags: ["kept_wallet"] }, conditions), false);
});

test("filters hidden choices using minBurden, traits, and family profile tags", () => {
  const events = loadExperimentalEvents();
  const eligible = state({
    storyAgeMonths: 192,
    currentEventId: "evt_16_responsibility",
    stats: { burden: 80, wisdom: 40 },
    familyTags: ["family_disagreement"]
  });
  const ids = getAvailableChoices(eligible, "evt_16_responsibility", events).map(({ id }) => id);
  assert.deepEqual(ids, ["opt_a", "opt_b", "opt_c"]);

  const underBurden = {
    ...eligible,
    stats: { ...eligible.stats, burden: 79 }
  };
  assert.deepEqual(
    getAvailableChoices(underBurden, "evt_16_responsibility", events).map(({ id }) => id),
    ["opt_a", "opt_b"]
  );
  assert.deepEqual(
    getAvailableChoices({ ...eligible, familyTags: [] }, "evt_16_responsibility", events)
      .map(({ id }) => id),
    ["opt_a", "opt_b"]
  );
});

test("rejects unavailable choices, stale event IDs, and choices on ended games", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next"),
    choice("opt_b", "evt_next", {
      hiddenCondition: { minBurden: 800 }
    })
  ]);
  const next = event("evt_next", 200, []);
  const events = [start, next];

  assertEngineError(
    () => resolveChoice(state(), "evt_start", "opt_missing", events),
    "CHOICE_NOT_AVAILABLE"
  );
  assertEngineError(
    () => resolveChoice(state(), "evt_start", "opt_b", events),
    "CHOICE_NOT_AVAILABLE"
  );
  assertEngineError(
    () => resolveChoice(state(), "evt_old", "opt_a", events),
    "EVENT_MISMATCH"
  );
  assertEngineError(
    () =>
      resolveChoice(
        state({
          currentEventId: null,
          ending: {
            id: "ending_health_zero",
            type: "early",
            title: null,
            summary: null,
            ageMonths: 180,
            reason: "health_zero"
          }
        }),
        "evt_start",
        "opt_a",
        events
      ),
    "GAME_ALREADY_ENDED"
  );
});

test("clamps life stats, traits, karma and burden while allowing negative money", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next", {
      effects: effects({
        visible: { health: 10, money: -25, mind: -20, social: 10 },
        hidden: { karma: 10, burden: -10 },
        traits: { morality: 10, wisdom: -10, willpower: 100 }
      })
    }),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 200, []);
  const initial = state({
    stats: {
      health: 98,
      money: 0,
      mind: 5,
      social: 99,
      karma: 999,
      burden: 1,
      morality: 99,
      wisdom: 5,
      willpower: 50
    }
  });
  const result = resolveChoice(initial, "evt_start", "opt_a", [start, next]);

  assert.deepEqual(result.stats, {
    health: 100,
    money: -25,
    mind: 0,
    social: 100,
    karma: 1000,
    burden: 0,
    morality: 100,
    wisdom: 0,
    willpower: 100
  });
});

test("rejects money overflow rather than silently clamping or losing integer precision", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next", {
      effects: effects({ visible: { money: 1 } })
    }),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 200, []);

  assertEngineError(
    () =>
      resolveChoice(
        state({ stats: { money: 2_147_483_647 } }),
        "evt_start",
        "opt_a",
        [start, next]
      ),
    "MONEY_OVERFLOW"
  );
});

test("updates tags without duplicates and checks destination conditions after effects", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next", {
      effects: effects({
        traits: { wisdom: 1 },
        addTags: ["new_tag"],
        removeTags: ["old_tag"]
      })
    }),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 200, [], {
    conditions: { minWisdom: 51, requiredTags: ["new_tag"], excludedTags: ["old_tag"] }
  });
  const initial = state({
    stats: { wisdom: 50 },
    tags: ["old_tag", "existing_tag"]
  });
  const result = resolveChoice(initial, "evt_start", "opt_a", [start, next]);

  assert.deepEqual(result.tags, ["existing_tag", "new_tag"]);
  assert.equal(result.currentEventId, "evt_next");
  assert.equal(result.stats.wisdom, 51);

  const invalidTarget = event("evt_next", 200, [], {
    conditions: { minWisdom: 52 }
  });
  assertEngineError(
    () => resolveChoice(initial, "evt_start", "opt_a", [start, invalidTarget]),
    "STORY_TRANSITION_INVALID"
  );
});

test("does not mutate the input state and rejects replay after the pending event advances", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next"),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 200, []);
  const initial = state({ tags: ["before"] });
  const snapshot = structuredClone(initial);

  const result = resolveChoice(initial, "evt_start", "opt_a", [start, next]);
  assert.deepEqual(initial, snapshot);
  assert.notEqual(result, initial);
  assert.notEqual(result.stats, initial.stats);
  assert.deepEqual(result.journal.map((entry) => entry.choiceId), ["opt_a"]);
  assertEngineError(
    () => resolveChoice(result, "evt_start", "opt_a", [start, next]),
    "EVENT_MISMATCH"
  );
});

test("ends immediately at the processed event when health reaches zero", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next", {
      effects: effects({ visible: { health: -5 } })
    }),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 200, [], { conditions: { minWisdom: 100 } });
  const initial = state({ stats: { health: 5 } });
  const result = resolveChoice(initial, "evt_start", "opt_a", [start, next]);

  assert.deepEqual(result.ending, {
    id: "ending_health_zero",
    type: "early",
    title: null,
    summary: null,
    ageMonths: 180,
    reason: "health_zero"
  });
  assert.equal(result.currentEventId, null);
  assert.equal(result.storyAgeMonths, 180);
  assert.equal(result.journal.length, 1);
});

test("automatically ends when a choice points to a valid ending event", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_ending"),
    choice("opt_b", "evt_ending")
  ]);
  const ending = event("evt_ending", 864, [], {
    isEnding: true,
    endingType: "late",
    endingTitle: "Một kết thúc theo kịch bản"
  });
  const result = resolveChoice(state(), "evt_start", "opt_a", [start, ending]);

  assert.deepEqual(result.ending, {
    id: "evt_ending",
    type: "late",
    title: "Một kết thúc theo kịch bản",
    summary: "Story text",
    ageMonths: 864,
    reason: "story"
  });
  assert.equal(result.currentEventId, null);
});

test("keeps reflections locked until the story-age threshold and returns trends without values", () => {
  const reflection: StoryReflection = {
    unlockAfterStoryMonths: 4,
    trends: [{ dimension: "burden", direction: "decrease", label: "Một xu hướng" }],
    commentary: "Một lời bình"
  };
  const start = event("evt_start", 200, [
    choice("opt_a", "evt_next", { reflection }),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 203, []);
  const result = resolveChoice(state({ storyAgeMonths: 200 }), "evt_start", "opt_a", [start, next]);
  const journalReflection = result.journal[0].reflection;

  assert.ok(journalReflection);
  assert.equal(journalReflection.unlockAtStoryMonth, 204);
  assert.deepEqual(getPublicReflection(journalReflection, 203), { status: "locked" });
  const unlocked = getPublicReflection(journalReflection, 204);
  assert.deepEqual(unlocked, {
    status: "available",
    trends: [{ dimension: "burden", direction: "decrease", label: "Một xu hướng" }],
    commentary: "Một lời bình"
  });
  assert.equal(
    "unlockAtStoryMonth" in (unlocked ?? {}),
    false,
    "Public reflection must not reveal internal unlock metadata."
  );
});

test("public state contains only visible stats and no hidden values, tags, or effects", () => {
  const start = event("evt_start", 180, [
    choice("opt_a", "evt_next", {
      reflection: {
        unlockAfterStoryMonths: 1,
        trends: [{ dimension: "morality", direction: "increase", label: "Xu hướng" }],
        commentary: "Lời bình"
      }
    }),
    choice("opt_b", "evt_next")
  ]);
  const next = event("evt_next", 200, []);
  const initial = state({
    stats: { karma: 321, burden: 654, morality: 41, wisdom: 52, willpower: 63 },
    tags: ["private_tag"],
    familyTags: ["family_disagreement"]
  });
  const result = resolveChoice(initial, "evt_start", "opt_a", [start, next]);
  const publicState = toPublicGameState(result);

  assert.deepEqual(Object.keys(publicState.visibleStats).sort(), ["health", "mind", "money", "social"]);
  assert.equal("karma" in publicState.visibleStats, false);
  assert.equal("burden" in publicState.visibleStats, false);
  assert.equal("morality" in publicState.visibleStats, false);
  assert.equal("wisdom" in publicState.visibleStats, false);
  assert.equal("willpower" in publicState.visibleStats, false);
  assert.equal("tags" in publicState, false);
  assert.equal("familyTags" in publicState, false);
  assert.equal("effects" in publicState, false);
  assert.equal(publicState.journal[0].reflection?.status, "available");
});

test("available-choice DTO does not expose Story Schema conditions or effects", () => {
  const events = [
    event("evt_start", 180, [
      choice("opt_a", "evt_next"),
      choice("opt_b", "evt_next", {
        hiddenCondition: { minBurden: 0, requiredFamilyTags: ["family_tag"] }
      })
    ]),
    event("evt_next", 200, [])
  ];
  const result = getAvailableChoices(
    state({ stats: { burden: 0 }, familyTags: ["family_tag"] }),
    "evt_start",
    events
  );

  assert.deepEqual(result, [
    { id: "opt_a", label: "Choice opt_a" },
    { id: "opt_b", label: "Choice opt_b" }
  ]);
  assert.equal("effects" in result[0], false);
  assert.equal("hiddenCondition" in result[1], false);
});
