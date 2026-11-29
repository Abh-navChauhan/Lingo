import Image from "next/image";
import { redirect } from "next/navigation";

import { FeedWrapper } from "@/components/feed-wrapper";
import { UserProgress } from "@/components/user-progress";
import { StickyWrapper } from "@/components/sticky-wrapper";
import { getTopTenUsers, getUserProgress, getUserSubscription } from "@/db/queries";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Promo } from "@/components/promo";
import { Quests } from "@/components/quests";

const LearderboardPage = async () => {
  const userProgressData = getUserProgress();
  const userSubscriptionData = getUserSubscription();
  const leaderboardData = getTopTenUsers();

  const [
    userProgress,
    userSubscription,
    leaderboard,
  ] = await Promise.all([
    userProgressData,
    userSubscriptionData,
    leaderboardData,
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
        <Quests points={userProgress.points} />
      </StickyWrapper>
      <FeedWrapper>
        <div className="w-full rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm flex flex-col items-center">
          <Image
            src="/leaderboard.svg"
            alt="Leaderboard"
            height={72}
            width={72}
          />
          <h1 className="text-center font-black text-slate-900 text-2xl mt-4 mb-2">
            Community Leaderboard
          </h1>
          <p className="text-slate-500 text-center text-sm mb-6">
            See where you stand among fellow Spanish learners by total earned XP.
          </p>
          <Separator className="mb-4 h-px bg-slate-200" />
          {leaderboard.length === 0 ? (
            <p className="py-10 text-sm text-slate-500 text-center">
              No leaderboard entries yet. Complete a lesson to post your first XP score!
            </p>
          ) : (
            <div className="w-full space-y-2">
              {leaderboard.map((userProgress, index) => (
                <div 
                  key={userProgress.userId}
                  className="flex items-center w-full p-3 rounded-2xl border border-slate-100 hover:bg-slate-50 transition-colors"
                >
                  <span
                    className={`w-7 text-center font-black mr-3 ${
                      index === 0
                        ? "text-amber-500"
                        : index === 1
                        ? "text-slate-500"
                        : index === 2
                        ? "text-amber-700"
                        : "text-emerald-700"
                    }`}
                  >
                    #{index + 1}
                  </span>
                  <Avatar
                    className="border border-emerald-200 bg-emerald-50 h-11 w-11 mr-4"
                  >
                    <AvatarImage
                      className="object-cover"
                      src={userProgress.userImageSrc}
                    />
                  </Avatar>
                  <p className="font-bold text-slate-800 flex-1 truncate">
                    {userProgress.userName}
                  </p>
                  <span className="text-xs font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                    {userProgress.points} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </FeedWrapper>
    </div>
  );
};
 
export default LearderboardPage;
