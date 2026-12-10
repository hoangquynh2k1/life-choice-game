import type { StoryEvent } from "../story/types.js";
import {
  GameEngineError,
  getAvailableChoices,
  matchesConditions,
  resolveChoice
} from "./engine.js";
import type { GameState } from "./types.js";

export type SimulationBlockedChoice = {
  eventId: string;
  choiceId: string;
  unmetConditions: string[];
};

export type StoryCombinationSimulation = {
  personalOriginProfileId: string;
  familyProfileId: string;
  hasEndingRoute: boolean;
  allAvailableRoutesEnd: boolean;
  reachedEvents: string[];
  endingIds: string[];
  blockedChoices: SimulationBlockedChoice[];
};

function stateKey(state: GameState): string {
  return JSON.stringify({
    storyAgeMonths: state.storyAgeMonths,
    currentEventId: state.currentEventId,
    stats: state.stats,
    tags: [...state.tags].sort(),
    familyTags: [...state.familyTags].sort()
  });
}

function unmetConditionLabels(state: GameState, event: StoryEvent, choiceId?: string): string[] {
  const choice = choiceId
    ? event.choices.find((candidate) => candidate.id === choiceId)
    : undefined;
  const conditions = [
    ...(!choice ? [{ source: "event", value: event.conditions }] : []),
    ...(choice?.hiddenCondition
      ? [{ source: `choice:${choice.id}`, value: choice.hiddenCondition }]
      : [])
  ];
  const labels: string[] = [];

  for (const { source, value } of conditions) {
    if (matchesConditions(state, value)) continue;
    const add = (label: string) => {
      if (!labels.includes(`${source}.${label}`)) labels.push(`${source}.${label}`);
    };
    if (value.minHealth != null && state.stats.health < value.minHealth) add(`minHealth>=${value.minHealth}`);
    if (value.maxHealth != null && state.stats.health > value.maxHealth) add(`maxHealth<=${value.maxHealth}`);
    if (value.minKarma != null && state.stats.karma < value.minKarma) add(`minKarma>=${value.minKarma}`);
    if (value.minBurden != null && state.stats.burden < value.minBurden) add(`minBurden>=${value.minBurden}`);
    if (value.minMorality != null && state.stats.morality < value.minMorality) add(`minMorality>=${value.minMorality}`);
    if (value.minWisdom != null && state.stats.wisdom < value.minWisdom) add(`minWisdom>=${value.minWisdom}`);
    if (value.minWillpower != null && state.stats.willpower < value.minWillpower) add(`minWillpower>=${value.minWillpower}`);
    for (const tag of value.requiredTags ?? []) {
      if (!state.tags.includes(tag)) add(`requiredTag:${tag}`);
    }
    for (const tag of value.excludedTags ?? []) {
      if (state.tags.includes(tag)) add(`excludedTag:${tag}`);
    }
    for (const tag of value.requiredFamilyTags ?? []) {
      if (!state.familyTags.includes(tag)) add(`requiredFamilyTag:${tag}`);
    }
    for (const tag of value.excludedFamilyTags ?? []) {
      if (state.familyTags.includes(tag)) add(`excludedFamilyTag:${tag}`);
    }
  }

  return labels;
}

export function simulateStoryCombination(
  initialState: GameState,
  events: readonly StoryEvent[]
): StoryCombinationSimulation {
  const eventById = new Map(events.map((event) => [event.id, event]));
  const visitedStates = new Map<string, boolean>();
  const reachedEvents = new Set<string>();
  const endingIds = new Set<string>();
  const blockedChoices: SimulationBlockedChoice[] = [];
  let allAvailableRoutesEnd = true;
  let hasEndingRoute = false;

  const walk = (state: GameState): boolean => {
    if (state.ending !== null) {
      endingIds.add(state.ending.id);
      hasEndingRoute = true;
      return true;
    }
    if (state.currentEventId === null) return false;

    const key = stateKey(state);
    if (visitedStates.has(key)) return visitedStates.get(key) === true;
    reachedEvents.add(state.currentEventId);

    const event = eventById.get(state.currentEventId);
    if (!event) return false;
    if (!matchesConditions(state, event.conditions)) {
      for (const unmet of unmetConditionLabels(state, event)) {
        const already = blockedChoices.some(
          (blocked) =>
            blocked.eventId === event.id &&
            blocked.choiceId === "" &&
            blocked.unmetConditions.includes(unmet)
        );
        if (!already) {
          blockedChoices.push({
            eventId: event.id,
            choiceId: "",
            unmetConditions: [unmet]
          });
        }
      }
      allAvailableRoutesEnd = false;
      return false;
    }
    if (event.isEnding) {
      allAvailableRoutesEnd = false;
      return false;
    }

    let availableChoiceIds: string[];
    try {
      availableChoiceIds = getAvailableChoices(state, event.id, events).map((choice) => choice.id);
    } catch (error) {
      if (error instanceof GameEngineError) {
        allAvailableRoutesEnd = false;
        return false;
      }
      throw error;
    }

    if (availableChoiceIds.length === 0) {
      allAvailableRoutesEnd = false;
      for (const choice of event.choices) {
        if (choice.hiddenCondition !== null && !matchesConditions(state, choice.hiddenCondition)) {
          blockedChoices.push({
            eventId: event.id,
            choiceId: choice.id,
            unmetConditions: unmetConditionLabels(state, event, choice.id)
          });
        }
      }
      return false;
    }

    let thisStateHasEndingRoute = false;
    for (const choiceId of availableChoiceIds) {
      try {
        const nextState = resolveChoice(state, event.id, choiceId, events);
        const choiceReachedEnding = walk(nextState);
        thisStateHasEndingRoute ||= choiceReachedEnding;
        if (!choiceReachedEnding) allAvailableRoutesEnd = false;
      } catch (error) {
        allAvailableRoutesEnd = false;
        const choice = event.choices.find((candidate) => candidate.id === choiceId);
        blockedChoices.push({
          eventId: event.id,
          choiceId,
          unmetConditions:
            error instanceof GameEngineError
              ? [error.code]
              : ["UNKNOWN_SIMULATION_ERROR"]
        });
      }
    }

    for (const choice of event.choices) {
      if (
        choice.hiddenCondition !== null &&
        !matchesConditions(state, choice.hiddenCondition)
      ) {
        blockedChoices.push({
          eventId: event.id,
          choiceId: choice.id,
          unmetConditions: unmetConditionLabels(state, event, choice.id)
        });
      }
    }
    return thisStateHasEndingRoute;
  };

  walk(initialState);

  const uniqueBlockedChoices = new Map<string, SimulationBlockedChoice>();
  for (const blocked of blockedChoices) {
    const key = `${blocked.eventId}|${blocked.choiceId}|${blocked.unmetConditions.join(",")}`;
    uniqueBlockedChoices.set(key, blocked);
  }

  return {
    personalOriginProfileId: initialState.personalOriginProfileId,
    familyProfileId: initialState.familyProfileId,
    hasEndingRoute,
    allAvailableRoutesEnd,
    reachedEvents: [...reachedEvents],
    endingIds: [...endingIds],
    blockedChoices: [...uniqueBlockedChoices.values()]
  };
}
