import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual
} from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { PrismaClient } from "../generated/prisma/client.js";

export type GameAuthOptions = {
  client: PrismaClient;
  csrfSecret: string;
  trustedOrigins: readonly string[];
  cookieName: string;
  clock?: () => Date;
};

export type AuthenticatedRequestLocals = {
  userId: string;
  sessionId: string;
};

export function createCsrfToken(
  csrfSecret: string,
  sessionId: string,
  userId: string
): string {
  return createHmac("sha256", csrfSecret)
    .update(`${sessionId}${userId}`)
    .digest("hex");
}

function getCookieValue(request: Request, cookieName: string): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;
  const matches = cookieHeader.split(";").flatMap((part) => {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== cookieName) return [];
    return [part.slice(separator + 1).trim()];
  });
  if (matches.length !== 1 || !/^[A-Za-z0-9_-]{43}$/.test(matches[0])) {
    return null;
  }
  return matches[0];
}

function hasTrustedOrigin(request: Request, trustedOrigins: readonly string[]): boolean {
  const origin = request.get("origin");
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.origin !== origin || parsed.origin === "null") return false;
    return trustedOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

function matchesCsrfToken(expected: string, received: string | undefined): boolean {
  if (!received || !/^[a-f0-9]{64}$/i.test(received)) return false;
  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(received, "hex");
  return expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer);
}

export function createGameAuthMiddleware(
  options: GameAuthOptions
): RequestHandler {
  if (options.csrfSecret.length < 32) {
    throw new Error("CSRF_SECRET must contain at least 32 characters.");
  }
  if (options.trustedOrigins.length === 0) {
    throw new Error("At least one trusted web origin must be configured.");
  }
  for (const origin of options.trustedOrigins) {
    const parsed = new URL(origin);
    if (parsed.origin !== origin || parsed.origin === "null") {
      throw new Error(`Invalid trusted web origin "${origin}".`);
    }
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
      throw new Error("Trusted web origins must use HTTPS in production.");
    }
  }

  return async (
    request: Request,
    response: Response,
    next: NextFunction
  ): Promise<void> => {
    response.setHeader("Cache-Control", "no-store");
    const reject = (status: number, code: string, message: string): void => {
      response.status(status).json({
        error: { code, message, requestId: randomUUID() }
      });
    };
    const rawToken = getCookieValue(request, options.cookieName);
    if (!rawToken) {
      reject(401, "UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.");
      return;
    }

    try {
      const session = await options.client.authSession.findUnique({
        where: {
          tokenHash: createHash("sha256").update(rawToken).digest("hex")
        },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          revokedAt: true
        }
      });
      const now = (options.clock ?? (() => new Date()))();
      if (
        !session ||
        session.revokedAt !== null ||
        session.expiresAt.getTime() <= now.getTime()
      ) {
        reject(401, "UNAUTHORIZED", "Phiên đăng nhập không hợp lệ.");
        return;
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        if (!hasTrustedOrigin(request, options.trustedOrigins)) {
          reject(403, "CSRF_INVALID", "Nguồn yêu cầu không được phép.");
          return;
        }
        const expected = createCsrfToken(
          options.csrfSecret,
          session.id,
          session.userId
        );
        if (!matchesCsrfToken(expected, request.get("x-csrf-token"))) {
          reject(403, "CSRF_INVALID", "Yêu cầu xác thực không hợp lệ.");
          return;
        }
      }

      response.locals.authenticated = {
        userId: session.userId,
        sessionId: session.id
      } satisfies AuthenticatedRequestLocals;
      next();
    } catch (error) {
      next(error);
    }
  };
}

