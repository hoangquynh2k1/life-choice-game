import { randomUUID } from "node:crypto";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response
} from "express";
import {
  GameServiceError,
  type GameService
} from "../game-service/service.js";
import type { AuthService } from "../auth/auth-service.js";
import { PersistenceError } from "../storage/prisma.js";
import {
  createGameAuthMiddleware,
  type GameAuthOptions
} from "./game-auth.js";

export type GameApiOptions = {
  service: GameService;
  authService: AuthService;
  auth: GameAuthOptions;
  clientAddress?: (request: Request) => string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requestId(response: Response): string {
  const id = randomUUID();
  response.setHeader("X-Request-Id", id);
  return id;
}

function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
  extras: Record<string, string | number> = {}
): void {
  response.status(status).json({
    error: {
      code,
      message,
      requestId: requestId(response)
    },
    ...extras
  });
}

function authenticatedUserId(response: Response): string {
  const authenticated: unknown = response.locals.authenticated;
  if (!isRecord(authenticated) || typeof authenticated.userId !== "string") {
    throw new Error("Authenticated user context is missing.");
  }
  return authenticated.userId;
}

function requireJson(request: Request, response: Response): boolean {
  if (!request.is("application/json")) {
    sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Yêu cầu phải sử dụng Content-Type: application/json."
    );
    return false;
  }
  return true;
}

function validIdempotencyKey(value: string | undefined): value is string {
  return Boolean(
    value &&
    value.length <= 128 &&
    value.trim() === value
  );
}

function isPrismaConflict(error: unknown): boolean {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "P2034" || error.code === "P2002");
}

function serviceErrorResponse(
  response: Response,
  error: GameServiceError
): void {
  const statusByCode: Record<GameServiceError["code"], number> = {
    INVALID_REQUEST: 400,
    USER_NOT_FOUND: 404,
    SAVE_NOT_FOUND: 404,
    RESTART_NOT_ALLOWED: 409,
    GAME_ALREADY_ENDED: 409,
    COOLDOWN_ACTIVE: 409,
    EVENT_MISMATCH: 409,
    CHOICE_NOT_AVAILABLE: 409,
    IDEMPOTENCY_KEY_REUSED: 409,
    IDEMPOTENCY_RECORD_INVALID: 500,
    STORY_PACK_UNAVAILABLE: 500,
    INVALID_SAVE_STATE: 500,
    STORY_TRANSITION_INVALID: 500,
    REFLECTION_NOT_FOUND: 404
  };
  const messages: Record<GameServiceError["code"], string> = {
    INVALID_REQUEST: "Yêu cầu không hợp lệ.",
    USER_NOT_FOUND: "Không tìm thấy người dùng.",
    SAVE_NOT_FOUND: "Không tìm thấy cuộc đời hiện tại.",
    RESTART_NOT_ALLOWED: "Chỉ có thể bắt đầu đời mới sau khi đời hiện tại kết thúc.",
    GAME_ALREADY_ENDED: "Cuộc đời này đã kết thúc.",
    COOLDOWN_ACTIVE: "Bạn chưa đến lượt tiếp theo.",
    EVENT_MISMATCH: "Sự kiện không còn khớp với trạng thái hiện tại.",
    CHOICE_NOT_AVAILABLE: "Lựa chọn không hợp lệ hoặc hiện không khả dụng.",
    IDEMPOTENCY_KEY_REUSED: "Khóa yêu cầu đã được dùng với nội dung khác.",
    IDEMPOTENCY_RECORD_INVALID: "Không thể đọc kết quả yêu cầu đã lưu.",
    STORY_PACK_UNAVAILABLE: "Gói truyện hiện không khả dụng.",
    INVALID_SAVE_STATE: "Dữ liệu cuộc đời hiện không hợp lệ.",
    STORY_TRANSITION_INVALID: "Không thể xử lý bước chuyển truyện.",
    REFLECTION_NOT_FOUND: "Không tìm thấy chiêm nghiệm."
  };
  const extras: Record<string, string | number> = {};
  if (error.code === "COOLDOWN_ACTIVE") {
    for (const field of ["serverTime", "nextAvailableAt", "remainingMs"] as const) {
      const value = error.details[field];
      if (value !== undefined) extras[field] = value;
    }
  }
  sendError(
    response,
    statusByCode[error.code],
    error.code,
    messages[error.code],
    extras
  );
}

