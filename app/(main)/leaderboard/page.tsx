import { redirect } from "next/navigation";

import { getTopTenUsers, getUserProgress } from "@/db/queries";
import { Avatar, AvatarImage } from "@/components/ui/avatar";

const LeaderboardPage = async () => {
  const [userProgress, leaderboard] = await Promise.all([
    getUserProgress(),
    getTopTenUsers(),
  ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  return (
    <div className="max-w-[760px] mx-auto space-y-8 pb-12">
      <header className="space-y-1">
        <p className="text-sm font-medium text-black/65">Community</p>
        <h1 className="font-serif text-[36px] sm:text-[44px] font-normal text-[#163829] tracking-[-0.015em] leading-[1.08]">
          Leaderboard
        </h1>
        <p className="text-sm text-black/70">
          Top learners ranked by total earned XP.
        </p>
      </header>

      <section className="rounded-3xl bg-[#EFE3CE] border border-[#163829]/15 overflow-hidden">
        {leaderboard.length === 0 ? (
          <p className="py-12 text-sm text-black/65 text-center">
            No learners on the leaderboard yet. Complete a lesson to claim the top spot.
          </p>
        ) : (
          <div className="divide-y divide-[#163829]/10">
            {leaderboard.map((entry, index) => (
              <div
                key={entry.userId}
                className="flex items-center px-5 py-4 hover:bg-[#163829]/5 transition-colors"
              >
                <span
                  className={`w-8 text-sm font-bold ${
                    index === 0
                      ? "text-[#163829]"
                      : index === 1
                      ? "text-black/75"
                      : index === 2
                      ? "text-black/65"
                      : "text-black/50"
                  }`}
                >
                  {index + 1}
                </span>
                <Avatar className="border border-[#163829]/20 bg-[#E6D5B8] h-10 w-10 mr-4">
                  <AvatarImage className="object-cover" src={entry.userImageSrc} />
                </Avatar>
                <p className="font-bold text-sm text-black flex-1 truncate">
                  {entry.userName}
                </p>
                <span className="text-xs font-bold text-[#163829] bg-[#E6D5B8] border border-[#163829]/15 px-3 py-1 rounded-full">
                  {entry.points} XP
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default LeaderboardPage;
