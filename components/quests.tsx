import Link from "next/link";
import Image from "next/image";

import { quests } from "@/constants";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

type Props = {
  points: number;
};

export const Quests = ({ points }: Props) => {
  return (
    <div className="border border-slate-200/90 rounded-2xl p-4 bg-white shadow-sm space-y-3.5">
      <div className="flex items-center justify-between w-full">
        <h3 className="font-extrabold text-base text-slate-800">
          Daily Quests
        </h3>
        <Link href="/quests">
          <Button
            size="sm"
            variant="ghost"
            className="text-xs font-extrabold text-emerald-700 hover:text-emerald-800 h-7 px-2"
          >
            View all
          </Button>
        </Link>
      </div>
      <ul className="w-full space-y-3">
        {quests.slice(0, 3).map((quest) => {
          const progress = Math.min(100, Math.round((points / quest.value) * 100));

          return (
            <li
              className="flex items-center w-full gap-x-3"
              key={quest.title}
            >
              <Image
                src="/points.svg"
                alt="Points"
                width={32}
                height={32}
              />
              <div className="flex flex-col gap-y-1.5 w-full">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-700">{quest.title}</span>
                  <span className="text-slate-400">{progress}%</span>
                </div>
                <Progress value={progress} className="h-2" />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
