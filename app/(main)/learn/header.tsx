import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";

import { Button } from "@/components/ui/button";

type Props = {
  title: string;
};

export const Header = ({ title }: Props) => {
  return (
    <div className="sticky top-[58px] lg:top-0 bg-[#F8FAFC]/95 backdrop-blur pb-3 lg:pt-6 lg:mt-[-24px] flex items-center justify-between border-b border-slate-200/80 mb-5 z-30">
      <div className="flex items-center gap-x-2">
        <Link href="/courses" aria-label="Change course">
          <Button variant="ghost" size="sm" className="px-2.5 text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4 stroke-2" />
          </Button>
        </Link>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 leading-none">
            Active Course
          </p>
          <h1 className="font-serif text-2xl font-normal text-[#163829] leading-tight">
            {title}
          </h1>
        </div>
      </div>

      <Link href="/courses">
        <Button variant="default" size="sm" className="gap-x-1.5 text-xs">
          <BookOpen className="h-3.5 w-3.5 text-slate-500" />
          Courses
        </Button>
      </Link>
    </div>
  );
};
