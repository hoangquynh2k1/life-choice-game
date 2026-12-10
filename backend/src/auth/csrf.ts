import { createHmac } from "node:crypto";

export function createCsrfToken(
  csrfSecret: string,
  sessionId: string,
  userId: string
): string {
  return createHmac("sha256", csrfSecret)
    .update(`${sessionId}${userId}`)
    .digest("hex");
}

