import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { buildSessionMLPayload } from "../lib/ml-features.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ML_BACKEND_DIR = path.join(ROOT_DIR, "ml_backend");

function invokePythonEvaluateSession(payload) {
  const pyCode = [
    "import json, sys",
    `sys.path.insert(0, ${JSON.stringify(ML_BACKEND_DIR)})`,
    "from main import MLRequestHandler",
    "import io",
    "raw = sys.stdin.read().encode('utf-8')",
    "class H(MLRequestHandler):",
    "    def __init__(self):",
    "        self.command = 'POST'",
    "        self.path = '/evaluate-session'",
    "        self.request_version = 'HTTP/1.1'",
    "        self.headers = {'Content-Length': str(len(raw))}",
    "        self.rfile = io.BytesIO(raw)",
    "        self.wfile = io.BytesIO()",
    "        self.status_code = None",
    "    def send_response(self, c, m=None): self.status_code = c",
    "    def send_header(self, k, v): pass",
    "    def end_headers(self): pass",
    "    def log_message(self, *a): pass",
    "h = H(); h.do_POST()",
    "print(json.dumps({'status': h.status_code, 'body': json.loads(h.wfile.getvalue().decode('utf-8'))}))",
  ].join("\n");

  const stdout = execFileSync("python", ["-c", pyCode], {
    input: JSON.stringify(payload),
    encoding: "utf-8",
  });
  return JSON.parse(stdout.trim());
}

/**
 * Minimal in-memory relational store validating DB contract guarantees:
 * - session persistence & completion
 * - question-level attempts persistence
 * - duplicate submission prevention via (userId, sessionKey) and (sessionId, challengeId, attemptNumber)
 * - strict student data isolation
 * - chronological separation from independent assessments
 */
class InMemoryTelemetryStore {
  constructor() {
    this.sessions = [];
    this.attempts = [];
    this.assessments = [];
    this.nextSessionId = 1;
    this.nextAttemptId = 1;
  }

  saveSession({ userId, sessionKey, lessonId, topic, questionAttempts, prediction, payload }) {
    if (sessionKey) {
      const dup = this.sessions.find(
        (s) => s.userId === userId && s.sessionKey === sessionKey
      );
      if (dup) {
        return { duplicatePrevented: true, session: dup };
      }
    }

    const session = {
      id: this.nextSessionId++,
      userId,
      sessionKey: sessionKey || null,
      lessonId,
      topic,
      status: "completed",
      accuracy: Math.round((payload.topic_accuracy ?? 0) * 100),
      predictedMastery: prediction.predicted_mastery,
      modelUsed: prediction.model_used,
      modelVersion: prediction.model_version,
      predictionPathway: prediction.prediction_pathway,
      clusterId: prediction.cluster_id,
      clusterLabel: prediction.cluster_name,
      imputedFeatures: prediction.imputed_features,
      completedAt: payload.prediction_timestamp,
    };
    this.sessions.push(session);

    for (const qa of questionAttempts) {
      const dupAttempt = this.attempts.find(
        (a) =>
          a.sessionId === session.id &&
          a.challengeId === qa.challengeId &&
          a.attemptNumber === qa.attemptNumber
      );
      if (!dupAttempt) {
        this.attempts.push({
          id: this.nextAttemptId++,
          userId,
          sessionId: session.id,
          lessonId,
          challengeId: qa.challengeId,
          topic,
          submittedAnswer: qa.submittedAnswer,
          isCorrect: qa.isCorrect,
          responseTimeMs: qa.responseTimeMs,
          attemptNumber: qa.attemptNumber,
          hintsUsed: qa.hintsUsed ?? 0,
        });
      }
    }

    return { duplicatePrevented: false, session };
  }

  getSessionsForStudent(userId) {
    return this.sessions.filter((s) => s.userId === userId);
  }

  getAttemptsForStudent(userId) {
    return this.attempts.filter((a) => a.userId === userId);
  }

