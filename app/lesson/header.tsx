import Image from "next/image";
import { InfinityIcon, X } from "lucide-react";

import { Progress } from "@/components/ui/progress";
import { useExitModal } from "@/store/use-exit-modal";

type Props = {
  hearts: number;
  percentage: number;
  hasActiveSubscription: boolean;
};

export const Header = ({
  hearts,
  percentage,
  hasActiveSubscription,
}: Props) => {
  const { open } = useExitModal();

  return (
    <header className="lg:pt-10 pt-5 px-4 sm:px-8 flex gap-x-5 items-center justify-between max-w-[960px] mx-auto w-full">
      <button
        type="button"
        onClick={open}
        aria-label="Exit lesson"
        className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
      >
        <X className="h-5 w-5" />
      </button>
      <Progress value={percentage} className="h-3 bg-slate-200 [&>div]:bg-emerald-500" />
      <div className="inline-flex items-center gap-x-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-rose-600 font-extrabold text-sm shrink-0">
        <Image
          src="/heart.svg"
          height={20}
          width={20}
          alt="Hearts remaining"
        />
        {hasActiveSubscription
          ? <InfinityIcon className="h-5 w-5 stroke-[3] shrink-0" />
          : <span>{hearts}</span>
        }
      </div>
    </header>
  );
};
