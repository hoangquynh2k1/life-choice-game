export type AuthUser = {
  id: string;
  phoneMasked: string;
};

export type AuthSession = {
  user: AuthUser;
  csrfToken: string;
  serverTime: string;
};

export type PublicJournalEntry = {
  id: string;
  turnNumber: number;
  age: number;
  storyAgeMonths: number;
  reflectionStatus: "none" | "locked" | "available" | "viewed";
  reflectionId: string | null;
  eventTitle: string;
  choiceLabel: string;
  journalNote: string;
  consequenceText: string;
  createdAt: string;
};

export type PublicGameState = {
  status: "ready" | "waiting" | "ended";
  serverTime: string;
  nextAvailableAt: string | null;
  remainingMs: number;
  save: {
    id: string;
    age: number;
    storyAgeMonths: number;
    lifeIntroduction: string | null;
    health: number;
    money: number;
    mind: number;
    social: number;
    isEnded: boolean;
  };
  event: null | {
    id: string;
    age: number;
    stage: string;
    title: string;
    storyText: string;
    choices: Array<{ id: string; label: string }>;
  };
  journal: PublicJournalEntry[];
  ending: null | {
    id: string;
    title: string | null;
    type: "early" | "late";
    age: number;
    summary: string | null;
    causalitySummary: {
      karma: number;
      burden: number;
      morality: number;
      wisdom: number;
      willpower: number;
    };
    highlights: Array<{
      journalEntryId: string;
      ageMonths: number;
      title: string;
      summary: string;
    }>;
  };
  lastConsequence: null | { journalEntryId: string; text: string };
};

export type PublicReflection = {
  status: "viewed";
  trends: Array<{
    dimension: "karma" | "burden" | "morality" | "wisdom" | "willpower";
    direction: "increase" | "decrease" | "unchanged";
    label: string;
  }>;
  commentary: string;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function request<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    csrfToken?: string;
    idempotencyKey?: string;
  } = {}
): Promise<T> {
  const headers = new Headers();
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.csrfToken) headers.set("X-CSRF-Token", options.csrfToken);
  if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

  const response = await fetch(path, {
    method: options.method ?? "GET",
    credentials: "include",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });

  if (response.status === 204) return undefined as T;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(response.status, "INVALID_RESPONSE", "Máy chủ trả về dữ liệu không hợp lệ.");
  }

  if (!response.ok) {
    const root = isRecord(payload) ? payload : {};
    const error = isRecord(root.error) ? root.error : {};
    throw new ApiError(
      response.status,
      typeof error.code === "string" ? error.code : "REQUEST_FAILED",
      typeof error.message === "string" ? error.message : "Không thể hoàn tất yêu cầu.",
      typeof error.requestId === "string" ? error.requestId : undefined
    );
  }

  return payload as T;
}

export function loginOrRegister(phone: string, pin: string): Promise<AuthSession> {
  return request("/api/auth/login-or-register", {
    method: "POST",
    body: { phone, pin }
  });
}

export function getSession(): Promise<AuthSession> {
  return request("/api/auth/me");
}

export function logout(csrfToken: string): Promise<void> {
  return request("/api/auth/logout", { method: "POST", csrfToken });
}

export function getGameState(): Promise<PublicGameState> {
  return request("/api/game/state");
}

export function choose(
  csrfToken: string,
  eventId: string,
  choiceId: string,
  idempotencyKey: string
): Promise<PublicGameState> {
  return request("/api/game/choose", {
    method: "POST",
    csrfToken,
    idempotencyKey,
    body: { eventId, choiceId }
  });
}

export function restart(
  csrfToken: string,
  idempotencyKey: string
): Promise<PublicGameState> {
  return request("/api/game/restart", {
    method: "POST",
    csrfToken,
    idempotencyKey,
    body: {}
  });
}

export function getReflection(journalEntryId: string): Promise<PublicReflection> {
  return request(`/api/journal/reflections/${encodeURIComponent(journalEntryId)}`);
}

export function isPublicGameState(value: unknown): value is PublicGameState {
  if (!isRecord(value) || !isRecord(value.save) || !Array.isArray(value.journal)) {
    return false;
  }
  if (!["ready", "waiting", "ended"].includes(String(value.status))) return false;
  if (
    typeof value.save.id !== "string" ||
    typeof value.save.age !== "number" ||
    typeof value.save.storyAgeMonths !== "number" ||
    typeof value.save.health !== "number" ||
    typeof value.save.money !== "number" ||
    typeof value.save.mind !== "number" ||
    typeof value.save.social !== "number" ||
    (value.save.lifeIntroduction !== null && typeof value.save.lifeIntroduction !== "string")
  ) {
    return false;
  }
  if (
    typeof value.remainingMs !== "number" ||
    !Number.isFinite(value.remainingMs) ||
    typeof value.serverTime !== "string" ||
    !(value.nextAvailableAt === null || typeof value.nextAvailableAt === "string")
  ) {
    return false;
  }
  if (!value.journal.every((entry) =>
    isRecord(entry) &&
    typeof entry.id === "string" &&
    typeof entry.turnNumber === "number" &&
    typeof entry.age === "number" &&
    typeof entry.storyAgeMonths === "number" &&
    ["none", "locked", "available", "viewed"].includes(String(entry.reflectionStatus)) &&
    (entry.reflectionId === null || typeof entry.reflectionId === "string") &&
    typeof entry.eventTitle === "string" &&
    typeof entry.choiceLabel === "string" &&
    typeof entry.journalNote === "string" &&
    typeof entry.consequenceText === "string" &&
    typeof entry.createdAt === "string"
  )) {
    return false;
  }
  if (value.status === "ready") {
    if (
      !isRecord(value.event) ||
      typeof value.event.id !== "string" ||
      typeof value.event.age !== "number" ||
      typeof value.event.stage !== "string" ||
      typeof value.event.title !== "string" ||
      typeof value.event.storyText !== "string" ||
      !Array.isArray(value.event.choices) ||
      !value.event.choices.every((choice) =>
        isRecord(choice) &&
        typeof choice.id === "string" &&
        typeof choice.label === "string"
      ) ||
      value.ending !== null
    ) {
      return false;
    }
  } else if (value.event !== null) {
    return false;
  }
  if (value.status !== "ended" && value.ending !== null) return false;
  if (value.ending !== null) {
    const ending = value.ending;
    if (
      !isRecord(ending) ||
      !Array.isArray(ending.highlights) ||
      typeof ending.id !== "string" ||
      (ending.title !== null && typeof ending.title !== "string") ||
      (ending.type !== "early" && ending.type !== "late") ||
      typeof ending.age !== "number" ||
      (ending.summary !== null && typeof ending.summary !== "string")
    ) {
      return false;
    }
    const causalitySummary = ending.causalitySummary;
    if (!isRecord(causalitySummary)) return false;
    if (!["karma", "burden", "morality", "wisdom", "willpower"].every((key) =>
      typeof causalitySummary[key] === "number"
    )) return false;
  }
  return true;
}
