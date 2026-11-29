"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { and, desc, eq, lt } from "drizzle-orm";

import db from "@/db/drizzle";
import {
  challengeProgress,
  userLearningSessions,
  userQuestionAttempts,
  userEarnedPremium,
  lessons,
} from "@/db/schema";
import {
  buildSessionMLPayload,
  type QuestionAttemptInput,
} from "@/lib/ml-features";
import { evaluateSessionWithML } from "@/lib/ml-client";
import { evaluateMeritPremiumFromSessions } from "@/lib/merit-premium";

export type RecordSessionParams = {
  sessionKey?: string;
  lessonId: number;
  totalChallenges: number;
  attemptedChallenges?: number;
  correctChallenges: number;
  attempts: number;
  avgResponseTime: number; // in seconds
  questionAttempts?: QuestionAttemptInput[];
};

function safeJsonParse<T>(raw?: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const recordLearningSession = async ({
  sessionKey,
  lessonId,
  totalChallenges,
  attemptedChallenges,
  correctChallenges,
  attempts,
  avgResponseTime,
  questionAttempts,
}: RecordSessionParams) => {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  // 1. Idempotency guard: prevent duplicate session & question-attempt writes on retries
  if (sessionKey) {
    const existing = await db.query.userLearningSessions.findFirst({
      where: and(
        eq(userLearningSessions.userId, userId),
        eq(userLearningSessions.sessionKey, sessionKey)
      ),
    });

    if (existing) {
      const probs = safeJsonParse<Record<string, number>>(existing.probabilitiesJson);
      const imputed = safeJsonParse<string[]>(existing.imputedFeaturesJson) ?? [];
      const unknownCats = safeJsonParse<string[]>(existing.unknownCategoriesJson) ?? [];
      const clusterProf = safeJsonParse<Record<string, unknown>>(existing.clusterProfileJson);

      const featureSnap = safeJsonParse<{
        observed_telemetry?: {
          completed_sessions_count?: number;
          session_attempted_challenges?: number;
          session_question_coverage?: number;
          lesson_completion_rate?: number;
        };
      }>(existing.featureSnapshotJson);
      const completedSessionsCount =
        featureSnap?.observed_telemetry?.completed_sessions_count ?? (existing.isColdStart ? 1 : 0);
      const hasImputedClustering = imputed.some((f) =>
        [
          "previous_accuracy",
          "topic_accuracy",
          "num_attempts",
          "avg_response_time",
          "completion_rate",
          "learning_consistency",
          "recent_improvement",
        ].includes(f)
      );

      return {
        success: true,
        duplicatePrevented: true,
        sessionId: existing.id,
        mlServiceStatus: existing.predictedMastery ? ("connected" as const) : ("unavailable" as const),
        mlError: null,
        accuracyPct: existing.accuracy,
        lessonCompletionPct: existing.completionRate,
        sessionCoveragePct:
          featureSnap?.observed_telemetry?.session_question_coverage !== undefined
            ? Math.round(featureSnap.observed_telemetry.session_question_coverage * 100)
            : existing.completionRate,
        sessionAttemptedChallenges:
          featureSnap?.observed_telemetry?.session_attempted_challenges ?? existing.totalChallenges,
        completedSessionsCount,
        topic: existing.topic,
        isColdStart: existing.isColdStart,
        predictionPathway: existing.predictionPathway || (existing.predictedMastery ? "trained_model" : "rule_based_fallback"),
        predictedMastery: existing.predictedMastery,
        confidence: existing.confidence,
        probabilities: probs,
        classProbabilities: probs,
        clusterId: existing.clusterId,
        clusterLabel: existing.clusterLabel,
        studentClusterVisible: Boolean(
          !existing.isColdStart && !hasImputedClustering && completedSessionsCount >= 3
        ),
        clusterDescription: (clusterProf?.description as string) || null,
        clusterProfile: clusterProf,
        modelUsed: existing.modelUsed,
        modelVersion: existing.modelVersion,
        selectionCriterion: existing.selectionCriterion,
        imputedFeatures: imputed,
        unknownCategories: unknownCats,
        predictionTimestamp: existing.predictionTimestamp?.toISOString() ?? null,
        featureContributions: [],
        recommendations: existing.recommendationAction
          ? {
              recommended_action: existing.recommendationAction,
              rationale: existing.recommendationRationale || "",
            }
          : null,
        premiumEligibility: null,
        activePremium: false,
      };
    }
  }

  // 2. Retrieve lesson + unit + persisted challenge progress for overall lesson completion
  const lessonData = await db.query.lessons.findFirst({
    where: eq(lessons.id, lessonId),
    with: {
      unit: true,
      challenges: {
        with: {
          challengeProgress: {
            where: eq(challengeProgress.userId, userId),
          },
        },
      },
    },
  });

  const rawTopicName = lessonData?.unit?.title || lessonData?.title || "Spanish Basics";
  const actualLessonTotal =
    lessonData?.challenges && lessonData.challenges.length > 0
      ? lessonData.challenges.length
      : totalChallenges;
  const persistedCompletedChallenges =
    lessonData?.challenges && lessonData.challenges.length > 0
      ? lessonData.challenges.filter(
          (ch) => ch.challengeProgress && ch.challengeProgress.some((cp) => cp.completed)
        ).length
      : undefined;
  const predictionTimestamp = new Date();

  // 3. Fetch only earlier completed sessions for THIS student strictly before predictionTimestamp
  const pastSessions = await db.query.userLearningSessions.findMany({
    where: and(
      eq(userLearningSessions.userId, userId),
      eq(userLearningSessions.status, "completed"),
      lt(userLearningSessions.completedAt, predictionTimestamp)
    ),
    orderBy: [desc(userLearningSessions.completedAt)],
    limit: 50,
  });

  // 4. Compute canonical 9-feature ML payload + cleanly separated observed telemetry
  const engineered = buildSessionMLPayload(
    {
      userId,
      rawTopicName,
      totalChallenges: actualLessonTotal,
      attemptedChallenges,
      lessonCompletedChallenges: persistedCompletedChallenges,
      correctChallenges,
      attempts,
      avgResponseTime,
      questionAttempts,
      predictionTimestamp,
    },
    pastSessions
  );
  const {
    accuracyPct,
    lessonCompletionPct,
    sessionCoveragePct,
    sessionFirstTryCorrect,
    sessionAttemptedChallenges,
    avgResponseTimeMs,
    hintsUsedTotal,
    payload,
  } = engineered;

  const featureSnapshotToPersist = {
    ...payload,
    observed_telemetry: payload.observed_metrics,
  };

  const storedAvgSec =
    payload.avg_response_time !== null
      ? Math.max(1, Math.round(payload.avg_response_time))
      : Math.max(1, Math.round(avgResponseTime || 15));

  // 5. Call the handwritten Python SML microservice
  const mlResult = await evaluateSessionWithML(
    payload as unknown as Record<string, unknown>
  );

  if (!mlResult.ok) {
    // Backend unavailable: store factual quiz telemetry + question attempts without fabricating ML outputs
    const [insertedSession] = await db
      .insert(userLearningSessions)
      .values({
        userId,
        sessionKey: sessionKey ?? null,
        lessonId,
        dataSource: "real_student",
        topic: payload.topic,
        status: "completed",
        accuracy: accuracyPct,
        completionRate: lessonCompletionPct,
        totalChallenges: actualLessonTotal,
        correctChallenges: sessionFirstTryCorrect,
        attempts: payload.num_attempts,
        avgResponseTime: storedAvgSec,
        avgResponseTimeMs,
        hintsUsed: hintsUsedTotal,
        predictedMastery: null,
        confidence: null,
        clusterId: null,
        clusterLabel: null,
        clusterProfileJson: null,
        modelUsed: null,
        modelVersion: null,
        selectionCriterion: null,
        predictionPathway: "rule_based_fallback",
        probabilitiesJson: null,
        imputedFeaturesJson: JSON.stringify(engineered.missingHistoricalFeatures),
        unknownCategoriesJson: JSON.stringify([]),
        featureSnapshotJson: JSON.stringify(featureSnapshotToPersist),
        recommendationAction: null,
        recommendationRationale: null,
        isColdStart: payload.is_cold_start,
        predictionTimestamp,
        completedAt: predictionTimestamp,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedSession && questionAttempts && questionAttempts.length > 0) {
      await db
        .insert(userQuestionAttempts)
        .values(
          questionAttempts.map((qa) => ({
            userId,
            sessionId: insertedSession.id,
            lessonId,
            challengeId: qa.challengeId,
            topic: payload.topic,
            submittedAnswer: qa.submittedAnswer,
            isCorrect: qa.isCorrect,
            responseTimeMs: Math.max(1, Math.round(qa.responseTimeMs)),
            attemptNumber: Math.max(1, Math.round(qa.attemptNumber)),
            hintsUsed: Math.max(0, Math.round(qa.hintsUsed ?? 0)),
            answeredAt: qa.answeredAt ? new Date(qa.answeredAt) : predictionTimestamp,
          }))
        )
        .onConflictDoNothing();
    }

    revalidatePath("/learn");
    revalidatePath("/intelligence");

    return {
      success: true,
      duplicatePrevented: false,
      sessionId: insertedSession?.id ?? null,
      mlServiceStatus: "unavailable" as const,
      mlError: mlResult.error,
      accuracyPct,
      lessonCompletionPct,
      sessionCoveragePct,
      sessionAttemptedChallenges,
      completedSessionsCount: pastSessions.length + 1,
      topic: payload.topic,
      isColdStart: payload.is_cold_start,
      studentClusterVisible: false,
      predictionPathway: "rule_based_fallback" as const,
      predictedMastery: null,
      confidence: null,
      probabilities: null,
      classProbabilities: null,
      clusterId: null,
      clusterLabel: null,
      clusterDescription: null,
      clusterProfile: null,
      modelUsed: null,
      modelVersion: null,
      selectionCriterion: null,
      imputedFeatures: engineered.missingHistoricalFeatures,
      unknownCategories: [],
      predictionTimestamp: predictionTimestamp.toISOString(),
      featureContributions: [],
      recommendations: null,
      premiumEligibility: null,
      activePremium: false,
    };
  }

  const { prediction, recommendations } = mlResult.data;
  const predictedMastery = prediction.predicted_mastery;
  const confidence = Math.round(prediction.confidence * 100);
  const clusterLabel = prediction.cluster_name;
  const classProbs = prediction.class_probabilities ?? prediction.probabilities;
  const completedSessionsCount = pastSessions.length + 1;

  // 6. Persist real student session + live ML outputs + feature snapshot into PostgreSQL
  const [insertedSession] = await db
    .insert(userLearningSessions)
    .values({
      userId,
      sessionKey: sessionKey ?? null,
      lessonId,
      dataSource: "real_student",
      topic: payload.topic,
      status: "completed",
      accuracy: accuracyPct,
      completionRate: lessonCompletionPct,
      totalChallenges: actualLessonTotal,
      correctChallenges: sessionFirstTryCorrect,
      attempts: payload.num_attempts,
      avgResponseTime: storedAvgSec,
      avgResponseTimeMs,
      hintsUsed: hintsUsedTotal,
      predictedMastery,
      confidence,
      clusterId: prediction.cluster_id,
      clusterLabel,
      clusterProfileJson: prediction.cluster_profile
        ? JSON.stringify(prediction.cluster_profile)
        : null,
      modelUsed: prediction.model_used,
      modelVersion: prediction.model_version,
      selectionCriterion: prediction.selection_criterion,
      predictionPathway: prediction.prediction_pathway,
      probabilitiesJson: JSON.stringify(classProbs),
      imputedFeaturesJson: JSON.stringify(prediction.imputed_features ?? []),
      unknownCategoriesJson: JSON.stringify(prediction.unknown_categories ?? []),
      featureSnapshotJson: JSON.stringify(featureSnapshotToPersist),
      recommendationAction: recommendations.recommended_action,
      recommendationRationale: recommendations.rationale,
      isColdStart: prediction.is_cold_start,
      predictionTimestamp: new Date(prediction.prediction_timestamp || predictionTimestamp),
      completedAt: predictionTimestamp,
    })
    .onConflictDoNothing()
    .returning();

  // 7. Persist granular question-level attempts (idempotent per sessionId+challengeId+attemptNumber)
  if (insertedSession && questionAttempts && questionAttempts.length > 0) {
    await db
      .insert(userQuestionAttempts)
      .values(
        questionAttempts.map((qa) => ({
          userId,
          sessionId: insertedSession.id,
          lessonId,
          challengeId: qa.challengeId,
          topic: payload.topic,
          submittedAnswer: qa.submittedAnswer,
          isCorrect: qa.isCorrect,
          responseTimeMs: Math.max(1, Math.round(qa.responseTimeMs)),
          attemptNumber: Math.max(1, Math.round(qa.attemptNumber)),
          hintsUsed: Math.max(0, Math.round(qa.hintsUsed ?? 0)),
          answeredAt: qa.answeredAt ? new Date(qa.answeredAt) : predictionTimestamp,
        }))
      )
      .onConflictDoNothing();
  }

  // 8. Evaluate centralized merit-based Earned Premium strictly from genuine observed sessions
  // IMPORTANT: Never auto-activate unearned or cold-start entitlements; user explicitly claims when eligible.
  const allRealSessionsForMerit = [
    ...pastSessions,
    {
      status: "completed",
      dataSource: "real_student",
      accuracy: accuracyPct,
      isColdStart: prediction.is_cold_start,
      completedAt: predictionTimestamp,
      featureSnapshotJson: JSON.stringify(featureSnapshotToPersist),
    },
  ];
  const meritEval = evaluateMeritPremiumFromSessions(
    allRealSessionsForMerit,
    predictionTimestamp.getTime()
  );

  const existingPremium = await db.query.userEarnedPremium.findFirst({
    where: eq(userEarnedPremium.userId, userId),
  });

  // Preserve previously activated active expiry only if currently eligible; never auto-grant expiresAt here
  const unlockedAt = existingPremium?.unlockedAt ?? null;
  const expiresAt = existingPremium?.expiresAt ?? null;

  if (existingPremium) {
    await db
      .update(userEarnedPremium)
      .set({
        isEligible: meritEval.isEligible,
        tier: meritEval.isEligible ? meritEval.tier : "FOUNDATION_FREE",
        predictedMastery,
        masteryConfidence: confidence,
        clusterLabel,
        unlockedAt,
        expiresAt,
        unlockedReason: meritEval.explanation,
        progressPercentage: meritEval.progressPercentage,
      })
      .where(eq(userEarnedPremium.userId, userId));
  } else {
    await db.insert(userEarnedPremium).values({
      userId,
      isEligible: meritEval.isEligible,
      tier: meritEval.isEligible ? meritEval.tier : "FOUNDATION_FREE",
      predictedMastery,
      masteryConfidence: confidence,
      clusterLabel,
      unlockedAt: null,
      expiresAt: null,
      unlockedReason: meritEval.explanation,
      progressPercentage: meritEval.progressPercentage,
    });
  }

  revalidatePath("/learn");
  revalidatePath("/shop");
  revalidatePath("/intelligence");
  revalidatePath("/admin/analytics");

  const activePremium = Boolean(
    meritEval.isEligible && expiresAt && expiresAt.getTime() > Date.now()
  );

  return {
    success: true,
    duplicatePrevented: false,
    sessionId: insertedSession?.id ?? null,
    mlServiceStatus: "connected" as const,
    mlError: null,
    accuracyPct,
    lessonCompletionPct,
    sessionCoveragePct,
    sessionAttemptedChallenges,
    completedSessionsCount,
    topic: payload.topic,
    isColdStart: prediction.is_cold_start,
    coldStartNote: prediction.cold_start_note,
    predictionPathway: prediction.prediction_pathway,
    predictedMastery,
    confidence,
    probabilities: classProbs,
    classProbabilities: classProbs,
    clusterId: prediction.cluster_id,
    clusterLabel,
    studentClusterVisible: Boolean(prediction.student_cluster_visible),
    clusterDescription: prediction.cluster_description,
    clusterProfile: prediction.cluster_profile ?? null,
    modelUsed: prediction.model_used,
    modelVersion: prediction.model_version,
    selectionCriterion: prediction.selection_criterion,
    imputedFeatures: prediction.imputed_features ?? [],
    unknownCategories: prediction.unknown_categories ?? [],
    predictionTimestamp: prediction.prediction_timestamp,
    featureContributions: prediction.feature_contributions,
    recommendations,
    premiumEligibility: {
      is_eligible: meritEval.isEligible,
      tier: meritEval.tier,
      duration_days: meritEval.durationDays,
      progress_percentage: meritEval.progressPercentage,
      unlocked_at: unlockedAt?.toISOString() ?? null,
      expires_at: expiresAt?.toISOString() ?? null,
      benefits: mlResult.data.premium_eligibility.benefits,
      explanation: meritEval.explanation,
      criteria: meritEval.criteria,
    },
    activePremium,
  };
};
