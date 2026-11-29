/**
 * DETERMINISTIC ADAPTIVE LEARNING ENGINE (PHASE 3)
 * ------------------------------------------------
 * Pure, explainable rules built strictly on observed PostgreSQL learner telemetry:
 *   1. Adaptive Question Difficulty (Easy / Medium / Hard + Cold-Start Safety)
 *   2. Smart Vocabulary Revision (Spaced Repetition from question attempt history)
 *   3. Personalized Learning Path (Weak-topic reinforcement without blocking progression)
 *   4. Real-Time Next-Question Adaptation (Per-answer difficulty adjustment + rationale)
 *
 * Guarantees:
 * - Never treats imputed ML medians/modes as observed learner achievements.
 * - Keeps student explanations plain and friendly (no raw ML internals).
 * - Never blocks lesson completion or curriculum progression.
 */

import { normalizeSpanishTopic } from "./telemetry-window.mjs";

export type DifficultyTier = "Easy" | "Medium" | "Hard";

export interface AdaptiveChallengeItem {
  id: number;
  lessonId?: number;
  type: "SELECT" | "ASSIST" | string;
  question: string;
  order: number;
  completed?: boolean;
}

export interface AdaptiveSessionSummary {
  id?: number;
  topic: string;
  accuracy: number; // 0-100 first-attempt percentage
  avgResponseTime: number; // seconds
  avgResponseTimeMs?: number | null;
  predictedMastery?: string | null;
  isColdStart?: boolean | null;
  completedAt: Date | string;
}

export interface AdaptiveAttemptHistory {
  challengeId: number;
  lessonId: number;
  topic: string;
  isCorrect: boolean;
  responseTimeMs: number;
  attemptNumber: number;
  answeredAt: Date | string;
}

export interface RecentAnswerSignal {
  challengeId: number;
  isFirstTryCorrect: boolean;
  responseTimeMs: number;
}

export interface DifficultyState {
  difficulty: DifficultyTier;
  consecutiveCorrect: number;
  consecutiveMistakes: number;
  recentAnswers: RecentAnswerSignal[];
  reason: string;
}

export interface RevisionItem {
  challengeId: number;
  lessonId: number;
  unitTitle: string;
  lessonTitle: string;
  topic: string;
  question: string;
  status: "due_now" | "due_soon" | "scheduled" | "mastered";
  intervalHours: number;
  nextDueAtMs: number;
  isDue: boolean;
  mistakeCount: number;
  cleanStreak: number;
  priorityScore: number;
  reason: string;
}

export interface SpacedRevisionSummary {
  dueCount: number;
  masteredCount: number;
  trackedCount: number;
  dueItems: RevisionItem[];
  allItems: RevisionItem[];
  dueChallengeIds: number[];
  masteredChallengeIds: number[];
  weakTopics: Array<{ topic: string; accuracy: number; sessionsCount: number }>;
}

export interface CurriculumUnitSummary {
  id: number;
  title: string;
  description: string;
  order: number;
  lessons: Array<{
    id: number;
    title: string;
    order: number;
    completed: boolean;
    challenges?: AdaptiveChallengeItem[];
  }>;
}

export interface PersonalizedPathRecommendation {
  primaryActionType: "START_FIRST_LESSON" | "SMART_REVISION" | "WEAK_TOPIC_PRACTICE" | "CONTINUE_CURRICULUM" | "MASTERY_PRACTICE";
  title: string;
  description: string;
  reason: string;
  targetLessonId: number | null;
  targetHref: string;
  ctaLabel: string;
  secondaryHref: string | null;
  secondaryLabel: string | null;
  startingDifficulty: DifficultyTier;
  dueRevisionCount: number;
  weakestTopic: { topic: string; accuracy: number } | null;
  strongestTopic: { topic: string; accuracy: number } | null;
  nextCurriculumLesson: { id: number; title: string; unitTitle: string } | null;
}

const TIER_RANK: Record<DifficultyTier, number> = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

/**
 * Maps an existing lesson challenge deterministically to Easy, Medium, or Hard
 * without altering database schema.
 */
export function classifyChallengeDifficulty(
  challenge: Pick<AdaptiveChallengeItem, "type" | "order">
): DifficultyTier {
  if (challenge.type === "ASSIST" || challenge.order >= 7) {
    return "Hard";
  }
  if (challenge.order <= 3) {
    return "Easy";
  }
  return "Medium";
}

