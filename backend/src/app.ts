import express from "express";
import type { HealthResponse } from "@life-choice/shared";

const app = express();

app.get("/api/health", (_request, response) => {
  const health: HealthResponse = { status: "ok" };
  response.json(health);
});

export { app };
