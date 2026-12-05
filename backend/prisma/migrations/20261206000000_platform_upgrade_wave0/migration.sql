-- CreateTable
CREATE TABLE "adaptive_skill_state" (
    "user_id" TEXT NOT NULL,
    "skill_radar" JSONB NOT NULL,
    "queue_items" JSONB NOT NULL,
    "spaced_items" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "adaptive_skill_state_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "project_progress" (
    "user_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "unlocked_milestone" INTEGER NOT NULL DEFAULT 0,
    "completed_milestones" JSONB NOT NULL,
    "files_snapshot" JSONB NOT NULL,
    "review_reports" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_progress_pkey" PRIMARY KEY ("user_id","project_id")
);

-- CreateTable
CREATE TABLE "interactive_interview_session" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "preset_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "problem_id" TEXT,
    "transcript" JSONB NOT NULL,
    "canvas_state" JSONB,
    "rubric_report" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "interactive_interview_session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "interactive_interview_session_user_id_started_at_idx" ON "interactive_interview_session"("user_id", "started_at" DESC);
