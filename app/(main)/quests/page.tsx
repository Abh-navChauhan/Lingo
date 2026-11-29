import Image from "next/image";
import { redirect } from "next/navigation";

import { FeedWrapper } from "@/components/feed-wrapper";
import { UserProgress } from "@/components/user-progress";
import { StickyWrapper } from "@/components/sticky-wrapper";
import { getUserProgress, getUserSubscription } from "@/db/queries";
import { Progress } from "@/components/ui/progress";
import { Promo } from "@/components/promo";
import { quests } from "@/constants";

const QuestsPage = async () => {
  const userProgressData = getUserProgress();
  const userSubscriptionData = getUserSubscription();

  const [
    userProgress,
    userSubscription,
  ] = await Promise.all([
    userProgressData,
    userSubscriptionData,
  ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  const isPro = !!userSubscription?.isActive;

  return ( 
    <div className="flex flex-col lg:flex-row-reverse gap-8 lg:gap-10">
      <StickyWrapper>
        <UserProgress
          activeCourse={userProgress.activeCourse}
          hearts={userProgress.hearts}
          points={userProgress.points}
          hasActiveSubscription={isPro}
        />
        {!isPro && (
          <Promo />
        )}
      </StickyWrapper>
      <FeedWrapper>
        <div className="w-full rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm flex flex-col items-center">
          <Image
            src="/quests.svg"
            alt="Quests"
            height={72}
            width={72}
          />
          <h1 className="text-center font-black text-slate-900 text-2xl mt-4 mb-2">
            Learning Quests
          </h1>
          <p className="text-slate-500 text-center text-sm mb-6">
            Earn XP by completing Spanish lessons and spaced reviews to reach milestone goals.
          </p>
          <ul className="w-full divide-y divide-slate-100">
            {quests.map((quest) => {
              const progress = Math.min(100, Math.round((userProgress.points / quest.value) * 100));

              return (
                <li
                  className="flex items-center w-full py-4 gap-x-4"
                  key={quest.title}
                >
                  <Image
                    src="/points.svg"
                    alt="Points"
                    width={48}
                    height={48}
                  />
                  <div className="flex flex-col gap-y-2 w-full">
                    <div className="flex items-center justify-between">
                      <p className="text-slate-800 text-base font-extrabold">
                        {quest.title}
                      </p>
                      <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        {progress}%
                      </span>
                    </div>
                    <Progress value={progress} className="h-2.5" />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </FeedWrapper>
    </div>
  );
};
 
export default QuestsPage;
