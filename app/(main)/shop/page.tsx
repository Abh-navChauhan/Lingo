import Image from "next/image";
import { redirect } from "next/navigation";

import { FeedWrapper } from "@/components/feed-wrapper";
import { UserProgress } from "@/components/user-progress";
import { StickyWrapper } from "@/components/sticky-wrapper";
import {
  getUserProgress,
  getUserSubscription,
  getUserEarnedPremium,
  getUserLearningSessions,
} from "@/db/queries";
import { evaluateMeritPremiumFromSessions } from "@/lib/merit-premium";

import { Items } from "./items";
import { Quests } from "@/components/quests";

const ShopPage = async () => {
  const userProgressData = getUserProgress();
  const userSubscriptionData = getUserSubscription();
  const userEarnedPremiumData = getUserEarnedPremium();
  const sessionsData = getUserLearningSessions();

  const [
    userProgress,
    userSubscription,
    earnedPremium,
    sessions,
  ] = await Promise.all([
    userProgressData,
    userSubscriptionData,
    userEarnedPremiumData,
    sessionsData,
  ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  const isPro = !!userSubscription?.isActive;
  const meritEvaluation = evaluateMeritPremiumFromSessions(sessions);

  return ( 
    <div className="flex flex-col lg:flex-row-reverse gap-8 lg:gap-10">
      <StickyWrapper>
        <UserProgress
          activeCourse={userProgress.activeCourse}
          hearts={userProgress.hearts}
          points={userProgress.points}
          hasActiveSubscription={isPro}
        />
        <Quests points={userProgress.points} />
      </StickyWrapper>
      <FeedWrapper>
        <div className="w-full flex flex-col items-center">
          <Image
            src="/shop.svg"
            alt="Earn Premium"
            height={72}
            width={72}
          />
          <h1 className="text-center font-black text-slate-900 text-2xl mt-4 mb-2">
            Earn Your Premium
          </h1>
          <p className="text-slate-500 text-center text-sm lg:text-base mb-6 max-w-lg">
            No credit card required. Unlock unlimited hearts and merit rewards through real Spanish accuracy and weekly consistency.
          </p>
          <Items
            hearts={userProgress.hearts}
            points={userProgress.points}
            hasActiveSubscription={isPro}
            hasLegacyUnverifiedRow={!!userSubscription?.hasLegacyUnverifiedRow}
            earnedPremium={earnedPremium}
            meritEvaluation={meritEvaluation}
          />
        </div>
      </FeedWrapper>
    </div>
  );
};
 
export default ShopPage;
