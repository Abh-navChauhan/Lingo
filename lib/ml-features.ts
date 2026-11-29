/**
 * PURE STUDENT TELEMETRY & ML FEATURE ENGINEERING MODULE
 * ------------------------------------------------------
 * Computes canonical SML input features strictly from real student session
 * history in PostgreSQL. Never silently fabricates fake historical data for
 * brand-new students (cold-start sessions are flagged explicitly).
 */

export const SPANISH_CURRICULUM_TOPICS = [
  "Spanish Basics",
  "Grammar & Verbs",
  "Food & Dining",
  "Travel & Places",
  "Numbers & Time",
] as const;

export type SpanishTopic = (typeof SPANISH_CURRICULUM_TOPICS)[number];

export interface PastSessionRecord {
  topic: string;
  accuracy: number; // 0-100
  avgResponseTime: number; // seconds
  predictedMastery: string | null;
  completedAt: Date | string;
}

export interface CurrentSessionInput {
  userId: string;
  rawTopicName: string;
  totalChallenges: number;
  correctChallenges: number;
  attempts: number;
  avgResponseTime: number;
}

export interface MLSessionPayload {
  student_id: string;
  topic: SpanishTopic;
  previous_accuracy: number;
  topic_accuracy: number;
  num_attempts: number;
  avg_response_time: number;
  completion_rate: number;
  learning_consistency: number;
  recent_improvement: number;
  previous_mastery: "Beginner" | "Intermediate" | "Advanced";
  is_cold_start: boolean;
  topic_history: Record<string, number>;
}

/**
 * Maps database unit/lesson titles cleanly to one of the 5 canonical Spanish
 * curriculum topics recognized by the SML preprocessing pipeline.
 */
export function normalizeSpanishTopic(rawTitle?: string | null): SpanishTopic {
  const lower = (rawTitle || "").toLowerCase();
  if (lower.includes("grammar") || lower.includes("verb") || lower.includes("unit 2")) {
    return "Grammar & Verbs";
  }
  if (lower.includes("food") || lower.includes("dining") || lower.includes("unit 3")) {
    return "Food & Dining";
  }
  if (lower.includes("travel") || lower.includes("place") || lower.includes("unit 4")) {
    return "Travel & Places";
  }
  if (lower.includes("number") || lower.includes("time") || lower.includes("unit 5")) {
    return "Numbers & Time";
  }
  return "Spanish Basics";
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Builds the canonical JSON payload sent to the Python SML microservice.
 *
 * Cold-start transparency (Rule 7):
 * - When `pastSessions.length === 0`, we do NOT invent fake prior topics or
 *   artificial improvement trends. `is_cold_start` is set to `true`,
 *   `recent_improvement` is `0.0`, `previous_mastery` is `"Beginner"`,
 *   and `topic_history` contains only the current completed session.
 */
export function buildSessionMLPayload(
  current: CurrentSessionInput,
  pastSessions: PastSessionRecord[]
): { accuracyPct: number; payload: MLSessionPayload } {
  const accuracyPct =
    current.totalChallenges > 0
      ? Math.round((current.correctChallenges / current.totalChallenges) * 100)
      : 0;
  const currentAccuracy = clamp(accuracyPct / 100, 0, 1);
  const topic = normalizeSpanishTopic(current.rawTopicName);

  const isColdStart = pastSessions.length === 0;

  // Defaults for a true first-time session (honest, zero fabricated history)
  let previousAccuracy = currentAccuracy;
  let topicAccuracy = currentAccuracy;
  let learningConsistency = 0.5;
  let recentImprovement = 0.0;
  let previousMastery: "Beginner" | "Intermediate" | "Advanced" = "Beginner";
  const topicHistory: Record<string, number> = {};

  if (!isColdStart) {
    // Overall historical average accuracy
    const totalPastAcc = pastSessions.reduce((sum, s) => sum + s.accuracy, 0);
    previousAccuracy = clamp(totalPastAcc / (pastSessions.length * 100), 0, 1);

    // Topic-specific accuracy blending past attempts on this topic + current session
    const sameTopic = pastSessions.filter(
      (s) => normalizeSpanishTopic(s.topic) === topic
    );
    if (sameTopic.length > 0) {
      const sumTopicAcc =
        sameTopic.reduce((sum, s) => sum + s.accuracy, 0) + accuracyPct;
      topicAccuracy = clamp(sumTopicAcc / ((sameTopic.length + 1) * 100), 0, 1);
    }

    // Consistency scales transparently with completed session count (0.5 -> 1.0 over 10 sessions)
    learningConsistency = clamp(0.45 + Math.min(pastSessions.length, 11) * 0.05, 0.1, 1.0);

    // Improvement = current session accuracy minus recent historical average
    const recentWindow = pastSessions.slice(0, 3);
    const recentAvg =
      recentWindow.reduce((sum, s) => sum + s.accuracy, 0) / recentWindow.length;
    recentImprovement = clamp((accuracyPct - recentAvg) / 100, -0.5, 0.5);

    const lastMastery = pastSessions[0]?.predictedMastery;
    if (
      lastMastery === "Beginner" ||
      lastMastery === "Intermediate" ||
      lastMastery === "Advanced"
    ) {
      previousMastery = lastMastery;
    }

    // Aggregate average accuracy per actually-practiced topic
    const topicBuckets: Record<string, { sum: number; count: number }> = {};
    for (const s of pastSessions) {
      const t = normalizeSpanishTopic(s.topic);
      if (!topicBuckets[t]) topicBuckets[t] = { sum: 0, count: 0 };
      topicBuckets[t].sum += s.accuracy;
      topicBuckets[t].count += 1;
    }
    if (!topicBuckets[topic]) topicBuckets[topic] = { sum: 0, count: 0 };
    topicBuckets[topic].sum += accuracyPct;
    topicBuckets[topic].count += 1;

    for (const [t, bucket] of Object.entries(topicBuckets)) {
      topicHistory[t] = Number((bucket.sum / (bucket.count * 100)).toFixed(4));
    }
  } else {
    topicHistory[topic] = Number(currentAccuracy.toFixed(4));
  }

  return {
    accuracyPct,
    payload: {
      student_id: current.userId,
      topic,
      previous_accuracy: Number(previousAccuracy.toFixed(4)),
      topic_accuracy: Number(topicAccuracy.toFixed(4)),
      num_attempts: Math.max(1, Math.round(current.attempts)),
      avg_response_time: Number(Math.max(1.0, current.avgResponseTime).toFixed(2)),
      completion_rate: 1.0,
      learning_consistency: Number(learningConsistency.toFixed(4)),
      recent_improvement: Number(recentImprovement.toFixed(4)),
      previous_mastery: previousMastery,
      is_cold_start: isColdStart,
      topic_history: topicHistory,
    },
  };
}
