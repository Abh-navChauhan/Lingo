import Image from "next/image";

import { cn } from "@/lib/utils";

type Props = {
  value: number;
  variant: "points" | "hearts";
};

export const ResultCard = ({ value, variant }: Props) => {
  const imageSrc = variant === "hearts" ? "/heart.svg" : "/points.svg"; 

  return (
    <div className="rounded-2xl border border-[#163829]/20 w-full overflow-hidden shadow-sm bg-[#EFE3CE]">
      <div className="py-2 bg-[#163829] text-[#E6D5B8] font-bold text-center uppercase text-[11px] tracking-wider">
        {variant === "hearts" ? "Hearts Left" : "XP Earned"}
      </div>
      <div className="bg-[#EFE3CE] items-center flex justify-center py-5 px-4 font-bold text-2xl text-black">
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
