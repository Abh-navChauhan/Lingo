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
  status?: "correct" | "wrong" | "none";
  type: typeof challenges.$inferSelect["type"];
};

export const Card = ({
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
        "h-full rounded-2xl border border-[#163829]/20 bg-[#EFE3CE] p-4 lg:p-5 cursor-pointer transition-all duration-150 hover:border-[#163829]/50 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163829]/40",
        selected && "border-[#163829] ring-1 ring-[#163829]/25 bg-[#163829]/10",
        selected &&
          status === "correct" &&
          "border-[#163829] ring-1 ring-[#163829]/30 bg-[#163829]/15",
        selected &&
          status === "wrong" &&
          "border-rose-600 ring-1 ring-rose-600/20 bg-rose-100/70",
        disabled && "pointer-events-none",
        type === "ASSIST" && "lg:p-4 w-full"
      )}
    >
      {audio}
      {imageSrc && (
        <div className="mb-4 flex items-center justify-center">
          <Image
            src={imageSrc}
            alt={text}
            width={96}
            height={96}
            unoptimized
            className="h-20 w-20 lg:h-24 lg:w-24 object-contain"
          />
        </div>
      )}
      <div
        className={cn(
          "flex items-center justify-between gap-x-3",
          type === "ASSIST" && "flex-row-reverse"
        )}
      >
        {type === "ASSIST" && <div />}
        <p
          className={cn(
            "text-black font-bold text-sm lg:text-base",
            selected && status === "correct" && "text-[#163829]",
            selected && status === "wrong" && "text-rose-800"
          )}
        >
          {text}
        </p>
        <div
          className={cn(
            "w-6 h-6 border border-[#163829]/25 bg-[#E6D5B8] flex items-center justify-center rounded-md text-black/65 text-xs font-bold shrink-0",
            selected && "border-[#163829] bg-[#163829] text-[#E6D5B8]",
            selected &&
              status === "correct" &&
              "border-[#163829] bg-[#163829] text-[#E6D5B8]",
            selected &&
              status === "wrong" &&
              "border-rose-500 bg-rose-600 text-white"
          )}
        >
          {shortcut}
        </div>
      </div>
    </div>
  );
};
