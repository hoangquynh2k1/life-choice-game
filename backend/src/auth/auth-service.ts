import argon2 from "argon2";
import {
  createHash,
  randomBytes
} from "node:crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import type {
  Prisma,
  PrismaClient
} from "../generated/prisma/client.js";
import { GameService } from "../game-service/service.js";
import { createCsrfToken } from "./csrf.js";
import {
  clearPhoneFailures,
  consumeIpAttempt,
  getPhoneLock,
  rateLimitKey,
  recordPhoneFailure
} from "./login-rate-limit.js";

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type AuthServiceErrorCode =
  | "INVALID_REQUEST"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "UNAUTHORIZED"
  | "USER_ALREADY_EXISTS";

export class AuthServiceError extends Error {
  constructor(
    readonly code: AuthServiceErrorCode,
    message: string,
    readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "AuthServiceError";
  }
}

export type AuthIdentity = {
  id: string;
  phoneMasked: string;
};

export type LoginResult = {
  kind: "registered" | "logged_in";
  user: AuthIdentity;
  csrfToken: string;
  serverTime: string;
  sessionToken: string;
  expiresAt: Date;
};

type UserIdentityRow = { id: string; phoneE164: string };

type AuthServiceOptions = {
  client: PrismaClient;
  gameService: GameService;
  csrfSecret: string;
  clock?: () => Date;
};

const ARGON2_OPTIONS = {
  type: argon2.argon2id as 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1
};

function nowFrom(clock?: () => Date): Date {
  const now = (clock ?? (() => new Date()))();
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AuthServiceError("INVALID_REQUEST", "Server time is unavailable.");
  }
  return now;
}

function normalizePhone(rawPhone: unknown): {
  e164: string;
  masked: string;
} {
  if (typeof rawPhone !== "string" || rawPhone.length > 32) {
    throw new AuthServiceError("INVALID_REQUEST", "Số điện thoại không hợp lệ.");
  }
  const parsed = parsePhoneNumberFromString(rawPhone.trim(), "VN");
  if (!parsed || !parsed.isValid()) {
    throw new AuthServiceError("INVALID_REQUEST", "Số điện thoại không hợp lệ.");
  }
  const national = parsed.nationalNumber;
  const hiddenCount = Math.max(3, national.length - 3);
  return {
    e164: parsed.number,
    masked: `+${parsed.countryCallingCode}${"*".repeat(hiddenCount)}${national.slice(-3)}`
  };
}

