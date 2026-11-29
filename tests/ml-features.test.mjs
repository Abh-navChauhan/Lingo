import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSessionMLPayload,
  normalizeSpanishTopic,
} from "../lib/ml-features.ts";

test("normalizeSpanishTopic maps legacy unit titles and curriculum topics accurately", () => {
  assert.equal(normalizeSpanishTopic("Unit 1"), "Spanish Basics");
  assert.equal(normalizeSpanishTopic("Spanish Basics"), "Spanish Basics");
  assert.equal(normalizeSpanishTopic("Unit 2"), "Grammar & Verbs");
  assert.equal(normalizeSpanishTopic("Grammar & Verbs"), "Grammar & Verbs");
  assert.equal(normalizeSpanishTopic("Food & Dining"), "Food & Dining");
  assert.equal(normalizeSpanishTopic("Travel & Places"), "Travel & Places");
  assert.equal(normalizeSpanishTopic("Numbers & Time"), "Numbers & Time");
});

test("buildSessionMLPayload handles brand-new student cold start honestly without fake history", () => {
  const { accuracyPct, payload } = buildSessionMLPayload(
    {
      userId: "user_new_01",
      rawTopicName: "Spanish Basics",
      totalChallenges: 5,
      correctChallenges: 4,
      attempts: 2,
      avgResponseTime: 14.5,
    },
    []
  );

  assert.equal(accuracyPct, 80);
  assert.equal(payload.is_cold_start, true);
  assert.equal(payload.previous_accuracy, 0.8);
  assert.equal(payload.topic_accuracy, 0.8);
  assert.equal(payload.recent_improvement, 0);
  assert.equal(payload.previous_mastery, "Beginner");
  assert.equal(payload.num_attempts, 2);
  // Only the actually completed topic should appear in topic_history
  assert.deepEqual(Object.keys(payload.topic_history), ["Spanish Basics"]);
  assert.equal(payload.topic_history["Spanish Basics"], 0.8);
});

test("buildSessionMLPayload computes longitudinal features accurately from real past sessions", () => {
  const past = [
    {
      topic: "Spanish Basics",
      accuracy: 90,
      avgResponseTime: 9,
      predictedMastery: "Advanced",
      completedAt: new Date("2026-11-28T10:00:00Z"),
    },
    {
      topic: "Grammar & Verbs",
      accuracy: 70,
      avgResponseTime: 16,
      predictedMastery: "Intermediate",
      completedAt: new Date("2026-11-27T10:00:00Z"),
    },
  ];

  const { accuracyPct, payload } = buildSessionMLPayload(
    {
      userId: "user_returning_01",
      rawTopicName: "Grammar & Verbs",
      totalChallenges: 5,
      correctChallenges: 5,
      attempts: 1,
      avgResponseTime: 8.2,
    },
    past
  );

  assert.equal(accuracyPct, 100);
  assert.equal(payload.is_cold_start, false);
  assert.equal(payload.previous_accuracy, 0.8); // avg(90, 70) / 100
  assert.equal(payload.topic_accuracy, 0.85);   // avg(70, 100) / 100
  assert.equal(payload.recent_improvement, 0.2); // (100 - 80) / 100
  assert.equal(payload.previous_mastery, "Advanced");
  assert.equal(payload.topic_history["Spanish Basics"], 0.9);
  assert.equal(payload.topic_history["Grammar & Verbs"], 0.85);
});
