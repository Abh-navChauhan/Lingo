import Image from "next/image";
import { useCallback } from "react";
import { useAudio, useKey } from "react-use";

import { cn } from "@/lib/utils";
import { challenges } from "@/db/schema";

type Props = {
  id: number;
  imageSrc: string | null;
  audioSrc: string | null;
  text: string;
  shortcut: string;
  selected?: boolean;
  onClick: () => void;
  disabled?: boolean;
  status?: "correct" | "wrong" | "none",
  type: typeof challenges.$inferSelect["type"];
};

export const Card = ({
  id,
  imageSrc,
  audioSrc,
  text,
  shortcut,
  selected,
  onClick,
  status,
  disabled,
  type,
}: Props) => {
  const [audio, _, controls] = useAudio({ src: audioSrc || "" });

  const handleClick = useCallback(() => {
    if (disabled) return;

    controls.play();
    onClick();
  }, [disabled, onClick, controls]);

  useKey(shortcut, handleClick, {}, [handleClick]);

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
      className={cn(
        "h-full rounded-2xl border-2 border-b-4 bg-white p-4 lg:p-5 cursor-pointer transition-all duration-150 hover:border-slate-300 hover:bg-slate-50/70 active:border-b-2 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
        selected && "border-sky-400 bg-sky-50 hover:bg-sky-50 shadow-xs",
        selected && status === "correct"
          && "border-emerald-400 bg-emerald-50 hover:bg-emerald-50",
        selected && status === "wrong"
          && "border-rose-400 bg-rose-50 hover:bg-rose-50",
        disabled && "pointer-events-none",
        type === "ASSIST" && "lg:p-4 w-full"
      )}
    >
      {audio}
      {imageSrc && (
        <div
          className="relative aspect-square mb-4 max-h-[80px] lg:max-h-[140px] w-full"
        >
          <Image src={imageSrc} fill alt={text} className="object-contain" />
        </div>
      )}
      <div className={cn(
        "flex items-center justify-between gap-x-3",
        type === "ASSIST" && "flex-row-reverse",
      )}>
        {type === "ASSIST" && <div />}
        <p className={cn(
          "text-slate-700 font-bold text-sm lg:text-base",
          selected && "text-sky-700",
          selected && status === "correct"
            && "text-emerald-700",
          selected && status === "wrong"
            && "text-rose-700",
        )}>
          {text}
        </p>
        <div className={cn(
          "w-7 h-7 border border-slate-200 bg-slate-50 flex items-center justify-center rounded-lg text-slate-400 text-xs font-extrabold shrink-0",
          selected && "border-sky-300 bg-white text-sky-600",
          selected && status === "correct"
            && "border-emerald-400 bg-white text-emerald-600",
          selected && status === "wrong"
            && "border-rose-400 bg-white text-rose-600",
        )}>
          {shortcut}
        </div>
      </div>
    </div>
  );
};
