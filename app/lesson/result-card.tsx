import Image from "next/image";

import { cn } from "@/lib/utils";

type Props = {
  value: number;
  variant: "points" | "hearts";
};

export const ResultCard = ({ value, variant }: Props) => {
  const imageSrc = variant === "hearts" ? "/heart.svg" : "/points.svg"; 

  return (
    <div className={cn(
      "rounded-2xl border w-full overflow-hidden shadow-sm bg-white",
      variant === "points" && "border-amber-200",
      variant === "hearts" && "border-rose-200",
    )}>
      <div className={cn(
        "py-2 text-white font-extrabold text-center uppercase text-[11px] tracking-wider",
        variant === "hearts" && "bg-rose-500",
        variant === "points" && "bg-amber-500"
      )}>
        {variant === "hearts" ? "Hearts Left" : "XP Earned"}
      </div>
      <div className={cn(
        "bg-white items-center flex justify-center py-5 px-4 font-black text-2xl",
        variant === "hearts" && "text-rose-600",
        variant === "points" && "text-amber-600"
      )}>
        <Image
          alt={variant === "hearts" ? "Hearts" : "XP"}
          src={imageSrc}
          height={26}
          width={26}
          className="mr-2"
        />
        {value}
      </div>
    </div>
  );
};
