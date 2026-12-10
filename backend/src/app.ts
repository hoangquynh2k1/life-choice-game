import express from "express";
import type { HealthResponse } from "@life-choice/shared";
import { createAuthRouter } from "./http/auth-routes.js";
import { createGameRouter, type GameApiOptions } from "./http/game-routes.js";

export function createApp(gameApi?: GameApiOptions) {
  const app = express();

  app.get("/api/health", (_request, response) => {
    const health: HealthResponse = { status: "ok" };
    response.json(health);
  });

  if (gameApi) {
    app.use("/api", createAuthRouter({
      service: gameApi.authService,
      auth: gameApi.auth,
      clientAddress: gameApi.clientAddress
    }));
    app.use("/api", createGameRouter(gameApi));
  }

  return app;
}

export const app = createApp();
