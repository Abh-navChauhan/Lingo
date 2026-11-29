"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import db from "@/db/drizzle";
import { userEarnedPremium } from "@/db/schema";
import { getUserEarnedPremium, getUserLearningSessions } from "@/db/queries";
import { evaluateMeritPremiumFromSessions } from "@/lib/merit-premium";

export const claimEarnedPremium = async () => {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const [current, sessions] = await Promise.all([
    getUserEarnedPremium(),
    getUserLearningSessions(),
  ]);

  const meritEval = evaluateMeritPremiumFromSessions(sessions);

  if (!current || !meritEval.isEligible) {
    return { error: "not_eligible", details: meritEval.explanation };
  }

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + meritEval.durationDays * 24 * 60 * 60 * 1000
  );

  await db
    .update(userEarnedPremium)
    .set({
      isEligible: true,
      tier: meritEval.tier,
      progressPercentage: meritEval.progressPercentage,
      unlockedReason: meritEval.explanation,
      unlockedAt: now,
      expiresAt,
    })
    .where(eq(userEarnedPremium.userId, userId));

  revalidatePath("/shop");
  revalidatePath("/learn");
  revalidatePath("/quests");
  revalidatePath("/leaderboard");
  revalidatePath("/intelligence");

  return { success: true, expiresAt };
};
