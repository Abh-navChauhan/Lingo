import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  aggregateQuestionAttempts,
  buildSessionMLPayload,
} from "../lib/ml-features.ts";
import {
  evaluateMeritPremiumFromSessions,
  MERIT_PREMIUM_POLICY,
} from "../lib/merit-premium.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ML_BACKEND_DIR = path.join(ROOT_DIR, "ml_backend");

function callPythonEvaluateSession(payload) {
  const pyCode = [
    "import io, json, sys",
    `sys.path.insert(0, ${JSON.stringify(ML_BACKEND_DIR)})`,
    "from main import MLRequestHandler",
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
    "print(h.wfile.getvalue().decode('utf-8'))",
  ].join("\n");

  const stdout = execFileSync("python", ["-c", pyCode], {
    input: JSON.stringify(payload),
    encoding: "utf-8",
  });
  return JSON.parse(stdout.trim());
}

function callPythonLongitudinalFeatures(current, pastSessions) {
  const pyCode = [
    "import json, sys",
    `sys.path.insert(0, ${JSON.stringify(path.join(ML_BACKEND_DIR, "src"))})`,
    "from longitudinal_features import build_session_ml_features",
    "data = json.loads(sys.stdin.read())",
    "res = build_session_ml_features(data['current'], data['past'])",
    "print(json.dumps(res))",
  ].join("\n");

  const stdout = execFileSync("python", ["-c", pyCode], {
    input: JSON.stringify({ current, past: pastSessions }),
    encoding: "utf-8",
  });
  return JSON.parse(stdout.trim());
}

test("Req 1-5: Resumed 4/8 lesson -> 100% session accuracy (4/4), 50% session coverage, 100% lesson completion, consistent recommendation", () => {
  const attempts5to8 = [
    { challengeId: 5, submittedAnswer: "el zombie", isCorrect: true, responseTimeMs: 2487, attemptNumber: 1 },
    { challengeId: 6, submittedAnswer: "el robot", isCorrect: true, responseTimeMs: 16137, attemptNumber: 1 },
    { challengeId: 7, submittedAnswer: "la nina", isCorrect: true, responseTimeMs: 3457, attemptNumber: 1 },
    { challengeId: 8, submittedAnswer: "el zombie", isCorrect: true, responseTimeMs: 4680, attemptNumber: 1 },
  ];

  // Challenges 1..4 already completed in challenge_progress; all 8 now completed after challenge 8
  const agg = aggregateQuestionAttempts(attempts5to8, 8);
  assert.equal(agg.uniqueAttemptedCount, 4);
  assert.equal(agg.firstTryCorrectCount, 4);
  assert.equal(agg.sessionAccuracyRate, 1.0);
  assert.equal(agg.sessionCoverageRate, 0.5);

  const res = buildSessionMLPayload(
    {
      userId: "user_resumed_test",
      rawTopicName: "Spanish Basics",
      totalChallenges: 8,
      attemptedChallenges: 4,
      lessonCompletedChallenges: 8,
      correctChallenges: 4,
      attempts: 1,
      questionAttempts: attempts5to8,
      predictionTimestamp: "2026-11-29T13:32:59.601Z",
    },
    []
  );

  // Separate concepts verified:
  assert.equal(res.accuracyPct, 100);
  assert.equal(res.sessionFirstTryCorrect, 4); // NEVER 8!
  assert.equal(res.sessionAttemptedChallenges, 4);
  assert.equal(res.sessionCoveragePct, 50); // 4/8 session coverage
  assert.equal(res.lessonCompletionPct, 100); // 8/8 persisted lesson completion
  assert.equal(res.payload.topic_accuracy, 1.0);
  assert.equal(res.payload.topic_history["Spanish Basics"], 1.0);
  assert.equal(res.payload.observed_metrics.observed_topic_accuracy, 1.0);
  assert.equal(res.payload.observed_metrics.completed_sessions_count, 1);

  const pyEval = callPythonEvaluateSession(res.payload);
  assert.equal(pyEval.recommendations.recommended_action, "CONTINUE_LEARNING");
  assert.match(pyEval.recommendations.rationale, /100%/);
  assert.doesNotMatch(pyEval.recommendations.rationale, /50%/);
  assert.equal(pyEval.premium_eligibility.is_eligible, false);
});

