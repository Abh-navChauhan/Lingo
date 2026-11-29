import Link from "next/link";
import { NotebookText } from "lucide-react";

import { Button } from "@/components/ui/button";

type Props = {
  order: number;
  title: string;
  description: string;
  completedLessons: number;
  totalLessons: number;
};

export const UnitBanner = ({
  order,
  title,
  description,
  completedLessons,
  totalLessons,
}: Props) => {
  return (
    <div className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 p-5 text-white shadow-sm flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-x-2 text-xs font-extrabold uppercase tracking-wider text-emerald-100">
          <span>Unit {order}</span>
          <span>&bull;</span>
          <span>
            {completedLessons}/{totalLessons} completed
          </span>
        </div>
        <h3 className="text-xl font-black tracking-tight">{title}</h3>
        <p className="text-sm text-emerald-50">{description}</p>
      </div>
      <Link href="/lesson">
        <Button
          size="default"
          variant="default"
          className="bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50 font-extrabold gap-x-2"
        >
          <NotebookText className="h-4 w-4" />
          Continue Unit
        </Button>
      </Link>
    </div>
  );
};
