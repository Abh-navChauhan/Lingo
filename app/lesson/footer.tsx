import { useKey, useMedia } from "react-use";
import { CheckCircle2, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type Props = {
  onCheck: () => void;
  status: "correct" | "wrong" | "none" | "completed";
  disabled?: boolean;
  lessonId?: number;
  correctAnswer?: string | null;
};

export const Footer = ({
  onCheck,
  status,
  disabled,
  lessonId,
  correctAnswer,
}: Props) => {
  useKey("Enter", onCheck, {}, [onCheck]);
  const isMobile = useMedia("(max-width: 1024px)", false);

  return (
    <footer
      className={cn(
        "min-h-[84px] lg:min-h-[96px] border-t border-[#163829]/15 transition-colors duration-200 bg-[#EFE3CE]",
        status === "correct" && "border-[#163829]/30 bg-[#DFD0B2]",
        status === "wrong" && "border-rose-300 bg-rose-100/80"
      )}
    >
      <div className="max-w-[780px] h-full mx-auto flex items-center justify-between gap-4 px-5 sm:px-8 py-4">
        {status === "correct" && (
          <div className="text-[#163829] font-bold text-base lg:text-lg flex items-center gap-x-2.5 animate-fade-in">
            <CheckCircle2 className="h-6 w-6 text-[#163829] shrink-0" />
            <span>Correct!</span>
          </div>
        )}
        {status === "wrong" && (
          <div className="text-rose-800 font-bold text-sm sm:text-base flex items-center gap-x-2.5 animate-fade-in">
            <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
            <div>
              <p>Incorrect answer submitted</p>
              {correctAnswer && (
                <p className="text-xs font-semibold text-rose-700">
                  Correct answer: <span className="font-extrabold">{correctAnswer}</span>
                </p>
              )}
            </div>
          </div>
        )}
        {status === "completed" && (
          <Button
            variant="default"
            size={isMobile ? "sm" : "default"}
            className="rounded-full px-5"
            onClick={() => (window.location.href = `/lesson/${lessonId}`)}
          >
            Practice again
          </Button>
        )}
        <Button
          disabled={disabled}
          className="ml-auto rounded-full px-7"
          onClick={onCheck}
          size={isMobile ? "default" : "lg"}
          variant={status === "wrong" ? "danger" : "secondary"}
        >
          {status === "none" && "Submit"}
          {(status === "correct" || status === "wrong") && "Continue"}
          {status === "completed" && "Back to Learn"}
        </Button>
      </div>
    </footer>
  );
};
