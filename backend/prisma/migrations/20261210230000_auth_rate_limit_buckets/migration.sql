CREATE TABLE "auth_rate_limit_buckets" (
    "key_hash" VARCHAR(64) NOT NULL,
    "window_started_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "auth_rate_limit_buckets_pkey" PRIMARY KEY ("key_hash"),
    CONSTRAINT "auth_rate_limit_buckets_attempts_check" CHECK ("attempts" >= 0)
);

CREATE INDEX "auth_rate_limit_buckets_window_started_at_idx"
ON "auth_rate_limit_buckets"("window_started_at");

CREATE INDEX "auth_rate_limit_buckets_locked_until_idx"
ON "auth_rate_limit_buckets"("locked_until");
