import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateStoryPack } from "../src/story/validator.js";
import type { FamilyContextProfile, StoryEvent, StoryManifest } from "../src/story/types.js";

type StoryPackFixture = {
  manifest: StoryManifest;
  events: StoryEvent[];
};

function loadStoryPack(): StoryPackFixture {
  const manifest: unknown = JSON.parse(
    readFileSync(new URL("../../story/storyManifest.json", import.meta.url), "utf8")
  );
  const events: unknown = JSON.parse(
    readFileSync(new URL("../../story/storyEvents.json", import.meta.url), "utf8")
  );
  const result = validateStoryPack(manifest, events);
  assert.equal(result.valid, true, result.errors.map((error) => `${error.path}: ${error.message}`).join("\n"));

  return {
    manifest: manifest as StoryManifest,
    events: events as StoryEvent[]
  };
}

function hasStructuralPathToEnding(
  eventId: string,
  eventsById: ReadonlyMap<string, StoryEvent>,
  endings: ReadonlySet<string>,
  visited = new Set<string>()
): boolean {
  if (endings.has(eventId)) {
    return true;
  }
  if (visited.has(eventId)) {
    return false;
  }

  const event = eventsById.get(eventId);
  if (!event) {
    return false;
  }

  const nextVisited = new Set(visited).add(eventId);
  return event.choices.some((choice) =>
    hasStructuralPathToEnding(choice.nextEventId, eventsById, endings, nextVisited)
  );
}

test("accepts the experimental Story Schema 2.0 pack", () => {
  const { manifest, events } = loadStoryPack();

  assert.equal(manifest.schemaVersion, "2.0");
  assert.match(manifest.storyVersion, /experimental/);
  assert.equal(events.length >= 6 && events.length <= 8, true);
  assert.equal(events[0].characterStage, "child");
  assert.equal(events[0].ageMonths, 72);
});

test("has unique event and per-event choice IDs with valid non-regressing links", () => {
  const { events } = loadStoryPack();
  const eventsById = new Map(events.map((event) => [event.id, event]));

  assert.equal(eventsById.size, events.length);
  for (const event of events) {
    const choiceIds = new Set(event.choices.map((choice) => choice.id));
    assert.equal(choiceIds.size, event.choices.length, `Duplicate choice ID in ${event.id}`);
    for (const choice of event.choices) {
      const target = eventsById.get(choice.nextEventId);
      assert.ok(target, `${event.id}/${choice.id} points to a missing event`);
      assert.ok(
        target.ageMonths >= event.ageMonths,
        `${event.id}/${choice.id} regresses story age`
      );
    }
  }
});

test("has a structural route from every event to an ending", () => {
  const { manifest, events } = loadStoryPack();
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const endings = new Set(events.filter((event) => event.isEnding).map((event) => event.id));

  assert.ok(endings.size > 0);
  assert.ok(
    hasStructuralPathToEnding(manifest.entryEventId, eventsById, endings),
    "Entry event has no structural path to an ending"
  );
  for (const event of events) {
    assert.ok(
      hasStructuralPathToEnding(event.id, eventsById, endings),
      `${event.id} has no structural path to an ending`
    );
  }
});

test("includes a minBurden choice, a trait-driven condition, and a delayed reflection", () => {
  const { events } = loadStoryPack();
  const choices = events.flatMap((event) => event.choices);
  const conditionedChoice = choices.find(
    (choice) =>
      choice.hiddenCondition?.minBurden === 80 &&
      choice.hiddenCondition.minWisdom === 40
  );
  assert.ok(conditionedChoice);
  assert.deepEqual(conditionedChoice.hiddenCondition?.requiredFamilyTags, ["family_disagreement"]);

  const reflectedChoice = choices.find((choice) => choice.reflection !== null);
  assert.ok(reflectedChoice?.reflection);
  const sourceEvent = events.find((event) => event.choices.includes(reflectedChoice));
  assert.ok(sourceEvent);
  assert.equal(
    sourceEvent.ageMonths + reflectedChoice.reflection.unlockAfterStoryMonths,
    204
  );
  assert.equal("unlockAtStoryMonth" in reflectedChoice.reflection, false);
});

test("uses a family tag present in the experimental family profile set", () => {
  const { events } = loadStoryPack();
  const familyProfiles: FamilyContextProfile[] = JSON.parse(
    readFileSync(new URL("../../story/familyProfiles.json", import.meta.url), "utf8")
  );
  const availableFamilyTags = new Set(
    familyProfiles.flatMap((profile) => profile.data.familyTags)
  );
  const requiredFamilyTags = events.flatMap((event) =>
    event.choices.flatMap((choice) => choice.hiddenCondition?.requiredFamilyTags ?? [])
  );

  assert.ok(requiredFamilyTags.length > 0);
  for (const tag of requiredFamilyTags) {
    assert.ok(availableFamilyTags.has(tag), `No family profile provides ${tag}`);
  }
});
