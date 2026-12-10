-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "phone_e164" VARCHAR(16) NOT NULL,
    "pin_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_saves" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "story_age_months" INTEGER NOT NULL,
    "current_event_id" VARCHAR(100),
    "health" INTEGER NOT NULL,
    "money" INTEGER NOT NULL,
    "mind" INTEGER NOT NULL,
    "social" INTEGER NOT NULL,
    "karma" INTEGER NOT NULL,
    "burden" INTEGER NOT NULL,
    "morality" INTEGER NOT NULL,
    "wisdom" INTEGER NOT NULL,
    "willpower" INTEGER NOT NULL,
    "personal_origin_profile_id" VARCHAR(100) NOT NULL,
    "family_profile_id" VARCHAR(100) NOT NULL,
    "origin_config_version" VARCHAR(64) NOT NULL,
    "origin_snapshot" JSONB NOT NULL,
    "family_context" JSONB NOT NULL,
    "tags" JSONB NOT NULL DEFAULT '[]',
    "story_version" VARCHAR(64) NOT NULL,
    "next_available_at" TIMESTAMPTZ(3),
    "is_ended" BOOLEAN NOT NULL DEFAULT false,
    "ending_id" VARCHAR(100),
    "ending_title" VARCHAR(255),
    "ending_type" VARCHAR(8),
    "ending_summary" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "game_saves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "save_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "event_id" VARCHAR(100) NOT NULL,
    "choice_id" VARCHAR(100) NOT NULL,
    "story_age_months" INTEGER NOT NULL,
    "event_title" TEXT NOT NULL,
    "choice_label" TEXT NOT NULL,
    "journal_note" TEXT NOT NULL,
    "consequence_text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reflection_entries" (
    "id" UUID NOT NULL,
    "save_id" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "unlock_at_story_month" INTEGER NOT NULL,
    "trends" JSONB NOT NULL,
    "commentary" TEXT NOT NULL,
    "viewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reflection_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "save_id" UUID NOT NULL,
    "operation" VARCHAR(16) NOT NULL,
    "request_key" VARCHAR(128) NOT NULL,
    "request_fingerprint" VARCHAR(64) NOT NULL,
    "response_body" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_e164_key" ON "users"("phone_e164");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_token_hash_key" ON "auth_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_expires_at_idx" ON "auth_sessions"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "game_saves_user_id_created_at_idx" ON "game_saves"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "journal_entries_save_id_created_at_idx" ON "journal_entries"("save_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_save_id_sequence_key" ON "journal_entries"("save_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "reflection_entries_journal_entry_id_key" ON "reflection_entries"("journal_entry_id");

-- CreateIndex
CREATE INDEX "reflection_entries_save_id_unlock_at_story_month_idx" ON "reflection_entries"("save_id", "unlock_at_story_month");

-- CreateIndex
CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_user_id_operation_request_key_key" ON "idempotency_records"("user_id", "operation", "request_key");

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_saves" ADD CONSTRAINT "game_saves_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_save_id_fkey" FOREIGN KEY ("save_id") REFERENCES "game_saves"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reflection_entries" ADD CONSTRAINT "reflection_entries_save_id_fkey" FOREIGN KEY ("save_id") REFERENCES "game_saves"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reflection_entries" ADD CONSTRAINT "reflection_entries_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_save_id_fkey" FOREIGN KEY ("save_id") REFERENCES "game_saves"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A user's ended save remains current until a new life is started.
CREATE UNIQUE INDEX "game_saves_one_current_per_user"
ON "game_saves" ("user_id")
WHERE "is_current" = TRUE;

ALTER TABLE "game_saves"
ADD CONSTRAINT "game_saves_stats_check"
CHECK (
    "story_age_months" >= 0
    AND "version" >= 0
    AND "health" BETWEEN 0 AND 100
    AND "mind" BETWEEN 0 AND 100
    AND "social" BETWEEN 0 AND 100
    AND "karma" BETWEEN 0 AND 1000
    AND "burden" BETWEEN 0 AND 1000
    AND "morality" BETWEEN 0 AND 100
    AND "wisdom" BETWEEN 0 AND 100
    AND "willpower" BETWEEN 0 AND 100
);

ALTER TABLE "game_saves"
ADD CONSTRAINT "game_saves_tags_array_check"
CHECK (jsonb_typeof("tags") = 'array');

ALTER TABLE "game_saves"
ADD CONSTRAINT "game_saves_lifecycle_check"
CHECK (
    (
        "is_ended" = FALSE
        AND "current_event_id" IS NOT NULL
        AND "next_available_at" IS NOT NULL
        AND "health" > 0
        AND "ending_id" IS NULL
        AND "ending_title" IS NULL
        AND "ending_type" IS NULL
        AND "ending_summary" IS NULL
    )
    OR
    (
        "is_ended" = TRUE
        AND "current_event_id" IS NULL
        AND "next_available_at" IS NULL
        AND "ending_id" IS NOT NULL
        AND "ending_type" IN ('early', 'late')
        AND (
            (
                "ending_id" = 'ending_health_zero'
                AND "ending_type" = 'early'
                AND "health" = 0
                AND "ending_title" IS NULL
                AND "ending_summary" IS NULL
            )
            OR
            (
                "ending_id" IS DISTINCT FROM 'ending_health_zero'
                AND "health" > 0
                AND "ending_title" IS NOT NULL
                AND length(trim("ending_title")) > 0
                AND "ending_summary" IS NOT NULL
            )
        )
    )
);

ALTER TABLE "journal_entries"
ADD CONSTRAINT "journal_entries_sequence_check"
CHECK ("sequence" >= 1 AND "story_age_months" >= 0);

ALTER TABLE "reflection_entries"
ADD CONSTRAINT "reflection_entries_age_and_trends_check"
CHECK (
    "unlock_at_story_month" >= 0
    AND CASE
        WHEN jsonb_typeof("trends") = 'array'
            THEN jsonb_array_length("trends") > 0
        ELSE FALSE
    END
);

ALTER TABLE "idempotency_records"
ADD CONSTRAINT "idempotency_records_operation_check"
CHECK ("operation" IN ('choose', 'restart'));
