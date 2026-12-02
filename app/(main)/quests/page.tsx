import { redirect } from "next/navigation";
import { Zap } from "lucide-react";

import { getUserProgress } from "@/db/queries";
import { Progress } from "@/components/ui/progress";
import { quests } from "@/constants";

const QuestsPage = async () => {
  const userProgress = await getUserProgress();

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  return (
    <div className="max-w-[760px] mx-auto space-y-8 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-black/65">Milestones</p>
          <h1 className="font-serif text-[36px] sm:text-[44px] font-normal text-[#163829] tracking-[-0.015em] leading-[1.08]">
            Daily quests
          </h1>
          <p className="text-sm text-black/70">
            Earn XP across lessons and reviews to unlock each milestone.
          </p>
        </div>

        <span className="inline-flex items-center gap-x-1.5 rounded-full bg-[#EFE3CE] border border-[#163829]/20 px-3.5 py-1.5 text-xs font-bold text-black">
          <Zap className="h-3.5 w-3.5 text-[#163829]" />
          {userProgress.points} XP earned
        </span>
      </header>

      <section className="rounded-3xl bg-[#EFE3CE] border border-[#163829]/15 divide-y divide-[#163829]/10">
        {quests.map((quest) => {
          const progress = Math.min(
            100,
            Math.round((userProgress.points / quest.value) * 100)
          );

          return (
            <div key={quest.title} className="p-5 sm:px-6 space-y-2.5">
              <div className="flex items-center justify-between text-sm">
                <p className="font-bold text-black">{quest.title}</p>
                <span className="text-xs font-bold text-[#163829]">
                  {progress}%
                </span>
              </div>
              <Progress
                value={progress}
                className="h-2 bg-[#163829]/15 [&>div]:bg-[#163829]"
              />
            </div>
          );
        })}
      </section>
    </div>
  );
};

export default QuestsPage;