test("Req 6-9: Centralized Premium eligibility blocks cold-start, 1-2 sessions, and imputed consistency; passes >=3 qualifying lessons consistently", () => {
  const now = new Date("2026-11-29T18:00:00Z").getTime();

  // Cold-start (1 session, even 100% accuracy) -> MUST fail
  const eval1 = evaluateMeritPremiumFromSessions(
    [{ accuracy: 100, isColdStart: true, completedAt: "2026-11-29T12:00:00Z" }],
    now
  );
  assert.equal(eval1.isEligible, false);
  assert.equal(eval1.completedLessonsCount, 1);

  // 2 sessions with 100% accuracy -> MUST fail minimum 3 completed lessons
  const eval2 = evaluateMeritPremiumFromSessions(
    [
      { accuracy: 100, isColdStart: true, completedAt: "2026-11-28T12:00:00Z" },
      { accuracy: 100, isColdStart: false, completedAt: "2026-11-29T12:00:00Z" },
    ],
    now
  );
  assert.equal(eval2.isEligible, false);

  // 5 sessions across ONLY 2 days -> MUST fail >= 5/7 active days consistency
  const evalLowDays = evaluateMeritPremiumFromSessions(
    [
      { accuracy: 90, isColdStart: true, completedAt: "2026-11-28T10:00:00Z" },
      { accuracy: 90, isColdStart: false, completedAt: "2026-11-28T12:00:00Z" },
      { accuracy: 90, isColdStart: false, completedAt: "2026-11-29T10:00:00Z" },
      { accuracy: 90, isColdStart: false, completedAt: "2026-11-29T12:00:00Z" },
      { accuracy: 90, isColdStart: false, completedAt: "2026-11-29T15:00:00Z" },
    ],
    now
  );
  assert.equal(evalLowDays.isEligible, false);
  assert.equal(evalLowDays.activeDays7d, 2);

  // 5 sessions across 5 distinct days in 7d window with 80% accuracy -> MUST pass in BOTH TS and Python
  const qualifyingSessions = [
    { accuracy: 80, isColdStart: true, completedAt: "2026-11-24T12:00:00Z" },
    { accuracy: 80, isColdStart: false, completedAt: "2026-11-25T12:00:00Z" },
    { accuracy: 80, isColdStart: false, completedAt: "2026-11-26T12:00:00Z" },
    { accuracy: 80, isColdStart: false, completedAt: "2026-11-28T12:00:00Z" },
    { accuracy: 80, isColdStart: false, completedAt: "2026-11-29T12:00:00Z" },
  ];
  const evalPass = evaluateMeritPremiumFromSessions(qualifyingSessions, now);
  assert.equal(evalPass.isEligible, true);
  assert.equal(evalPass.tier, MERIT_PREMIUM_POLICY.tier_name);
  assert.equal(evalPass.progressPercentage, 100);

  const mlFeatPass = buildSessionMLPayload(
    {
      userId: "stu_qualifying",
      rawTopicName: "Grammar & Verbs",
      totalChallenges: 5,
      attemptedChallenges: 5,
      lessonCompletedChallenges: 5,
      correctChallenges: 4,
      attempts: 1,
      avgResponseTime: 9.0,
      predictionTimestamp: "2026-11-29T12:00:00Z",
    },
    qualifyingSessions.slice(0, 4).map((s) => ({
      topic: "Spanish Basics",
      accuracy: s.accuracy,
      avgResponseTime: 10,
      predictedMastery: "Intermediate",
      completedAt: s.completedAt,
    }))
  );
  const pyPass = callPythonEvaluateSession(mlFeatPass.payload);
  assert.equal(pyPass.premium_eligibility.is_eligible, true);
  assert.equal(pyPass.premium_eligibility.tier, MERIT_PREMIUM_POLICY.tier_name);
});

