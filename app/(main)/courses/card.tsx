import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  title: string;
  id: number;
  imageSrc: string;
  onClick: (id: number) => void;
  disabled?: boolean;
  active?: boolean;
};

export const Card = ({
  title,
  id,
  imageSrc,
  disabled,
  onClick,
  active,
}: Props) => {
  return (
    <button
      type="button"
      onClick={() => onClick(id)}
      disabled={disabled}
      className={cn(
        "w-full text-left rounded-2xl border bg-white p-5 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between min-h-[210px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
        active
          ? "border-emerald-500 ring-2 ring-emerald-100 bg-emerald-50/20"
          : "border-slate-200 hover:border-slate-300",
        disabled && "pointer-events-none opacity-50"
      )}
    >
      <div className="w-full flex items-center justify-between">
        <span
          className={cn(
            "text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border",
            active
              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
              : "bg-slate-100 text-slate-600 border-slate-200"
          )}
        >
          {active ? "Active Track" : "Course"}
        </span>
        {active && (
          <div className="rounded-full bg-emerald-600 flex items-center justify-center p-1 shadow-xs">
            <Check className="text-white stroke-[3.5] h-3.5 w-3.5" />
          </div>
        )}
      </div>

      <div className="my-5 flex items-center justify-center">
        <Image
          src={imageSrc}
          alt={title}
          height={72}
          width={96}
          className="rounded-xl drop-shadow-sm border border-slate-200 object-cover"
        />
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
        <p className="text-slate-900 font-extrabold text-base">{title}</p>
        <span className="inline-flex items-center gap-x-1 text-xs font-bold text-emerald-700">
          {active ? "Resume" : "Select"}
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </button>
  );
};
