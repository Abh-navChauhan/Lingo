import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Props = {
  order: number;
  title: string;
  description: string;
  completedLessons: number;
  totalLessons: number;
  continueHref?: string;
};

export const UnitBanner = ({
  order,
  title,
  description,
  completedLessons,
  totalLessons,
  continueHref = "/lesson",
}: Props) => {
  return (
    <div className="w-full pb-4 mb-2 border-b border-[#163829]/15 flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-0.5">
        <p className="text-xs font-bold text-[#163829]">
          Unit {order} · {completedLessons} of {totalLessons} completed
        </p>
        <h3 className="font-serif text-[26px] sm:text-[30px] font-normal text-[#163829] tracking-[-0.01em] leading-[1.15]">
          {title}
        </h3>
        <p className="text-sm text-black/65">{description}</p>
      </div>
      <Link
        href={continueHref}
        className="inline-flex items-center gap-x-1.5 text-xs font-bold text-black hover:text-[#163829] transition-colors"
      >
        <span>Start unit</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
};
