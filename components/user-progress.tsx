import Link from "next/link";
import Image from "next/image";
import { InfinityIcon } from "lucide-react";

import { courses } from "@/db/schema";
import { Button } from "@/components/ui/button";

type Props = {
  activeCourse: typeof courses.$inferSelect;
  hearts: number;
  points: number;
  hasActiveSubscription: boolean;
};

export const UserProgress = ({ 
  activeCourse, 
  points, 
  hearts, 
  hasActiveSubscription
}: Props) => {
  return (
    <div className="flex items-center justify-between gap-x-2 w-full rounded-2xl border border-slate-200/90 bg-white px-3 py-2 shadow-sm">
      <Link href="/courses">
        <Button variant="ghost" size="sm" className="gap-x-2 px-2">
          <Image
            src={activeCourse.imageSrc}
            alt={activeCourse.title}
            className="rounded-md border border-slate-200"
            width={28}
            height={28}
          />
          <span className="text-xs font-extrabold text-slate-700 hidden xl:inline">
            {activeCourse.title}
          </span>
        </Button>
      </Link>
      <div className="flex items-center gap-x-1">
        <Link href="/shop">
          <Button variant="ghost" size="sm" className="text-amber-600 font-extrabold px-2.5 gap-x-1.5">
            <Image src="/points.svg" height={22} width={22} alt="Points" />
            <span>{points}</span>
          </Button>
        </Link>
        <Link href="/shop">
          <Button variant="ghost" size="sm" className="text-rose-600 font-extrabold px-2.5 gap-x-1.5">
            <Image src="/heart.svg" height={20} width={20} alt="Hearts" />
            {hasActiveSubscription 
              ? <InfinityIcon className="h-4 w-4 stroke-[3]" /> 
              : <span>{hearts}</span>
            }
          </Button>
        </Link>
      </div>
    </div>
  );
};