test("Python vs TypeScript longitudinal feature parity test", () => {
  const past = [
    {
      topic: "Spanish Basics",
      accuracy: 75,
      avgResponseTime: 11,
      totalChallenges: 8,
      correctChallenges: 6,
      firstTryCorrectCount: 6,
      attemptedChallengesCount: 8,
      predictedMastery: "Intermediate",
      completedAt: "2026-11-24T10:00:00Z",
    },
    {
      topic: "Spanish Basics",
      accuracy: 100,
      avgResponseTime: 8,
      totalChallenges: 8,
      correctChallenges: 8,
      firstTryCorrectCount: 4,
      attemptedChallengesCount: 4,
      predictedMastery: "Intermediate",
      completedAt: "2026-11-27T10:00:00Z",
    },
  ];
  const current = {
    userId: "parity_stu",
    rawTopicName: "Spanish Basics",
    totalChallenges: 8,
    lessonCompletedChallenges: 8,
    questionAttempts: [
      { challengeId: 1, submittedAnswer: "a", isCorrect: true, responseTimeMs: 4000, attemptNumber: 1 },
      { challengeId: 2, submittedAnswer: "b", isCorrect: false, responseTimeMs: 5000, attemptNumber: 1 },
      { challengeId: 2, submittedAnswer: "c", isCorrect: true, responseTimeMs: 3000, attemptNumber: 2 },
    ],
    predictionTimestamp: "2026-11-29T14:00:00Z",
  };

  const tsRes = buildSessionMLPayload(current, past);
  const pyRes = callPythonLongitudinalFeatures(current, past);

  assert.equal(tsRes.accuracyPct, pyRes.accuracyPct);
  assert.equal(tsRes.payload.previous_accuracy, pyRes.payload.previous_accuracy);
  assert.equal(tsRes.payload.topic_accuracy, pyRes.payload.topic_accuracy);
  assert.equal(tsRes.payload.learning_consistency, pyRes.payload.learning_consistency);
  assert.equal(tsRes.payload.recent_improvement, pyRes.payload.recent_improvement);
  assert.equal(tsRes.payload.completion_rate, pyRes.payload.completion_rate);
  assert.equal(tsRes.payload.previous_mastery, pyRes.payload.previous_mastery);
});

test("Req 10-12: Student UI hides K-Means & uncalibrated probabilities on cold-start, Shop removes fake 40% fallback, and DB entitlement row untouched", () => {
  const intelligenceSrc = fs.readFileSync(
    path.join(ROOT_DIR, "app", "(main)", "intelligence", "page.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(intelligenceSrc, /Model Probability/);
  assert.doesNotMatch(intelligenceSrc, /Class Probability Distribution/);
  assert.match(intelligenceSrc, /studentClusterVisible/);
  assert.match(intelligenceSrc, /Provisional Estimate/);

  const quizSrc = fs.readFileSync(
    path.join(ROOT_DIR, "app", "lesson", "quiz.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(quizSrc, /prob\.\)/);
  assert.doesNotMatch(quizSrc, /Class Probability Breakdown/);
  assert.match(quizSrc, /Provisional Learning Estimate/);
  assert.match(quizSrc, /studentClusterVisible/);

  const shopItemsSrc = fs.readFileSync(
    path.join(ROOT_DIR, "app", "(main)", "shop", "items.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(shopItemsSrc, /\|\|\s*40/);
  assert.match(shopItemsSrc, /meritEvaluation\.criteria\.map/);

  const sessionActionSrc = fs.readFileSync(
    path.join(ROOT_DIR, "actions", "learning-session.ts"),
    "utf-8"
  );
  // Learning session save must NEVER auto-grant new expiresAt timestamps
  assert.doesNotMatch(sessionActionSrc, /duration_days \|\| 3/);

  const queriesSrc = fs.readFileSync(
    path.join(ROOT_DIR, "db", "queries.ts"),
    "utf-8"
  );
  assert.match(queriesSrc, /evaluateMeritPremiumFromSessions/);
  assert.match(queriesSrc, /hasLegacyUnverifiedRow/);
});
