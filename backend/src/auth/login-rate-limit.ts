import { createHmac } from "node:crypto";
import type {
  Prisma,
  PrismaClient
} from "../generated/prisma/client.js";

const WINDOW_MS = 15 * 60 * 1000;
const IP_REQUEST_LIMIT = 10;
const PHONE_FAILURE_LIMIT = 5;
const PHONE_LOCK_MS = 15 * 60 * 1000;
const BUCKET_RETENTION_MS = 24 * 60 * 60 * 1000;

type LockedBucket = {
  windowStartedAt: Date;
  attempts: number;
  lockedUntil: Date | null;
};

export function rateLimitKey(
  secret: string,
  scope: "ip" | "phone",
  identifier: string
): string {
  return createHmac("sha256", secret)
    .update(`${scope}:${identifier}`)
    .digest("hex");
}

async function pruneExpiredBuckets(
  transaction: Prisma.TransactionClient,
  now: Date
): Promise<void> {
  await transaction.authRateLimitBucket.deleteMany({
    where: {
      windowStartedAt: { lt: new Date(now.getTime() - BUCKET_RETENTION_MS) },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }]
    }
  });
}

async function lockBucket(
  transaction: Prisma.TransactionClient,
  keyHash: string,
  now: Date
): Promise<LockedBucket> {
  await transaction.$executeRaw`
    INSERT INTO "auth_rate_limit_buckets"
      ("key_hash", "window_started_at", "attempts", "locked_until", "created_at", "updated_at")
    VALUES (${keyHash}, ${now}, 0, NULL, ${now}, ${now})
    ON CONFLICT ("key_hash") DO NOTHING
  `;
  const rows = await transaction.$queryRaw<LockedBucket[]>`
    SELECT
      "window_started_at" AS "windowStartedAt",
      "attempts",
      "locked_until" AS "lockedUntil"
    FROM "auth_rate_limit_buckets"
    WHERE "key_hash" = ${keyHash}
    FOR UPDATE
  `;
  const bucket = rows[0];
  if (!bucket) {
    throw new Error("Could not lock an authentication rate-limit bucket.");
  }
  if (now.getTime() - bucket.windowStartedAt.getTime() >= WINDOW_MS) {
    await transaction.authRateLimitBucket.update({
      where: { keyHash },
      data: {
        windowStartedAt: now,
        attempts: 0,
        lockedUntil: null,
        updatedAt: now
      }
    });
    return { windowStartedAt: now, attempts: 0, lockedUntil: null };
  }
  return bucket;
}

function retryAfterSeconds(until: Date, now: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 1000));
}

export async function consumeIpAttempt(
  client: PrismaClient,
  keyHash: string,
  now: Date
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  return client.$transaction(async (transaction) => {
    await pruneExpiredBuckets(transaction, now);
    const bucket = await lockBucket(transaction, keyHash, now);
    if (bucket.lockedUntil && bucket.lockedUntil.getTime() > now.getTime()) {
      return {
        allowed: false,
        retryAfterSeconds: retryAfterSeconds(bucket.lockedUntil, now)
      };
    }
    if (bucket.attempts >= IP_REQUEST_LIMIT) {
      return {
        allowed: false,
        retryAfterSeconds: retryAfterSeconds(
          new Date(bucket.windowStartedAt.getTime() + WINDOW_MS),
          now
        )
      };
    }
    await transaction.authRateLimitBucket.update({
      where: { keyHash },
      data: { attempts: { increment: 1 }, updatedAt: now }
    });
    return { allowed: true };
  });
}

export async function getPhoneLock(
  client: PrismaClient,
  keyHash: string,
  now: Date
): Promise<{ locked: false } | { locked: true; retryAfterSeconds: number }> {
  const bucket = await client.authRateLimitBucket.findUnique({
    where: { keyHash },
    select: { lockedUntil: true }
  });
  if (!bucket?.lockedUntil || bucket.lockedUntil.getTime() <= now.getTime()) {
    return { locked: false };
  }
  return {
    locked: true,
    retryAfterSeconds: retryAfterSeconds(bucket.lockedUntil, now)
  };
}

export async function recordPhoneFailure(
  client: PrismaClient,
  keyHash: string,
  now: Date
): Promise<void> {
  await client.$transaction(async (transaction) => {
    const bucket = await lockBucket(transaction, keyHash, now);
    if (bucket.lockedUntil && bucket.lockedUntil.getTime() > now.getTime()) {
      return;
    }
    const attempts = bucket.attempts + 1;
    await transaction.authRateLimitBucket.update({
      where: { keyHash },
      data: {
        attempts,
        lockedUntil: attempts >= PHONE_FAILURE_LIMIT
          ? new Date(now.getTime() + PHONE_LOCK_MS)
          : null,
        updatedAt: now
      }
    });
  });
}

export async function clearPhoneFailures(
  transaction: Prisma.TransactionClient,
  keyHash: string
): Promise<void> {
  await transaction.authRateLimitBucket.deleteMany({ where: { keyHash } });
}