/**
 * Selects a safe initial question difficulty strictly from real observed sessions
 * and attempts. New/cold-start learners start at Easy.
 */
export function computeInitialDifficulty(
  pastSessions: AdaptiveSessionSummary[],
  recentAttempts: AdaptiveAttemptHistory[] = []
): { difficulty: DifficultyTier; reason: string } {
  if (!pastSessions || pastSessions.length === 0) {
    return {
      difficulty: "Easy",
      reason: "New learner — starting at Easy to build core vocabulary confidence.",
    };
  }

  const windowSessions = pastSessions.slice(0, 3);
  const meanAcc =
    windowSessions.reduce((sum, s) => sum + s.accuracy, 0) /
    windowSessions.length;

  const validLatencies = recentAttempts
    .slice(0, 12)
    .map((a) => a.responseTimeMs)
    .filter((ms) => Number.isFinite(ms) && ms > 0 && ms <= 300_000);
  const meanLatencyMs =
    validLatencies.length > 0
      ? validLatencies.reduce((a, b) => a + b, 0) / validLatencies.length
      : windowSessions.reduce(
          (sum, s) => sum + (s.avgResponseTimeMs || s.avgResponseTime * 1000),
          0
        ) / windowSessions.length;

  // Require >= 2 observed sessions before starting on Hard
  if (pastSessions.length >= 2 && meanAcc >= 85 && meanLatencyMs <= 12_000) {
    return {
      difficulty: "Hard",
      reason: `Strong ${Math.round(meanAcc)}% recent accuracy with fast recall — starting with Hard challenges.`,
    };
  }

  if (meanAcc < 60) {
    return {
      difficulty: "Easy",
      reason: `Recent ${Math.round(meanAcc)}% accuracy — starting at Easy to reinforce fundamentals.`,
    };
  }

  return {
    difficulty: "Medium",
    reason: `Steady ${Math.round(meanAcc)}% observed accuracy — starting at balanced Medium difficulty.`,
  };
}

function stepUpTier(tier: DifficultyTier): DifficultyTier {
  if (tier === "Easy") return "Medium";
  if (tier === "Medium") return "Hard";
  return "Hard";
}

function stepDownTier(tier: DifficultyTier): DifficultyTier {
  if (tier === "Hard") return "Medium";
  if (tier === "Medium") return "Easy";
  return "Easy";
}

/**
 * Updates difficulty in real time after each submitted answer using first-attempt
 * accuracy, streaks, recent rolling performance, and response latency.
 */
export function updateDifficultyAfterAnswer(
  prevState: DifficultyState,
  signal: RecentAnswerSignal
): DifficultyState {
  const recentAnswers = [...prevState.recentAnswers, signal].slice(-4);

  if (signal.isFirstTryCorrect) {
    const consecutiveCorrect = prevState.consecutiveCorrect + 1;
    const consecutiveMistakes = 0;

    // Fast-track or 2+ clean first-try streak steps difficulty up
    const lastThree = recentAnswers.slice(-3);
    const threeCleanAndFast =
      lastThree.length === 3 &&
      lastThree.every((a) => a.isFirstTryCorrect) &&
      lastThree.reduce((s, a) => s + a.responseTimeMs, 0) / 3 <= 12_000;

    if (
      prevState.difficulty !== "Hard" &&
      ((consecutiveCorrect >= 2 && signal.responseTimeMs <= 20_000) ||
        consecutiveCorrect >= 3 ||
        threeCleanAndFast)
    ) {
      const next = stepUpTier(prevState.difficulty);
      return {
        difficulty: next,
        consecutiveCorrect: 0,
        consecutiveMistakes: 0,
        recentAnswers,
        reason: `Moving up to ${next} after ${consecutiveCorrect} accurate answers in a row.`,
      };
    }

    return {
      difficulty: prevState.difficulty,
      consecutiveCorrect,
      consecutiveMistakes,
      recentAnswers,
      reason:
        prevState.difficulty === "Hard"
          ? "Strong first-try recall — keeping you sharp on Hard questions."
          : `Accurate recall! One more clean answer will step up from ${prevState.difficulty}.`,
    };
  }

  // Incorrect or retried answer
  const consecutiveMistakes = prevState.consecutiveMistakes + 1;
  const recentThree = recentAnswers.slice(-3);
  const recentIncorrectCount = recentThree.filter((a) => !a.isFirstTryCorrect).length;
  const shouldStepDown =
    prevState.difficulty !== "Easy" &&
    (consecutiveMistakes >= 2 ||
      recentIncorrectCount >= 2 ||
      signal.responseTimeMs >= 25_000);

  if (shouldStepDown) {
    const next = stepDownTier(prevState.difficulty);
    return {
      difficulty: next,
      consecutiveCorrect: 0,
      consecutiveMistakes: 0,
      recentAnswers,
      reason: `Stepping down to ${next} to reinforce tricky vocabulary cleanly.`,
    };
  }

  return {
    difficulty: prevState.difficulty,
    consecutiveCorrect: 0,
    consecutiveMistakes,
    recentAnswers,
    reason: `Keeping ${prevState.difficulty} pace with focused vocabulary practice.`,
  };
}

