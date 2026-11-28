CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "ai_policy_version" (
  "version" TEXT NOT NULL,
  "content_sha256" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "ai_policy_version_pkey" PRIMARY KEY ("version")
);

CREATE TABLE "ai_usage" (
  "id" BIGSERIAL NOT NULL,
  "user_id" TEXT NOT NULL,
  "session_id" TEXT,
  "feature" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "tier" TEXT NOT NULL,
  "input_tokens" INTEGER NOT NULL,
  "cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
  "output_tokens" INTEGER NOT NULL,
  "reasoning_tokens" INTEGER NOT NULL DEFAULT 0,
  "cost_micro_usd" BIGINT NOT NULL,
  "cache_status" TEXT NOT NULL,
  "verified" BOOLEAN,
  "escalated" BOOLEAN NOT NULL DEFAULT FALSE,
  "rule_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "policy_version" TEXT NOT NULL,
  "latency_ms" INTEGER,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_usage_user_id_created_at_idx" ON "ai_usage" ("user_id", "created_at" DESC);
CREATE INDEX "ai_usage_feature_created_at_idx" ON "ai_usage" ("feature", "created_at" DESC);
CREATE INDEX "ai_usage_created_at_idx" ON "ai_usage" ("created_at" DESC);

ALTER TABLE "ai_usage"
  ADD CONSTRAINT "ai_usage_policy_version_fkey"
  FOREIGN KEY ("policy_version") REFERENCES "ai_policy_version" ("version")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ai_quota" (
  "user_id" TEXT NOT NULL,
  "period_start" DATE NOT NULL,
  "credits_limit" INTEGER NOT NULL,
  "credits_used" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ai_quota_pkey" PRIMARY KEY ("user_id", "period_start")
);

CREATE TABLE "ai_cache" (
  "key" TEXT NOT NULL,
  "response" JSONB NOT NULL,
  "policy_version" TEXT NOT NULL,
  "hits" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "ai_cache_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "ai_cache_expires_at_idx" ON "ai_cache" ("expires_at");

CREATE TABLE "problem_hint" (
  "problem_id" TEXT NOT NULL,
  "level" SMALLINT NOT NULL CHECK ("level" BETWEEN 0 AND 3),
  "locale" TEXT NOT NULL DEFAULT 'en',
  "body" TEXT NOT NULL,
  "reviewed_by" TEXT,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "problem_hint_pkey" PRIMARY KEY ("problem_id", "level", "locale")
);

CREATE TABLE "ai_concept_cache" (
  "id" BIGSERIAL NOT NULL,
  "question" TEXT NOT NULL,
  "embedding" vector(1024) NOT NULL,
  "answer" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "policy_version" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "ai_concept_cache_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_concept_cache_locale_policy_expires_idx"
  ON "ai_concept_cache" ("locale", "policy_version", "expires_at");

CREATE INDEX "ai_concept_cache_embedding_hnsw_idx"
  ON "ai_concept_cache" USING hnsw ("embedding" vector_cosine_ops);

CREATE TABLE "ai_feedback" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "usage_id" TEXT,
  "feature" TEXT NOT NULL,
  "problem_id" TEXT,
  "rating" TEXT NOT NULL,
  "reason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "ai_feedback_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_feedback_status_created_at_idx" ON "ai_feedback" ("status", "created_at" DESC);

CREATE TABLE "ai_runtime_flag" (
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updated_by" TEXT,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "ai_runtime_flag_pkey" PRIMARY KEY ("key")
);
