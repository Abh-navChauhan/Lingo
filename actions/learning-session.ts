"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";

import db from "@/db/drizzle";
import { userLearningSessions, userEarnedPremium, lessons } from "@/db/schema";
import { buildSessionMLPayload } from "@/lib/ml-features";
import { evaluateSessionWithML } from "@/lib/ml-client";

type RecordSessionParams = {
  lessonId: number;
  totalChallenges: number;
  correctChallenges: number;
  attempts: number;
  avgResponseTime: number; // in seconds
};

export const recordLearningSession = async ({
  lessonId,
  totalChallenges,
  correctChallenges,
  attempts,
  avgResponseTime,
}: RecordSessionParams) => {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  // Retrieve lesson + unit context to determine Spanish curriculum topic
  const lessonData = await db.query.lessons.findFirst({
    where: eq(lessons.id, lessonId),
    with: {
      unit: true,
    },
  });

  const rawTopicName = lessonData?.unit?.title || lessonData?.title || "Spanish Basics";

  // Fetch actual historical student sessions from PostgreSQL (never fabricated)
  const pastSessions = await db.query.userLearningSessions.findMany({
    where: eq(userLearningSessions.userId, userId),
    orderBy: [desc(userLearningSessions.completedAt)],
    limit: 25,
  });

  const { accuracyPct, payload } = buildSessionMLPayload(
    {
      userId,
      rawTopicName,
      totalChallenges,
      correctChallenges,
      attempts,
      avgResponseTime,
    },
    pastSessions
  );

  // Call the real handwritten Python SML microservice
  const mlResult = await evaluateSessionWithML(
    payload as unknown as Record<string, unknown>
  );

  if (!mlResult.ok) {
    // Rule 5 & 10: Never fabricate ML predictions when the backend is unavailable.
    // Still persist raw factual quiz telemetry so no real student data is lost.
    await db.insert(userLearningSessions).values({
      userId,
      lessonId,
      dataSource: "real_student",
      topic: payload.topic,
      accuracy: accuracyPct,
      totalChallenges,
      correctChallenges,
      attempts: payload.num_attempts,
      avgResponseTime: Math.round(payload.avg_response_time),
      predictedMastery: null,
      confidence: null,
      clusterLabel: null,
      modelUsed: null,
      probabilitiesJson: null,
      recommendationAction: null,
      recommendationRationale: null,
      isColdStart: payload.is_cold_start,
    });

    revalidatePath("/learn");
    revalidatePath("/intelligence");

    return {
      success: true,
      mlServiceStatus: "unavailable" as const,
      mlError: mlResult.error,
      accuracyPct,
      topic: payload.topic,
      isColdStart: payload.is_cold_start,
      predictedMastery: null,
      confidence: null,
      probabilities: null,
      clusterLabel: null,
      clusterDescription: null,
      modelUsed: null,
      featureContributions: [],
      recommendations: null,
      premiumEligibility: null,
      activePremium: false,
    };
  }

  const { prediction, recommendations, premium_eligibility: premiumInfo } = mlResult.data;
  const predictedMastery = prediction.predicted_mastery;
  const confidence = Math.round(prediction.confidence * 100);
  const clusterLabel = prediction.cluster_name;

  // 1. Persist real student session + live ML outputs into PostgreSQL
  await db.insert(userLearningSessions).values({
    userId,
    lessonId,
    dataSource: "real_student",
    topic: payload.topic,
    accuracy: accuracyPct,
    totalChallenges,
    correctChallenges,
    attempts: payload.num_attempts,
    avgResponseTime: Math.round(payload.avg_response_time),
    predictedMastery,
    confidence,
    clusterLabel,
    modelUsed: prediction.model_used,
    probabilitiesJson: JSON.stringify(prediction.probabilities),
    recommendationAction: recommendations.recommended_action,
    recommendationRationale: recommendations.rationale,
    isColdStart: payload.is_cold_start,
  });

  // 2. Persist merit-based Earned Premium status
  const existingPremium = await db.query.userEarnedPremium.findFirst({
    where: eq(userEarnedPremium.userId, userId),
  });

  let unlockedAt = existingPremium?.unlockedAt ?? null;
  let expiresAt = existingPremium?.expiresAt ?? null;

  if (premiumInfo.is_eligible && (!expiresAt || expiresAt.getTime() < Date.now())) {
    unlockedAt = new Date();
    expiresAt = new Date(
      Date.now() + (premiumInfo.duration_days || 3) * 24 * 60 * 60 * 1000
    );
  }

  if (existingPremium) {
    await db
      .update(userEarnedPremium)
      .set({
        isEligible: premiumInfo.is_eligible,
        tier: premiumInfo.tier,
        predictedMastery,
        masteryConfidence: confidence,
        clusterLabel,
        unlockedAt,
        expiresAt,
        unlockedReason: premiumInfo.explanation,
        progressPercentage: premiumInfo.progress_percentage,
      })
      .where(eq(userEarnedPremium.userId, userId));
  } else {
    await db.insert(userEarnedPremium).values({
      userId,
      isEligible: premiumInfo.is_eligible,
      tier: premiumInfo.tier,
      predictedMastery,
      masteryConfidence: confidence,
      clusterLabel,
      unlockedAt,
      expiresAt,
      unlockedReason: premiumInfo.explanation,
      progressPercentage: premiumInfo.progress_percentage,
    });
  }

  revalidatePath("/learn");
  revalidatePath("/shop");
  revalidatePath("/intelligence");
  revalidatePath("/admin/analytics");

  return {
    success: true,
    mlServiceStatus: "connected" as const,
    mlError: null,
    accuracyPct,
    topic: payload.topic,
    isColdStart: payload.is_cold_start,
    predictedMastery,
    confidence,
    probabilities: prediction.probabilities,
    clusterLabel,
    clusterDescription: prediction.cluster_description,
    modelUsed: prediction.model_used,
    featureContributions: prediction.feature_contributions,
    recommendations,
    premiumEligibility: premiumInfo,
    activePremium: Boolean(expiresAt && expiresAt.getTime() > Date.now()),
  };
};