function validatePin(pin: unknown): asserts pin is string {
  if (typeof pin !== "string" || !/^[0-9]{4,6}$/.test(pin)) {
    throw new AuthServiceError(
      "INVALID_REQUEST",
      "PIN phải gồm 4 đến 6 chữ số ASCII."
    );
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002";
}

function toIdentity(user: UserIdentityRow): AuthIdentity {
  const parsed = parsePhoneNumberFromString(user.phoneE164);
  if (!parsed) {
    throw new Error("Stored phone number is not a valid E.164 number.");
  }
  const national = parsed.nationalNumber;
  return {
    id: user.id,
    phoneMasked: `+${parsed.countryCallingCode}${"*".repeat(
      Math.max(3, national.length - 3)
    )}${national.slice(-3)}`
  };
}

export class AuthService {
  constructor(private readonly options: AuthServiceOptions) {
    if (options.csrfSecret.length < 32) {
      throw new Error("CSRF_SECRET must contain at least 32 characters.");
    }
  }

  private phoneBucketKey(phoneE164: string): string {
    return rateLimitKey(this.options.csrfSecret, "phone", phoneE164);
  }

  private async createSession(
    transaction: Prisma.TransactionClient,
    user: UserIdentityRow,
    now: Date
  ): Promise<{ sessionId: string; sessionToken: string; expiresAt: Date }> {
    const sessionToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    const session = await transaction.authSession.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(sessionToken),
        expiresAt
      },
      select: { id: true }
    });
    return { sessionId: session.id, sessionToken, expiresAt };
  }

  private result(
    kind: LoginResult["kind"],
    user: UserIdentityRow,
    session: { sessionId: string; sessionToken: string; expiresAt: Date },
    now: Date
  ): LoginResult {
    return {
      kind,
      user: toIdentity(user),
      csrfToken: createCsrfToken(
        this.options.csrfSecret,
        session.sessionId,
        user.id
      ),
      serverTime: now.toISOString(),
      sessionToken: session.sessionToken,
      expiresAt: session.expiresAt
    };
  }

  private async issueExistingUserSession(
    user: UserIdentityRow,
    phoneBucketKey: string,
    now: Date
  ): Promise<LoginResult> {
    const session = await this.options.client.$transaction(async (transaction) => {
      await clearPhoneFailures(transaction, phoneBucketKey);
      return this.createSession(transaction, user, now);
    });
    return this.result("logged_in", user, session, now);
  }

  private async verifyExistingUser(
    user: UserIdentityRow,
    pin: string,
    phoneBucketKey: string,
    now: Date
  ): Promise<LoginResult> {
    const stored = await this.options.client.user.findUnique({
      where: { id: user.id },
      select: { pinHash: true }
    });
    if (!stored || !(await argon2.verify(stored.pinHash, pin))) {
      await recordPhoneFailure(
        this.options.client,
        phoneBucketKey,
        now
      );
      throw new AuthServiceError(
        "INVALID_CREDENTIALS",
        "Số điện thoại hoặc mã PIN không hợp lệ."
      );
    }
    return this.issueExistingUserSession(user, phoneBucketKey, now);
  }

  async loginOrRegister(
    rawPhone: unknown,
    rawPin: unknown,
    clientAddress: string
  ): Promise<LoginResult> {
    const phone = normalizePhone(rawPhone);
    validatePin(rawPin);
    if (typeof clientAddress !== "string" || clientAddress.length === 0) {
      throw new AuthServiceError("INVALID_REQUEST", "Không thể xác định nguồn yêu cầu.");
    }

    const now = nowFrom(this.options.clock);
    const ipKey = rateLimitKey(this.options.csrfSecret, "ip", clientAddress);
    const ipLimit = await consumeIpAttempt(this.options.client, ipKey, now);
    if (!ipLimit.allowed) {
      throw new AuthServiceError(
        "RATE_LIMITED",
        "Quá nhiều yêu cầu. Vui lòng thử lại sau.",
        ipLimit.retryAfterSeconds
      );
    }

    const phoneKey = this.phoneBucketKey(phone.e164);
    const phoneLock = await getPhoneLock(this.options.client, phoneKey, now);
    if (phoneLock.locked) {
      throw new AuthServiceError(
        "RATE_LIMITED",
        "Quá nhiều yêu cầu. Vui lòng thử lại sau.",
        phoneLock.retryAfterSeconds
      );
    }

    const existing = await this.options.client.user.findUnique({
      where: { phoneE164: phone.e164 },
      select: { id: true, phoneE164: true }
    });
    if (existing) {
      return this.verifyExistingUser(existing, rawPin, phoneKey, now);
    }

    const pinHash = await argon2.hash(rawPin, ARGON2_OPTIONS);
    try {
      const registered = await this.options.client.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: { phoneE164: phone.e164, pinHash },
          select: { id: true, phoneE164: true }
        });
        await this.options.gameService.createInitialLifeInTransaction(
          transaction,
          user.id,
          now
        );
        await clearPhoneFailures(transaction, phoneKey);
        const session = await this.createSession(transaction, user, now);
        return { user, session };
      });
      return this.result("registered", registered.user, registered.session, now);
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
      const racedUser = await this.options.client.user.findUnique({
        where: { phoneE164: phone.e164 },
        select: { id: true, phoneE164: true }
      });
      if (!racedUser) throw error;
      return this.verifyExistingUser(racedUser, rawPin, phoneKey, now);
    }
  }

  async getCurrentUser(
    userId: string,
    sessionId: string
  ): Promise<{
    user: AuthIdentity;
    csrfToken: string;
    serverTime: string;
  }> {
    const now = nowFrom(this.options.clock);
    const [session, user] = await Promise.all([
      this.options.client.authSession.findFirst({
        where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: now } },
        select: { id: true }
      }),
      this.options.client.user.findUnique({
        where: { id: userId },
        select: { id: true, phoneE164: true }
      })
    ]);
    if (!session || !user) {
      throw new AuthServiceError("UNAUTHORIZED", "Phiên đăng nhập không hợp lệ.");
    }
    return {
      user: toIdentity(user),
      csrfToken: createCsrfToken(this.options.csrfSecret, session.id, user.id),
      serverTime: now.toISOString()
    };
  }

  async logout(userId: string, sessionId: string): Promise<void> {
    const now = nowFrom(this.options.clock);
    const result = await this.options.client.authSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: now }
    });
    if (result.count !== 1) {
      throw new AuthServiceError("UNAUTHORIZED", "Phiên đăng nhập không hợp lệ.");
    }
  }
}