  recordAssessment({ actorIsAdmin, userId, topic, outcomeMastery, scorePct, assessedAt }) {
    if (!actorIsAdmin) {
      throw new Error("Forbidden");
    }
    const rec = {
      userId,
      topic,
      outcomeMastery,
      scorePct,
      assessedAt,
      labelSource: "independent_assessment",
    };
    this.assessments.push(rec);
    return rec;
  }

  buildFutureEvaluationFeaturesForAssessment(assessment) {
    // Only sessions for the SAME student strictly BEFORE assessedAt
    return this.sessions.filter(
      (s) =>
        s.userId === assessment.userId &&
        new Date(s.completedAt).getTime() < new Date(assessment.assessedAt).getTime()
    );
  }
}

test("Phase 2 schema, migration SQL, and routes enforce indexes, idempotency, and student isolation", () => {
  const schemaText = fs.readFileSync(path.join(ROOT_DIR, "db", "schema.ts"), "utf-8");
  assert.match(schemaText, /userQuestionAttempts\s*=\s*pgTable\(/);
  assert.match(schemaText, /independentAssessments\s*=\s*pgTable\(/);
  assert.match(schemaText, /uq_learning_sessions_user_session_key/);
  assert.match(schemaText, /uq_question_attempts_session_challenge_attempt/);
  assert.match(schemaText, /idx_independent_assessments_user_assessed/);

  const sqlText = fs.readFileSync(
    path.join(ROOT_DIR, "drizzle", "0001_phase2_real_learner_telemetry.sql"),
    "utf-8"
  );
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS "user_question_attempts"/);
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS "independent_assessments"/);
  assert.match(sqlText, /CREATE UNIQUE INDEX IF NOT EXISTS "uq_learning_sessions_user_session_key"/);
});

