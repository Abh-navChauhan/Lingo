import { redirect } from "next/navigation";
import { Zap } from "lucide-react";

import {
  getUserProgress,
  getUserSubscription,
  getUserEarnedPremium,
  getUserLearningSessions,
} from "@/db/queries";
import { evaluateMeritPremiumFromSessions } from "@/lib/merit-premium";

import { Items } from "./items";

const ShopPage = async () => {
  const [userProgress, userSubscription, earnedPremium, sessions] =
    await Promise.all([
      getUserProgress(),
      getUserSubscription(),
      getUserEarnedPremium(),
      getUserLearningSessions(),
    ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  const isPro = !!userSubscription?.isActive;
  const meritEvaluation = evaluateMeritPremiumFromSessions(sessions);

  return (
    <div className="max-w-[760px] mx-auto space-y-8 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-black/65">Merit rewards</p>
          <h1 className="font-serif text-[36px] sm:text-[44px] font-normal text-[#163829] tracking-[-0.015em] leading-[1.08]">
            Earn your Premium
          </h1>
          <p className="text-sm text-black/70 max-w-lg">
            No credit card required. Unlock your Merit Pass through steady accuracy and consistency.
          </p>
        </div>

        <div className="flex items-center gap-x-2">
          <span className="inline-flex items-center gap-x-1.5 rounded-full bg-[#EFE3CE] border border-[#163829]/20 px-3 py-1.5 text-xs font-bold text-black">
            <Zap className="h-3.5 w-3.5 text-[#163829]" />
            {userProgress.points} XP
          </span>
        </div>
      </header>

      <Items
        hearts={userProgress.hearts}
        points={userProgress.points}
        hasActiveSubscription={isPro}
        hasLegacyUnverifiedRow={!!userSubscription?.hasLegacyUnverifiedRow}
        earnedPremium={earnedPremium}
        meritEvaluation={meritEvaluation}
      />
    </div>
  );
};

export default ShopPage;
