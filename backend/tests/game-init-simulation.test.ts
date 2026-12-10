import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { initializeGameState, InitializationError } from "../src/game-engine/initialization.js";
import { simulateStoryCombination } from "../src/game-engine/simulator.js";
import type {
  ExperimentalInitializationConfig,
  FamilyContextProfile,
  PersonalOriginProfile,
  StoryEvent,
  StoryManifest
} from "../src/story/types.js";

function loadJson<T>(relativePath: string): T {
  return JSON.parse(
    readFileSync(new URL(relativePath, import.meta.url), "utf8")
  ) as T;
}

const manifest = loadJson<StoryManifest>("../../story/storyManifest.json");
const events = loadJson<StoryEvent[]>("../../story/storyEvents.json");
const config = loadJson<ExperimentalInitializationConfig>(
  "../../story/initializationConfig.json"
);
const origins = loadJson<PersonalOriginProfile[]>(
  "../../story/personalOrigins.json"
);
const families = loadJson<FamilyContextProfile[]>(
  "../../story/familyProfiles.json"
);

const entryEvent = events.find((event) => event.id === manifest.entryEventId);
assert.ok(entryEvent);

test("initializes the three personal profiles with their experimental draft stats", () => {
  for (const origin of origins) {
    const state = initializeGameState(
      origins,
      families,
      origin.id,
      families[0].id,
      config,
      manifest,
      entryEvent.ageMonths
    );

    assert.equal(state.personalOriginProfileId, origin.id);
    assert.equal(state.familyProfileId, families[0].id);
    assert.equal(state.storyVersion, manifest.storyVersion);
    assert.equal(state.originConfigVersion, config.originConfigVersion);
    assert.equal(state.currentEventId, manifest.entryEventId);
    assert.equal(state.storyAgeMonths, config.storyAgeMonths);
    assert.deepEqual(state.stats, {
      health: config.visibleStats.health,
      money: config.visibleStats.money,
      mind: config.visibleStats.mind,
      social: config.visibleStats.social,
      karma: origin.data.draftStats.karma,
      burden: origin.data.draftStats.burden,
      morality: origin.data.draftStats.morality,
      wisdom: origin.data.draftStats.wisdom,
      willpower: origin.data.draftStats.willpower
    });
  }
});

test("initializes all nine personal-family combinations and keeps family modifiers at zero", () => {
  assert.equal(origins.length, 3);
  assert.equal(families.length, 3);

  for (const origin of origins) {
    for (const family of families) {
      const state = initializeGameState(
        origins,
        families,
        origin.id,
        family.id,
        config,
        manifest,
        entryEvent.ageMonths
      );

      assert.deepEqual(state.familyTags, family.data.familyTags);
      assert.equal(state.stats.karma, origin.data.draftStats.karma);
      assert.equal(state.stats.burden, origin.data.draftStats.burden);
      assert.equal(state.stats.morality, origin.data.draftStats.morality);
      assert.equal(state.stats.wisdom, origin.data.draftStats.wisdom);
      assert.equal(state.stats.willpower, origin.data.draftStats.willpower);
      assert.equal(state.stats.health, config.visibleStats.health);
      assert.equal(state.stats.money, config.visibleStats.money);
      assert.equal(state.stats.mind, config.visibleStats.mind);
      assert.equal(state.stats.social, config.visibleStats.social);
    }
  }
});

test("rejects unknown profiles and initialization ages that disagree with the entry event", () => {
  assert.throws(
    () =>
      initializeGameState(
        origins,
        families,
        "origin_missing",
        families[0].id,
        config,
        manifest,
        entryEvent.ageMonths
      ),
    (error: unknown) =>
      error instanceof InitializationError &&
      error.code === "PROFILE_NOT_FOUND"
  );

  assert.throws(
    () =>
      initializeGameState(
        origins,
        families,
        origins[0].id,
        families[0].id,
        config,
        manifest,
        entryEvent.ageMonths + 12
      ),
    (error: unknown) =>
      error instanceof InitializationError &&
      error.code === "INVALID_INITIALIZATION_CONFIG"
  );
});

test("rejects a non-zero experimental family modifier so family cannot alter personal hidden stats", () => {
  const invalidConfig: ExperimentalInitializationConfig = {
    ...config,
    familyModifiers: {
      ...config.familyModifiers,
      burden: 10
    }
  };

  assert.throws(
    () =>
      initializeGameState(
        origins,
        families,
        origins[0].id,
        families[0].id,
        invalidConfig,
        manifest,
        entryEvent.ageMonths
      ),
    (error: unknown) =>
      error instanceof InitializationError &&
      error.code === "INVALID_INITIALIZATION_CONFIG"
  );
});

test("simulates real Engine transitions for all nine experimental profile combinations", () => {
  const results = [];

  for (const origin of origins) {
    for (const family of families) {
      const state = initializeGameState(
        origins,
        families,
        origin.id,
        family.id,
        config,
        manifest,
        entryEvent.ageMonths
      );
      const result = simulateStoryCombination(state, events);
      results.push(result);

      assert.equal(
        result.hasEndingRoute,
        true,
        `${origin.id} × ${family.id}: no route reached an ending`
      );
      assert.equal(
        result.allAvailableRoutesEnd,
        true,
        `${origin.id} × ${family.id}: at least one available route dead-ended`
      );
      assert.equal(result.endingIds.length > 0, true);
    }
  }

  assert.equal(results.length, 9);
});

test("reports a blocked experimental route with event, choice, and unmet conditions", () => {
  const state = initializeGameState(
    origins,
    families,
    origins[0].id,
    families[0].id,
    config,
    manifest,
    entryEvent.ageMonths
  );

  const result = simulateStoryCombination(
    {
      ...state,
      stats: { ...state.stats, burden: 79, wisdom: 30 }
    },
    events
  );

  const blocked = result.blockedChoices.find(
    (entry) => entry.eventId === "evt_16_responsibility"
  );
  assert.ok(blocked);
  assert.equal(blocked.choiceId, "opt_c");
  assert.ok(blocked.unmetConditions.some((condition) => condition.includes("minBurden")));
  assert.ok(blocked.unmetConditions.some((condition) => condition.includes("minWisdom")));
});