/**
 * Selects the next question strictly from `remainingChallenges` (so every lesson
 * question is still completed cleanly), prioritizing exact/nearest difficulty match
 * and spaced-repetition due items while avoiding unnecessary mastered repeats.
 */
export function selectNextAdaptiveChallenge<T extends AdaptiveChallengeItem>(
  remainingChallenges: T[],
  targetDifficulty: DifficultyTier,
  dueChallengeIds: number[] = [],
  masteredChallengeIds: number[] = []
): { challenge: T | null; actualDifficulty: DifficultyTier | null; isRevisionItem: boolean } {
  if (!remainingChallenges || remainingChallenges.length === 0) {
    return { challenge: null, actualDifficulty: null, isRevisionItem: false };
  }

  const dueSet = new Set(dueChallengeIds);
  const masteredSet = new Set(masteredChallengeIds);
  const targetRank = TIER_RANK[targetDifficulty];

  const sorted = [...remainingChallenges].sort((a, b) => {
    const diffA = classifyChallengeDifficulty(a);
    const diffB = classifyChallengeDifficulty(b);
    const distA = Math.abs(TIER_RANK[diffA] - targetRank);
    const distB = Math.abs(TIER_RANK[diffB] - targetRank);
    if (distA !== distB) return distA - distB;

    // Prefer due/struggling vocabulary over mastered items within same difficulty distance
    const dueScoreA = dueSet.has(a.id) ? 0 : masteredSet.has(a.id) ? 2 : 1;
    const dueScoreB = dueSet.has(b.id) ? 0 : masteredSet.has(b.id) ? 2 : 1;
    if (dueScoreA !== dueScoreB) return dueScoreA - dueScoreB;

    return a.order - b.order;
  });

  const picked = sorted[0];
  return {
    challenge: picked,
    actualDifficulty: classifyChallengeDifficulty(picked),
    isRevisionItem: dueSet.has(picked.id),
  };
}

/**
 * Computes Smart Vocabulary Revision schedule from persisted question attempts
 * and curriculum units/lessons. Weak topics and incorrect answers become due
 * immediately; mastered items receive progressively longer intervals (up to 21 days)
 * and are excluded from active revision queues.
 */