export function createGameRouter(options: GameApiOptions): express.Router {
  const router = express.Router();
  const authenticate = createGameAuthMiddleware(options.auth);
  const jsonParser = express.json({ limit: "16kb", strict: true });

  router.use(authenticate);
  router.use((request, response, next) => {
    if (request.method === "GET" || request.method === "HEAD") {
      next();
      return;
    }
    jsonParser(request, response, next);
  });

  router.get("/game/state", async (_request, response, next) => {
    try {
      const state = await options.service.getCurrentState(authenticatedUserId(response));
      response.status(200).json(state);
    } catch (error) {
      next(error);
    }
  });

  router.post("/game/choose", async (request, response, next) => {
    if (!requireJson(request, response)) return;
    const idempotencyKey = request.get("idempotency-key");
    if (!validIdempotencyKey(idempotencyKey)) {
      sendError(response, 400, "INVALID_REQUEST", "Idempotency-Key thiếu hoặc không hợp lệ.");
      return;
    }
    if (
      !isRecord(request.body) ||
      Object.keys(request.body).some((field) => !["eventId", "choiceId"].includes(field)) ||
      typeof request.body.eventId !== "string" ||
      request.body.eventId.length < 1 ||
      request.body.eventId.length > 100 ||
      typeof request.body.choiceId !== "string" ||
      request.body.choiceId.length < 1 ||
      request.body.choiceId.length > 100
    ) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Body зөвхөн eventId болон choiceId гэсэн талбаруудыг агуулна."
      );
      return;
    }
    try {
      const state = await options.service.choose(authenticatedUserId(response), {
        idempotencyKey,
        eventId: request.body.eventId,
        choiceId: request.body.choiceId
      });
      response.status(200).json(state);
    } catch (error) {
      next(error);
    }
  });

  router.post("/game/restart", async (request, response, next) => {
    if (!requireJson(request, response)) return;
    const idempotencyKey = request.get("idempotency-key");
    if (!validIdempotencyKey(idempotencyKey)) {
      sendError(response, 400, "INVALID_REQUEST", "Idempotency-Key thiếu hoặc không hợp lệ.");
      return;
    }
    if (!isRecord(request.body) || Object.keys(request.body).length !== 0) {
      sendError(response, 400, "INVALID_REQUEST", "Body restart phải là object rỗng.");
      return;
    }
    try {
      const state = await options.service.startNewLife(
        authenticatedUserId(response),
        idempotencyKey,
        { requireEndedCurrentLife: true }
      );
      response.status(201).json(state);
    } catch (error) {
      next(error);
    }
  });

  router.get(
    "/journal/reflections/:journalEntryId",
    async (request, response, next) => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        request.params.journalEntryId
      )) {
        sendError(response, 404, "REFLECTION_NOT_FOUND", "Không tìm thấy chiêm nghiệm.");
        return;
      }
      try {
        const reflection = await options.service.getReflection(
          authenticatedUserId(response),
          request.params.journalEntryId
        );
        if (reflection.status === "locked") {
          response.status(423).json({ status: "locked" });
          return;
        }
        response.status(200).json({
          status: "viewed",
          trends: reflection.trends,
          commentary: reflection.commentary
        });
      } catch (error) {
        next(error);
      }
    }
  );

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      sendError(response, 400, "INVALID_REQUEST", "JSON body буруу форматтай байна.");
      return;
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "type" in error &&
      error.type === "entity.too.large"
    ) {
      sendError(response, 413, "PAYLOAD_TOO_LARGE", "Хүсэлтийн хэмжээ хэтэрсэн байна.");
      return;
    }
    if (error instanceof PersistenceError && error.message.includes("version changed")) {
      sendError(
        response,
        409,
        "CONCURRENT_MODIFICATION",
        "Өөр хүсэлт төлөвийг өөрчилсөн тул шинэ төлөвөө дахин ачаална уу."
      );
      return;
    }
    if (isPrismaConflict(error)) {
      sendError(
        response,
        409,
        "CONCURRENT_MODIFICATION",
        "Хүсэлтүүд давхцсан тул төлөвөө дахин ачаална уу."
      );
      return;
    }
    if (error instanceof GameServiceError) {
      serviceErrorResponse(response, error);
      return;
    }
    sendError(response, 500, "INTERNAL_ERROR", "Сервер хүсэлтийг боловсруулах боломжгүй боллоо.");
  };
  router.use(errorHandler);

  return router;
}

