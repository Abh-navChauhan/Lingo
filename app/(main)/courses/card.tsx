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
        "w-full text-left rounded-2xl border bg-[#EFE3CE] p-5 transition-all duration-150 hover:border-[#163829]/50 hover:shadow-sm flex flex-col justify-between min-h-[196px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163829]/40",
        active
          ? "border-[#163829] ring-1 ring-[#163829]/25"
          : "border-[#163829]/15",
        disabled && "pointer-events-none opacity-50"
      )}
    >
      <div className="w-full flex items-center justify-between">
        <span
          className={cn(
            "text-xs font-bold",
            active ? "text-[#163829]" : "text-black/55"
          )}
        >
          {active ? "Active" : "Course"}
        </span>
        {active && (
          <span className="h-5 w-5 rounded-full bg-[#163829] text-[#E6D5B8] flex items-center justify-center">
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
        )}
      </div>

      <div className="my-5 flex items-center justify-center">
        <Image
          src={imageSrc}
          alt={title}
          height={64}
          width={86}
          className="rounded-lg border border-[#163829]/15 object-cover"
        />
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-[#163829]/15">
        <span className="text-base font-extrabold text-black">{title}</span>
        <span className="inline-flex items-center gap-x-1 text-xs font-semibold text-black/65">
          {active ? "Continue" : "Select"}
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </button>
  );
};