export function buildSpacedRevisionSchedule(
  attempts: AdaptiveAttemptHistory[],
  units: CurriculumUnitSummary[],
  pastSessions: AdaptiveSessionSummary[],
  nowMs: number = Date.now()
): SpacedRevisionSummary {
  // Map challengeId -> curriculum metadata
  const challengeCatalog = new Map<
    number,
    { lessonId: number; lessonTitle: string; unitTitle: string; topic: string; question: string }
  >();
  for (const unit of units) {
    const topic = normalizeSpanishTopic(unit.title);
    for (const lesson of unit.lessons) {
      for (const ch of lesson.challenges || []) {
        challengeCatalog.set(ch.id, {
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          unitTitle: unit.title,
          topic,
          question: ch.question,
        });
      }
    }
  }

  // Observed per-topic accuracy across sessions
  const topicBuckets: Record<string, { sum: number; count: number }> = {};
  for (const s of pastSessions) {
    const t = normalizeSpanishTopic(s.topic);
    if (!topicBuckets[t]) topicBuckets[t] = { sum: 0, count: 0 };
    topicBuckets[t].sum += s.accuracy;
    topicBuckets[t].count += 1;
  }
  const weakTopics = Object.entries(topicBuckets)
    .map(([topic, b]) => ({
      topic,
      accuracy: Math.round(b.sum / b.count),
      sessionsCount: b.count,
    }))
    .sort((a, b) => a.accuracy - b.accuracy);
  const topicAccuracyMap = new Map(weakTopics.map((w) => [w.topic, w.accuracy]));

  // Group attempts chronologically (oldest -> newest) per challengeId
  const byChallenge = new Map<number, AdaptiveAttemptHistory[]>();
  for (const att of attempts) {
    if (!byChallenge.has(att.challengeId)) {
      byChallenge.set(att.challengeId, []);
    }
    byChallenge.get(att.challengeId)!.push(att);
  }

  const allItems: RevisionItem[] = [];

  for (const [challengeId, list] of Array.from(byChallenge.entries())) {
    const sorted = [...list].sort(
      (a, b) => new Date(a.answeredAt).getTime() - new Date(b.answeredAt).getTime()
    );
    let cleanStreak = 0;
    let mistakeCount = 0;
    for (const att of sorted) {
      if (att.isCorrect && att.attemptNumber === 1) {
        cleanStreak += 1;
      } else {
        cleanStreak = 0;
        if (!att.isCorrect) mistakeCount += 1;
      }
    }

    const latest = sorted[sorted.length - 1];
    const lastMs = new Date(latest.answeredAt).getTime();
    const lastWasClean = latest.isCorrect && latest.attemptNumber === 1;
    const cat = challengeCatalog.get(challengeId);
    const topic = cat?.topic || normalizeSpanishTopic(latest.topic);
    const topicAcc = topicAccuracyMap.get(topic);
    const isWeakTopic = topicAcc !== undefined && topicAcc < 70;

    let intervalHours = 0;
    if (!lastWasClean) {
      intervalHours = 0; // immediate revision
    } else if (cleanStreak <= 1) {
      intervalHours = isWeakTopic ? 12 : 24;
    } else if (cleanStreak === 2) {
      intervalHours = latest.responseTimeMs <= 12_000 ? 72 : 48;
    } else {
      intervalHours = Math.min(21 * 24, 72 * Math.pow(2, cleanStreak - 2));
    }

    const nextDueAtMs = lastMs + intervalHours * 3600 * 1000;
    const isDue = nextDueAtMs <= nowMs || !lastWasClean;
    const isMastered = lastWasClean && cleanStreak >= 3 && !isDue;

    let status: RevisionItem["status"] = "scheduled";
    if (!lastWasClean || (isDue && (nowMs - nextDueAtMs >= 0))) {
      status = isMastered ? "mastered" : "due_now";
    } else if (isMastered) {
      status = "mastered";
    } else if (nextDueAtMs - nowMs <= 24 * 3600 * 1000) {
      status = "due_soon";
    }

    const overdueHours = Math.max(0, (nowMs - nextDueAtMs) / (3600 * 1000));
    const priorityScore =
      (!lastWasClean ? 100 : 0) +
      mistakeCount * 25 +
      (isWeakTopic ? 30 : 0) +
      Math.min(40, Math.round(overdueHours)) -
      (isMastered ? 100 : 0);

    let reason = "Mastered — scheduled for long-term retention.";
    if (!lastWasClean) {
      reason = "Recent mistake — review now to strengthen recall.";
    } else if (isDue && isWeakTopic) {
      reason = `Due for review (${topic} is at ${topicAcc}% accuracy).`;
    } else if (isDue) {
      reason = "Scheduled spaced repetition check-in is due.";
    } else if (!isMastered) {
      reason = `Next review scheduled in ${Math.max(1, Math.round((nextDueAtMs - nowMs) / (3600 * 1000)))}h.`;
    }

    allItems.push({
      challengeId,
      lessonId: cat?.lessonId ?? latest.lessonId,
      unitTitle: cat?.unitTitle ?? topic,
      lessonTitle: cat?.lessonTitle ?? `Lesson ${latest.lessonId}`,
      topic,
      question: cat?.question ?? `Question #${challengeId}`,
      status,
      intervalHours,
      nextDueAtMs,
      isDue: isDue && !isMastered,
      mistakeCount,
      cleanStreak,
      priorityScore,
      reason,
    });
  }

  const dueItems = allItems
    .filter((item) => item.isDue)
    .sort((a, b) => b.priorityScore - a.priorityScore);
  const masteredItems = allItems.filter((item) => item.status === "mastered");

  return {
    dueCount: dueItems.length,
    masteredCount: masteredItems.length,
    trackedCount: allItems.length,
    dueItems,
    allItems: allItems.sort((a, b) => b.priorityScore - a.priorityScore),
    dueChallengeIds: dueItems.map((i) => i.challengeId),
    masteredChallengeIds: masteredItems.map((i) => i.challengeId),
    weakTopics,
  };
}

