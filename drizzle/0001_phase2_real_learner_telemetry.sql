-- Phase 2 Migration: Real Learner Telemetry, Question Attempts & Independent Assessments
-- Safe, additive migration: preserves all existing user progress, courses, and session rows.

ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "session_key" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'completed';
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "completion_rate" integer NOT NULL DEFAULT 100;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "avg_response_time_ms" integer;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "hints_used" integer NOT NULL DEFAULT 0;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "cluster_id" integer;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "cluster_profile_json" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "model_version" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "selection_criterion" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "prediction_pathway" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "imputed_features_json" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "unknown_categories_json" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "feature_snapshot_json" text;
ALTER TABLE "user_learning_sessions" ADD COLUMN IF NOT EXISTS "prediction_timestamp" timestamp;

CREATE INDEX IF NOT EXISTS "idx_learning_sessions_user_completed"
  ON "user_learning_sessions" ("user_id", "completed_at");
CREATE INDEX IF NOT EXISTS "idx_learning_sessions_user_topic"
  ON "user_learning_sessions" ("user_id", "topic");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learning_sessions_user_session_key"
  ON "user_learning_sessions" ("user_id", "session_key");

CREATE TABLE IF NOT EXISTS "user_question_attempts" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL,
  "session_id" integer NOT NULL REFERENCES "user_learning_sessions"("id") ON DELETE CASCADE,
  "lesson_id" integer NOT NULL REFERENCES "lessons"("id") ON DELETE CASCADE,
  "challenge_id" integer NOT NULL REFERENCES "challenges"("id") ON DELETE CASCADE,
  "topic" text NOT NULL DEFAULT 'Spanish Basics',
  "submitted_answer" text NOT NULL,
  "is_correct" boolean NOT NULL,
  "response_time_ms" integer NOT NULL,
  "attempt_number" integer NOT NULL DEFAULT 1,
  "hints_used" integer NOT NULL DEFAULT 0,
  "answered_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_question_attempts_user_answered"
  ON "user_question_attempts" ("user_id", "answered_at");
CREATE INDEX IF NOT EXISTS "idx_question_attempts_session"
  ON "user_question_attempts" ("session_id");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_question_attempts_session_challenge_attempt"
  ON "user_question_attempts" ("session_id", "challenge_id", "attempt_number");

CREATE TABLE IF NOT EXISTS "independent_assessments" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL,
  "topic" text NOT NULL DEFAULT 'Spanish Basics',
  "assessment_type" text NOT NULL DEFAULT 'instructor_rubric',
  "outcome_mastery" text NOT NULL,
  "score_pct" integer NOT NULL,
  "notes" text,
  "recorded_by_user_id" text NOT NULL,
  "data_source" text NOT NULL DEFAULT 'real_student',
  "label_source" text NOT NULL DEFAULT 'independent_assessment',
  "assessed_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_independent_assessments_user_assessed"
  ON "independent_assessments" ("user_id", "assessed_at");
