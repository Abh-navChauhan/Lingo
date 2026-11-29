import test from "node:test";
import assert from "node:assert/strict";
import {
  MODEL_NUMERIC_FEATURES,
  MODEL_CATEGORICAL_FEATURES,
  aggregateQuestionAttempts,
  computeSevenDayConsistency,
  buildSessionMLPayload,
  normalizeSpanishTopic,
} from "../lib/ml-features.ts";

test("exact 9-feature ordering matches model_metadata.json schema", () => {
  assert.deepEqual([...MODEL_NUMERIC_FEATURES], [
    "previous_accuracy",
    "topic_accuracy",
    "num_attempts",
    "avg_response_time",
    "completion_rate",
    "learning_consistency",
    "recent_improvement",
  ]);
  assert.deepEqual([...MODEL_CATEGORICAL_FEATURES], [
    "topic",
    "previous_mastery",
  ]);
});

test("normalizeSpanishTopic maps legacy unit titles and preserves unknown custom topics", () => {
  assert.equal(normalizeSpanishTopic("Unit 1"), "Spanish Basics");
  assert.equal(normalizeSpanishTopic("Spanish Basics"), "Spanish Basics");
  assert.equal(normalizeSpanishTopic("Unit 2"), "Grammar & Verbs");
  assert.equal(normalizeSpanishTopic("Grammar & Verbs"), "Grammar & Verbs");
  assert.equal(normalizeSpanishTopic("Food & Dining"), "Food & Dining");
  assert.equal(normalizeSpanishTopic("Travel & Places"), "Travel & Places");
  assert.equal(normalizeSpanishTopic("Numbers & Time"), "Numbers & Time");
  assert.equal(normalizeSpanishTopic("Subjunctive Mood"), "Subjunctive Mood");
});

test("aggregateQuestionAttempts computes response time, retries, completion rate, and excludes invalid latencies", () => {
  const attempts = [
    {
      challengeId: 1,
      submittedAnswer: "el hombre",
      isCorrect: true,
      responseTimeMs: 4000,
      attemptNumber: 1,
      hintsUsed: 0,
    },
    {
      challengeId: 2,
      submittedAnswer: "wrong",
      isCorrect: false,
      responseTimeMs: -500, // invalid negative latency -> excluded
      attemptNumber: 1,
      hintsUsed: 1,
    },
    {
      challengeId: 2,
      submittedAnswer: "la mujer",
      isCorrect: true,
      responseTimeMs: 8000,
      attemptNumber: 2,
      hintsUsed: 0,
    },
    {
      challengeId: 3,
      submittedAnswer: "el robot",
      isCorrect: true,
      responseTimeMs: 6000,
      attemptNumber: 1,
      hintsUsed: 0,
    },
  ];

  const agg = aggregateQuestionAttempts(attempts, 4); // 3 of 4 challenges completed
  assert.equal(agg.firstTryCorrectCount, 2); // challenge 1 & 3 correct on first try
  assert.equal(agg.correctAnswersCount, 3);
  assert.equal(agg.attemptedCount, 4);
  assert.equal(agg.numAttempts, 2); // 1 + 1 incorrect retry
  assert.equal(agg.completionRate, 0.75); // 3/4 completed
  assert.equal(agg.avgResponseTimeMs, 6000); // mean(4000, 8000, 6000)
  assert.equal(agg.avgResponseTimeSec, 6);
  assert.equal(agg.hintsUsedTotal, 1);
});

test("computeSevenDayConsistency counts distinct UTC active days in 7-day window strictly before predictionTimestamp", () => {
  const predictionTs = new Date("2026-11-29T18:00:00Z").getTime();
  const past = [
    // Day 1 inside 7-day window (2026-11-28)
    { topic: "Spanish Basics", accuracy: 80, avgResponseTime: 10, predictedMastery: "Intermediate", completedAt: "2026-11-28T09:00:00Z" },
    // Same UTC day (should still count as 1 day)
    { topic: "Spanish Basics", accuracy: 90, avgResponseTime: 9, predictedMastery: "Intermediate", completedAt: "2026-11-28T20:00:00Z" },
    // Day 2 inside 7-day window (2026-11-24)
    { topic: "Food & Dining", accuracy: 75, avgResponseTime: 12, predictedMastery: "Intermediate", completedAt: "2026-11-24T12:00:00Z" },
    // Outside 7-day window (10 days ago)
    { topic: "Spanish Basics", accuracy: 60, avgResponseTime: 18, predictedMastery: "Beginner", completedAt: "2026-11-19T12:00:00Z" },
    // Future session (>= predictionTs) -> excluded to prevent future leakage
    { topic: "Grammar & Verbs", accuracy: 100, avgResponseTime: 5, predictedMastery: "Advanced", completedAt: "2026-11-30T10:00:00Z" },
  ];

  const consistency = computeSevenDayConsistency(past, predictionTs);
  assert.equal(consistency, Number((2 / 7).toFixed(4)));
});

