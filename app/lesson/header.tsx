import { X } from "lucide-react";

import { Progress } from "@/components/ui/progress";
import { useExitModal } from "@/store/use-exit-modal";

type Props = {
  percentage: number;
};

export const Header = ({ percentage }: Props) => {
  const { open } = useExitModal();

  return (
    <header className="pt-6 lg:pt-10 px-5 sm:px-8 flex gap-x-5 items-center justify-between max-w-[780px] mx-auto w-full">
      <button
        type="button"
        onClick={open}
        aria-label="Exit lesson"
        className="p-2 rounded-full text-black/65 hover:bg-[#163829]/10 hover:text-black transition-colors"
      >
        <X className="h-5 w-5" />
      </button>
      <Progress
        value={percentage}
        className="h-2.5 bg-[#163829]/15 [&>div]:bg-[#163829]"
      />
    </header>
  );
};