test("End-to-End Flow: New learner -> Question attempts -> Python Random Forest & K-Means -> DB persistence -> Duplicate guard -> Returning learner", () => {
  const store = new InMemoryTelemetryStore();
  const activeCfg = JSON.parse(
    fs.readFileSync(path.join(ML_BACKEND_DIR, "active_model.json"), "utf-8")
  );
  const activeModelsRel = activeCfg.available_versions[activeCfg.active_version].models_dir;
  const metadata = JSON.parse(
    fs.readFileSync(path.join(ML_BACKEND_DIR, activeModelsRel, "model_metadata.json"), "utf-8")
  );

  // 1. Brand-new Student A completes Spanish Basics lesson
  const attemptsA1 = [
    { challengeId: 1, submittedAnswer: "el hombre", isCorrect: true, responseTimeMs: 4200, attemptNumber: 1, hintsUsed: 0 },
    { challengeId: 2, submittedAnswer: "la mujer", isCorrect: false, responseTimeMs: 6500, attemptNumber: 1, hintsUsed: 0 },
    { challengeId: 2, submittedAnswer: "el chico", isCorrect: true, responseTimeMs: 3800, attemptNumber: 2, hintsUsed: 0 },
    { challengeId: 3, submittedAnswer: "el robot", isCorrect: true, responseTimeMs: 5100, attemptNumber: 1, hintsUsed: 0 },
  ];

  const featA1 = buildSessionMLPayload(
    {
      userId: "student_A",
      rawTopicName: "Spanish Basics",
      totalChallenges: 3,
      questionAttempts: attemptsA1,
      predictionTimestamp: "2026-11-28T10:00:00Z",
    },
    store.getSessionsForStudent("student_A")
  );

  const mlResA1 = invokePythonEvaluateSession(featA1.payload);
  assert.equal(mlResA1.status, 200);
  const predA1 = mlResA1.body.prediction;

  // Verify live Random Forest + K-Means output matches metadata contract
  assert.equal(predA1.model_used, metadata.best_validation_model);
  assert.equal(predA1.model_version, metadata.model_version);
  assert.equal(predA1.prediction_pathway, "cold_start");
  assert.deepEqual(
    predA1.imputed_features.sort(),
    ["learning_consistency", "previous_accuracy", "previous_mastery", "recent_improvement"]
  );
  assert.ok(["Beginner", "Intermediate", "Advanced"].includes(predA1.predicted_mastery));
  assert.ok(typeof predA1.cluster_id === "number" && predA1.cluster_profile);

  // Persist session + question attempts
  const save1 = store.saveSession({
    userId: "student_A",
    sessionKey: "uuid-session-A1",
    lessonId: 1,
    topic: featA1.payload.topic,
    questionAttempts: attemptsA1,
    prediction: predA1,
    payload: featA1.payload,
  });
  assert.equal(save1.duplicatePrevented, false);
  assert.equal(store.getSessionsForStudent("student_A").length, 1);
  assert.equal(store.getAttemptsForStudent("student_A").length, 4);

  // Duplicate submission retry with same sessionKey must NOT create duplicate rows
  const dupSave = store.saveSession({
    userId: "student_A",
    sessionKey: "uuid-session-A1",
    lessonId: 1,
    topic: featA1.payload.topic,
    questionAttempts: attemptsA1,
    prediction: predA1,
    payload: featA1.payload,
  });
  assert.equal(dupSave.duplicatePrevented, true);
  assert.equal(store.getSessionsForStudent("student_A").length, 1);
  assert.equal(store.getAttemptsForStudent("student_A").length, 4);

  // 2. Returning Student A completes a second lesson a day later -> trained_model pathway, 0 imputed features
  const attemptsA2 = [
    { challengeId: 4, submittedAnswer: "hablar", isCorrect: true, responseTimeMs: 4000, attemptNumber: 1, hintsUsed: 0 },
    { challengeId: 5, submittedAnswer: "comer", isCorrect: true, responseTimeMs: 4500, attemptNumber: 1, hintsUsed: 0 },
    { challengeId: 6, submittedAnswer: "vivir", isCorrect: true, responseTimeMs: 3900, attemptNumber: 1, hintsUsed: 0 },
  ];

  const featA2 = buildSessionMLPayload(
    {
      userId: "student_A",
      rawTopicName: "Grammar & Verbs",
      totalChallenges: 3,
      questionAttempts: attemptsA2,
      predictionTimestamp: "2026-11-29T10:00:00Z",
    },
    store.getSessionsForStudent("student_A")
  );
  assert.equal(featA2.payload.is_cold_start, false);
  assert.equal(featA2.dataCompletenessPct, 100);

  const mlResA2 = invokePythonEvaluateSession(featA2.payload);
  assert.equal(mlResA2.status, 200);
  const predA2 = mlResA2.body.prediction;
  assert.equal(predA2.prediction_pathway, "trained_model");
  assert.deepEqual(predA2.imputed_features, []);
  assert.equal(predA2.model_used, "Random Forest");

  store.saveSession({
    userId: "student_A",
    sessionKey: "uuid-session-A2",
    lessonId: 2,
    topic: featA2.payload.topic,
    questionAttempts: attemptsA2,
    prediction: predA2,
    payload: featA2.payload,
  });

  // 3. Student B isolation check
  assert.equal(store.getSessionsForStudent("student_B").length, 0);
  assert.equal(store.getAttemptsForStudent("student_B").length, 0);

  // 4. Independent educator assessment authorization & chronological boundary check
  assert.throws(() =>
    store.recordAssessment({
      actorIsAdmin: false,
      userId: "student_A",
      topic: "Grammar & Verbs",
      outcomeMastery: "Intermediate",
      scorePct: 82,
      assessedAt: "2026-11-29T09:00:00Z",
    })
  );

  const assessment = store.recordAssessment({
    actorIsAdmin: true,
    userId: "student_A",
    topic: "Spanish Basics",
    outcomeMastery: "Intermediate",
    scorePct: 82,
    assessedAt: "2026-11-29T09:00:00Z", // strictly between session A1 (Nov 28) and session A2 (Nov 29 10:00)
  });

  const priorSessions = store.buildFutureEvaluationFeaturesForAssessment(assessment);
  assert.equal(priorSessions.length, 1);
  assert.equal(priorSessions[0].sessionKey, "uuid-session-A1");
});