test("buildSessionMLPayload passes null for missing historical features on cold start without inventing fake defaults", () => {
  const result = buildSessionMLPayload(
    {
      userId: "user_new_01",
      rawTopicName: "Spanish Basics",
      totalChallenges: 5,
      correctChallenges: 4,
      attempts: 2,
      avgResponseTime: 14.5,
      predictionTimestamp: "2026-11-29T18:00:00Z",
    },
    []
  );

  assert.equal(result.accuracyPct, 80);
  assert.equal(result.payload.is_cold_start, true);
  assert.equal(result.payload.previous_accuracy, null);
  assert.equal(result.payload.learning_consistency, null);
  assert.equal(result.payload.recent_improvement, null);
  assert.equal(result.payload.previous_mastery, null);
  assert.equal(result.payload.topic_accuracy, 0.8);
  assert.equal(result.payload.num_attempts, 2);
  assert.deepEqual(result.missingHistoricalFeatures, [
    "previous_accuracy",
    "learning_consistency",
    "recent_improvement",
    "previous_mastery",
  ]);
  assert.equal(result.dataCompletenessPct, 56); // 5/9 observed
  assert.deepEqual(Object.keys(result.payload.topic_history), ["Spanish Basics"]);
});

test("buildSessionMLPayload enforces timestamp boundaries and computes longitudinal features for returning learners", () => {
  const predictionTs = "2026-11-29T18:00:00Z";
  const past = [
    // Future session that MUST be ignored
    {
      topic: "Grammar & Verbs",
      accuracy: 10,
      avgResponseTime: 40,
      totalChallenges: 5,
      correctChallenges: 0,
      predictedMastery: "Beginner",
      completedAt: "2026-11-30T10:00:00Z",
    },
    {
      topic: "Spanish Basics",
      accuracy: 90,
      avgResponseTime: 9,
      totalChallenges: 5,
      correctChallenges: 4,
      predictedMastery: "Advanced",
      completedAt: "2026-11-28T10:00:00Z",
    },
    {
      topic: "Grammar & Verbs",
      accuracy: 60,
      avgResponseTime: 18,
      totalChallenges: 5,
      correctChallenges: 3,
      predictedMastery: "Intermediate",
      completedAt: "2026-11-25T10:00:00Z",
    },
  ];

  const result = buildSessionMLPayload(
    {
      userId: "user_returning_01",
      rawTopicName: "Grammar & Verbs",
      totalChallenges: 5,
      questionAttempts: [
        { challengeId: 1, submittedAnswer: "hablar", isCorrect: true, responseTimeMs: 7000, attemptNumber: 1 },
        { challengeId: 2, submittedAnswer: "comer", isCorrect: true, responseTimeMs: 9000, attemptNumber: 1 },
        { challengeId: 3, submittedAnswer: "vivir", isCorrect: true, responseTimeMs: 8000, attemptNumber: 1 },
        { challengeId: 4, submittedAnswer: "ser", isCorrect: true, responseTimeMs: 6000, attemptNumber: 1 },
        { challengeId: 5, submittedAnswer: "estar", isCorrect: true, responseTimeMs: 10000, attemptNumber: 1 },
      ],
      predictionTimestamp: predictionTs,
    },
    past
  );

  assert.equal(result.accuracyPct, 100);
  assert.equal(result.payload.is_cold_start, false);
  // Eligible past only (90, 60) -> 0.75 (future 10% ignored!)
  assert.equal(result.payload.previous_accuracy, 0.75);
  // Grammar & Verbs combined: (3 + 5) / (5 + 5) = 0.80
  assert.equal(result.payload.topic_accuracy, 0.8);
  assert.equal(result.payload.num_attempts, 1);
  assert.equal(result.payload.avg_response_time, 8);
  assert.equal(result.payload.completion_rate, 1);
  // 2 active days in last 7 days (Nov 28 & Nov 25) -> 2/7
  assert.equal(result.payload.learning_consistency, Number((2 / 7).toFixed(4)));
  // recentWindow = [1.0, 0.9, 0.6] (mean 0.8333) vs earlier = [0.6] -> +0.2333
  assert.equal(result.payload.recent_improvement, 0.2333);
  assert.equal(result.payload.previous_mastery, "Advanced");
  assert.equal(result.dataCompletenessPct, 100);
});