/**
 * Generates an explainable Personalized Learning Path integrating curriculum
 * progression, observed weak topics, Smart Vocabulary Revision queue, and
 * non-cold-start v1.2.0 progress context without ever blocking lesson completion.
 */
export function buildPersonalizedLearningPath(params: {
  units: CurriculumUnitSummary[];
  pastSessions: AdaptiveSessionSummary[];
  revision: SpacedRevisionSummary;
  activeLessonId?: number | null;
}): PersonalizedPathRecommendation {
  const { units, pastSessions, revision, activeLessonId } = params;
  const sortedUnits = [...units].sort((a, b) => a.order - b.order);

  // Locate next uncompleted curriculum lesson (never blocked!)
  let nextUncompleted: { id: number; title: string; unitTitle: string } | null = null;
  let firstLesson: { id: number; title: string; unitTitle: string } | null = null;
  for (const u of sortedUnits) {
    const sortedLessons = [...u.lessons].sort((a, b) => a.order - b.order);
    for (const l of sortedLessons) {
      if (!firstLesson) {
        firstLesson = { id: l.id, title: l.title, unitTitle: u.title };
      }
      if (!nextUncompleted && !l.completed) {
        nextUncompleted = { id: l.id, title: l.title, unitTitle: u.title };
      }
    }
  }
  if (!nextUncompleted && activeLessonId) {
    for (const u of sortedUnits) {
      const match = u.lessons.find((l) => l.id === activeLessonId);
      if (match) {
        nextUncompleted = { id: match.id, title: match.title, unitTitle: u.title };
        break;
      }
    }
  }

  const initialDiff = computeInitialDifficulty(pastSessions);
  const weakTopics = revision.weakTopics;
  const weakestTopic =
    weakTopics.length > 0
      ? { topic: weakTopics[0].topic, accuracy: weakTopics[0].accuracy }
      : null;
  const strongestTopic =
    weakTopics.length > 0
      ? {
          topic: weakTopics[weakTopics.length - 1].topic,
          accuracy: weakTopics[weakTopics.length - 1].accuracy,
        }
      : null;

  // Cold-start new learner -> safe onboarding path
  if (pastSessions.length === 0) {
    const target = nextUncompleted || firstLesson;
    return {
      primaryActionType: "START_FIRST_LESSON",
      title: target ? `Start: ${target.unitTitle} — ${target.title}` : "Start Your First Spanish Lesson",
      description: "Begin with foundational vocabulary at Easy starting difficulty.",
      reason: "New learner profile detected. Complete your first lesson so Lingo can adapt question difficulty and schedule vocabulary reviews.",
      targetLessonId: target?.id ?? null,
      targetHref: target ? `/lesson/${target.id}` : "/lesson",
      ctaLabel: "Start First Lesson",
      secondaryHref: null,
      secondaryLabel: null,
      startingDifficulty: "Easy",
      dueRevisionCount: 0,
      weakestTopic: null,
      strongestTopic: null,
      nextCurriculumLesson: nextUncompleted,
    };
  }

  // Weak topic or high-urgency revision due -> recommend Smart Revision while preserving Next Lesson link!
  const topDue = revision.dueItems[0] || null;
  const hasWeakTopic = weakestTopic !== null && weakestTopic.accuracy < 70;
  if (topDue && (hasWeakTopic || revision.dueCount >= 2 || topDue.mistakeCount > 0)) {
    const continueHref = nextUncompleted ? `/lesson/${nextUncompleted.id}` : null;
    return {
      primaryActionType: "SMART_REVISION",
      title: `Smart Review: ${topDue.topic} (${topDue.lessonTitle})`,
      description: `${revision.dueCount} vocabulary ${revision.dueCount === 1 ? "item is" : "items are"} ready for spaced repetition review.`,
      reason: hasWeakTopic && weakestTopic
        ? `${weakestTopic.topic} is currently at ${weakestTopic.accuracy}% first-attempt accuracy. Quick spaced review strengthens weak words before moving ahead.`
        : `${revision.dueCount} previously missed or due vocabulary items are scheduled for refresh now.`,
      targetLessonId: topDue.lessonId,
      targetHref: `/lesson/${topDue.lessonId}?revision=1`,
      ctaLabel: "Start Smart Review",
      secondaryHref: continueHref && continueHref !== `/lesson/${topDue.lessonId}` ? continueHref : null,
      secondaryLabel:
        continueHref && continueHref !== `/lesson/${topDue.lessonId}` && nextUncompleted
          ? `Continue ${nextUncompleted.title}`
          : null,
      startingDifficulty: initialDiff.difficulty,
      dueRevisionCount: revision.dueCount,
      weakestTopic,
      strongestTopic,
      nextCurriculumLesson: nextUncompleted,
    };
  }

  if (hasWeakTopic && weakestTopic) {
    const weakUnit = sortedUnits.find(
      (u) => normalizeSpanishTopic(u.title) === weakestTopic.topic
    );
    const weakLesson = weakUnit?.lessons?.[0] ?? null;
    if (weakLesson) {
      return {
        primaryActionType: "WEAK_TOPIC_PRACTICE",
        title: `Strengthen ${weakestTopic.topic} — ${weakLesson.title}`,
        description: "Focused practice to lift topic accuracy above 70%.",
        reason: `Your observed accuracy in ${weakestTopic.topic} is ${weakestTopic.accuracy}%. Practicing this unit at ${initialDiff.difficulty} pace will stabilize recall.`,
        targetLessonId: weakLesson.id,
        targetHref: `/lesson/${weakLesson.id}`,
        ctaLabel: `Practice ${weakestTopic.topic}`,
        secondaryHref:
          nextUncompleted && nextUncompleted.id !== weakLesson.id
            ? `/lesson/${nextUncompleted.id}`
            : null,
        secondaryLabel:
          nextUncompleted && nextUncompleted.id !== weakLesson.id
            ? `Continue ${nextUncompleted.title}`
            : null,
        startingDifficulty: initialDiff.difficulty,
        dueRevisionCount: revision.dueCount,
        weakestTopic,
        strongestTopic,
        nextCurriculumLesson: nextUncompleted,
      };
    }
  }

  if (nextUncompleted) {
    return {
      primaryActionType: "CONTINUE_CURRICULUM",
      title: `Next Lesson: ${nextUncompleted.unitTitle} — ${nextUncompleted.title}`,
      description: `Continue curriculum progression starting at ${initialDiff.difficulty} difficulty.`,
      reason: initialDiff.reason,
      targetLessonId: nextUncompleted.id,
      targetHref: `/lesson/${nextUncompleted.id}`,
      ctaLabel: `Continue ${nextUncompleted.title}`,
      secondaryHref: topDue ? `/lesson/${topDue.lessonId}?revision=1` : null,
      secondaryLabel: topDue ? `Quick Review (${revision.dueCount} due)` : null,
      startingDifficulty: initialDiff.difficulty,
      dueRevisionCount: revision.dueCount,
      weakestTopic,
      strongestTopic,
      nextCurriculumLesson: nextUncompleted,
    };
  }

  const practiceTarget = topDue
    ? { lessonId: topDue.lessonId, label: `${topDue.topic} — ${topDue.lessonTitle}`, isRev: true }
    : firstLesson
    ? { lessonId: firstLesson.id, label: `${firstLesson.unitTitle} — ${firstLesson.title}`, isRev: false }
    : null;

  return {
    primaryActionType: "MASTERY_PRACTICE",
    title: practiceTarget ? `Keep Sharp: ${practiceTarget.label}` : "All Spanish Lessons Completed!",
    description: "You have completed the available lessons — keep recall fresh with adaptive practice.",
    reason:
      revision.dueCount > 0
        ? `${revision.dueCount} vocabulary items are ready for spaced review.`
        : `${revision.masteredCount} vocabulary items mastered with steady recall.`,
    targetLessonId: practiceTarget?.lessonId ?? null,
    targetHref: practiceTarget
      ? `/lesson/${practiceTarget.lessonId}${practiceTarget.isRev ? "?revision=1" : ""}`
      : "/learn",
    ctaLabel: revision.dueCount > 0 ? "Start Smart Review" : "Practice Spanish",
    secondaryHref: "/intelligence",
    secondaryLabel: "View Progress",
    startingDifficulty: initialDiff.difficulty,
    dueRevisionCount: revision.dueCount,
    weakestTopic,
    strongestTopic,
    nextCurriculumLesson: null,
  };
}
