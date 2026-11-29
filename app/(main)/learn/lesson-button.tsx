"use client";

import Link from "next/link";
import { Check, Crown, Lock, Star } from "lucide-react";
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
  percentage: number;
};

export const LessonButton = ({
  id,
  title,
  index,
  totalCount,
  locked,
  current,
  percentage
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

  const rightPosition = indentationLevel * 32;

  const isFirst = index === 0;
  const isLast = index === totalCount;
  const isCompleted = !current && !locked;

  const Icon = isCompleted ? Check : locked ? Lock : isLast ? Crown : Star;

  const href = isCompleted ? `/lesson/${id}` : "/lesson";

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
          marginTop: isFirst && !isCompleted ? 52 : 26,
        }}
      >
        {current ? (
          <div className="h-[104px] w-[104px] relative">
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-3 py-1.5 border border-emerald-200 font-extrabold text-xs uppercase text-emerald-700 bg-white rounded-xl shadow-sm animate-bounce tracking-wide z-10 whitespace-nowrap">
              {percentage > 0 ? "Resume" : "Start"}
              <div
                className="absolute left-1/2 -bottom-1.5 w-2.5 h-2.5 bg-white border-r border-b border-emerald-200 rotate-45 -translate-x-1/2"
              />
            </div>
            <CircularProgressbarWithChildren
              value={Number.isNaN(percentage) ? 0 : percentage}
              styles={{
                path: {
                  stroke: "#10b981",
                },
                trail: {
                  stroke: "#e2e8f0",
                },
              }}
            >
              <Button
                size="rounded"
                variant={locked ? "locked" : "secondary"}
                className="h-[72px] w-[72px] border-b-8 shadow-md group-hover:scale-105 transition-transform"
              >
                <Icon
                  className={cn(
                    "h-9 w-9",
                    locked
                    ? "text-slate-400"
                    : "fill-white text-white",
                    isCompleted && "fill-none stroke-[4]"
                  )}
                />
              </Button>
            </CircularProgressbarWithChildren>
          </div>
        ) : (
          <Button
            size="rounded"
            variant={locked ? "locked" : "secondary"}
            className={cn(
              "h-[70px] w-[70px] border-b-8 transition-transform",
              !locked && "shadow-sm group-hover:scale-105",
              isCompleted && "bg-emerald-500 border-emerald-600 hover:bg-emerald-600"
            )}
          >
            <Icon
              className={cn(
                "h-8 w-8",
                locked
                ? "text-slate-400"
                : "fill-white text-white",
                isCompleted && "fill-none stroke-[3.5]"
              )}
            />
          </Button>
        )}

        <span
          className={cn(
            "mt-2 text-xs font-bold px-2.5 py-0.5 rounded-full border max-w-[160px] truncate",
            current
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : isCompleted
              ? "bg-white text-slate-700 border-slate-200"
              : "bg-slate-100 text-slate-400 border-slate-200"
          )}
        >
          {title}
        </span>
      </div>
    </Link>
  );
};
