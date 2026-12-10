import { randomUUID } from "node:crypto";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response
} from "express";
import {
  AuthService,
  AuthServiceError
} from "../auth/auth-service.js";
import type { GameAuthOptions } from "./game-auth.js";
import { createGameAuthMiddleware, hasTrustedOrigin } from "./game-auth.js";

export type AuthApiOptions = {
  service: AuthService;
  auth: GameAuthOptions;
  clientAddress?: (request: Request) => string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
  retryAfterSeconds?: number
): void {
  const requestId = randomUUID();
  response.setHeader("X-Request-Id", requestId);
  if (retryAfterSeconds !== undefined) {
    response.setHeader("Retry-After", String(retryAfterSeconds));
  }
  response.status(status).json({
    error: { code, message, requestId }
  });
}

function getIdentity(response: Response): { userId: string; sessionId: string } {
  const identity: unknown = response.locals.authenticated;
  if (
    !isRecord(identity) ||
    typeof identity.userId !== "string" ||
    typeof identity.sessionId !== "string"
  ) {
    throw new Error("Authenticated session context is missing.");
  }
  return { userId: identity.userId, sessionId: identity.sessionId };
}

function setSessionCookie(
  response: Response,
  cookieName: string,
  token: string,
  expiresAt: Date,
  serverTime: string
): void {
  const maxAge = Math.max(
    0,
    Math.floor((expiresAt.getTime() - Date.parse(serverTime)) / 1000)
  );
  const attributes = [
    `${cookieName}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    `Expires=${expiresAt.toUTCString()}`
  ];
  if (cookieName.startsWith("__Host-")) attributes.push("Secure");
  response.setHeader("Set-Cookie", attributes.join("; "));
}

function clearSessionCookie(response: Response, cookieName: string): void {
  const attributes = [
    `${cookieName}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
  ];
  if (cookieName.startsWith("__Host-")) attributes.push("Secure");
  response.setHeader("Set-Cookie", attributes.join("; "));
}

function invalidCredentialsOrRequest(
  error: AuthServiceError,
  response: Response
): void {
  switch (error.code) {
    case "INVALID_REQUEST":
      sendError(response, 400, error.code, error.message);
      return;
    case "INVALID_CREDENTIALS":
      sendError(
        response,
        401,
        error.code,
        "Số điện thoại hoặc mã PIN không hợp lệ."
      );
      return;
    case "RATE_LIMITED":
      sendError(
        response,
        429,
        error.code,
        "Quá nhiều yêu cầu. Vui lòng thử lại sau.",
        error.retryAfterSeconds
      );
      return;
    case "UNAUTHORIZED":
      sendError(response, 401, error.code, "Phiên đăng nhập không hợp lệ.");
      return;
    case "USER_ALREADY_EXISTS":
      sendError(response, 409, error.code, "Không thể hoàn tất yêu cầu.");
      return;
  }
}

function isDatabaseUnavailable(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  return error.code === "P1001" || error.code === "P1002" ||
    error.code === "P2024";
}

export function createAuthRouter(options: AuthApiOptions): express.Router {
  const router = express.Router();
  const authenticate = createGameAuthMiddleware(options.auth);
  const jsonParser = express.json({ limit: "16kb", strict: true });

  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  router.post(
    "/auth/login-or-register",
    (request, response, next) => {
      if (!hasTrustedOrigin(request, options.auth.trustedOrigins)) {
        sendError(response, 403, "CSRF_INVALID", "Nguồn yêu cầu không được phép.");
        return;
      }
      const fetchSite = request.get("sec-fetch-site");
      if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site") {
        sendError(response, 403, "CSRF_INVALID", "Nguồn yêu cầu không được phép.");
        return;
      }
      next();
    },
    jsonParser,
    async (request, response, next) => {
      if (
        !request.is("application/json") ||
        !isRecord(request.body) ||
        Object.keys(request.body).some((field) => !["phone", "pin"].includes(field))
      ) {
        sendError(
          response,
          400,
          "INVALID_REQUEST",
          "Body chỉ được chứa phone và pin."
        );
        return;
      }
      try {
        const result = await options.service.loginOrRegister(
          request.body.phone,
          request.body.pin,
          options.clientAddress
            ? options.clientAddress(request)
            : request.ip ?? request.socket.remoteAddress ?? "unknown"
        );
        setSessionCookie(
          response,
          options.auth.cookieName,
          result.sessionToken,
          result.expiresAt,
          result.serverTime
        );
        response.status(result.kind === "registered" ? 201 : 200).json({
          kind: result.kind,
          user: result.user,
          csrfToken: result.csrfToken,
          serverTime: result.serverTime
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get("/auth/me", authenticate, async (_request, response, next) => {
    try {
      const identity = getIdentity(response);
      const current = await options.service.getCurrentUser(
        identity.userId,
        identity.sessionId
      );
      response.status(200).json(current);
    } catch (error) {
      next(error);
    }
  });

  router.post("/auth/logout", authenticate, async (request, response, next) => {
    if (
      Number(request.get("content-length") ?? 0) > 0 ||
      request.get("transfer-encoding")
    ) {
      sendError(response, 400, "INVALID_REQUEST", "Logout không nhận body.");
      return;
    }
    try {
      const identity = getIdentity(response);
      await options.service.logout(identity.userId, identity.sessionId);
      clearSessionCookie(response, options.auth.cookieName);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      sendError(response, 400, "INVALID_REQUEST", "JSON không hợp lệ.");
      return;
    }
    if (isDatabaseUnavailable(error)) {
      sendError(
        response,
        503,
        "SERVICE_UNAVAILABLE",
        "Үйлчилгээ түр боломжгүй байна."
      );
      return;
    }
    if (error instanceof AuthServiceError) {
      invalidCredentialsOrRequest(error, response);
      return;
    }
    sendError(
      response,
      500,
      "INTERNAL_ERROR",
      "Сервер хүсэлтийг боловсруулах боломжгүй боллоо."
    );
  };
  router.use(errorHandler);

  return router;
}

