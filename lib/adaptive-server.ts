import { cache } from "react";

import {
  getUnits,
  getUserLearningSessions,
  getUserQuestionAttempts,
} from "@/db/queries";
import {
  buildPersonalizedLearningPath,
  buildSpacedRevisionSchedule,
  computeInitialDifficulty,
  type AdaptiveAttemptHistory,
  type AdaptiveSessionSummary,
  type CurriculumUnitSummary,
} from "@/lib/adaptive-engine";
import { countDistinctUtcDaysInWindow } from "@/lib/ml-features";

/**
 * Loads cached PostgreSQL learner history and computes deterministic Phase 3
 * adaptive difficulty, spaced revision schedule, and personalized learning path.
 */
export const loadAdaptiveLearnerContext = cache(async (activeLessonId?: number | null) => {
  const [units, sessions, attempts] = await Promise.all([
    getUnits(),
    getUserLearningSessions(),
    getUserQuestionAttempts(),
  ]);

  const curriculumUnits: CurriculumUnitSummary[] = units.map((unit) => ({
    id: unit.id,
    title: unit.title,
    description: unit.description,
    order: unit.order,
    lessons: unit.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      order: lesson.order,
      completed: lesson.completed,
      challenges: lesson.challenges.map((challenge) => ({
        id: challenge.id,
        lessonId: challenge.lessonId,
        type: challenge.type,
        question: challenge.question,
        order: challenge.order,
        completed:
          Boolean(challenge.challengeProgress?.length) &&
          challenge.challengeProgress.every((progress) => progress.completed),
      })),
    })),
  }));

  const sessionSummaries: AdaptiveSessionSummary[] = sessions.map((session) => ({
    id: session.id,
    topic: session.topic,
    accuracy: session.accuracy,
    avgResponseTime: session.avgResponseTime,
    avgResponseTimeMs: session.avgResponseTimeMs,
    predictedMastery: session.predictedMastery,
    isColdStart: session.isColdStart,
    completedAt: session.completedAt,
  }));

  const attemptHistory: AdaptiveAttemptHistory[] = attempts.map((attempt) => ({
    challengeId: attempt.challengeId,
    lessonId: attempt.lessonId,
    topic: attempt.topic,
    isCorrect: attempt.isCorrect,
    responseTimeMs: attempt.responseTimeMs,
    attemptNumber: attempt.attemptNumber,
    answeredAt: attempt.answeredAt,
  }));

  const initialDifficulty = computeInitialDifficulty(sessionSummaries, attemptHistory);
  const revision = buildSpacedRevisionSchedule(
    attemptHistory,
    curriculumUnits,
    sessionSummaries
  );
  const learningPath = buildPersonalizedLearningPath({
    units: curriculumUnits,
    pastSessions: sessionSummaries,
    revision,
    activeLessonId: activeLessonId ?? null,
  });

  const activeDays7d = countDistinctUtcDaysInWindow(
    sessionSummaries.map((session) => session.completedAt),
    new Date(),
    7
  );

  return {
    initialDifficulty,
    revision,
    learningPath,
    sessionsCount: sessionSummaries.length,
    attemptsCount: attemptHistory.length,
    activeDays7d,
  };
});
