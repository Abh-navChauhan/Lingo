"use client";

import Link from "next/link";
import { Check, Crown, Lock, Play } from "lucide-react";
import { CircularProgressbarWithChildren } from "react-circular-progressbar";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

import "react-circular-progressbar/dist/styles.css";

type Props = {
  id: number;
  title: string;
  index: number;
  totalCount: number;
  locked?: boolean;
  current?: boolean;
  unlockedNext?: boolean;
  percentage: number;
};

export const LessonButton = ({
  id,
  title,
  index,
  totalCount,
  locked,
  current,
  unlockedNext,
  percentage,
}: Props) => {
  const cycleLength = 8;
  const cycleIndex = index % cycleLength;

  let indentationLevel;
  if (cycleIndex <= 2) {
    indentationLevel = cycleIndex;
  } else if (cycleIndex <= 4) {
    indentationLevel = 4 - cycleIndex;
  } else if (cycleIndex <= 6) {
    indentationLevel = 4 - cycleIndex;
  } else {
    indentationLevel = cycleIndex - 8;
  }

  const rightPosition = indentationLevel * 28;
  const isFirst = index === 0;
  const isLast = index === totalCount;
  const isCompleted = !current && !locked && !unlockedNext;
  const Icon = isCompleted ? Check : locked ? Lock : isLast ? Crown : Play;
  const href = `/lesson/${id}`;

  return (
    <Link
      href={href}
      aria-disabled={locked}
      style={{ pointerEvents: locked ? "none" : "auto" }}
      className="flex flex-col items-center group"
    >
      <div
        className="relative flex flex-col items-center"
        style={{
          right: `${rightPosition}px`,
          marginTop: isFirst && !isCompleted ? 44 : 24,
        }}
      >
        {current ? (
          <div className="h-[96px] w-[96px] relative">
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-3 py-1 border border-[#163829]/25 font-bold text-xs text-black bg-[#EFE3CE] rounded-full shadow-sm z-10 whitespace-nowrap">
              {percentage > 0 ? "Resume" : "Start"}
            </div>
            <CircularProgressbarWithChildren
              value={Number.isNaN(percentage) ? 0 : percentage}
              strokeWidth={6}
              styles={{
                path: { stroke: "#163829" },
                trail: { stroke: "#D5C2A2" },
              }}
            >
              <Button
                size="rounded"
                variant="secondary"
                className="h-[66px] w-[66px] shadow-md group-hover:scale-105 transition-transform"
              >
                <Icon className="h-6 w-6 fill-[#E6D5B8] text-[#E6D5B8]" />
              </Button>
            </CircularProgressbarWithChildren>
          </div>
        ) : (
          <Button
            size="rounded"
            variant={locked ? "locked" : "secondary"}
            className={cn(
              "h-[62px] w-[62px] transition-transform",
              !locked && "group-hover:scale-105",
              isCompleted &&
                "bg-[#EFE3CE] hover:bg-[#163829]/12 text-[#163829] border border-[#163829]/30 shadow-none"
            )}
          >
            <Icon
              className={cn(
                "h-6 w-6",
                locked && "text-black/35",
                unlockedNext && "fill-[#E6D5B8] text-[#E6D5B8]",
                isCompleted && "text-[#163829] stroke-[2.75]"
              )}
            />
          </Button>
        )}

        <span
          className={cn(
            "mt-2 text-xs font-semibold max-w-[160px] truncate",
            current || unlockedNext
              ? "text-black font-bold"
              : isCompleted
              ? "text-black/80"
              : "text-black/45"
          )}
        >
          {title}
        </span>
      </div>
    </Link>
  );
};
