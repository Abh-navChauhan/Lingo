import { useKey, useMedia } from "react-use";
import { CheckCircle, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type Props = {
  onCheck: () => void;
  status: "correct" | "wrong" | "none" | "completed";
  disabled?: boolean;
  lessonId?: number;
};

export const Footer = ({
  onCheck,
  status,
  disabled,
  lessonId,
}: Props) => {
  useKey("Enter", onCheck, {}, [onCheck]);
  const isMobile = useMedia("(max-width: 1024px)");

  return (
    <footer
      className={cn(
        "min-h-[92px] lg:min-h-[116px] border-t transition-colors duration-200 bg-white",
        status === "correct" && "border-emerald-200 bg-emerald-50",
        status === "wrong" && "border-rose-200 bg-rose-50"
      )}
    >
      <div className="max-w-[960px] h-full mx-auto flex items-center justify-between gap-4 px-4 sm:px-8 py-4">
        {status === "correct" && (
          <div className="text-emerald-700 font-extrabold text-base lg:text-xl flex items-center gap-x-3 animate-fade-in">
            <span className="p-2 rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle className="h-6 w-6 lg:h-7 lg:w-7" />
            </span>
            <div>
              <p>Nicely done!</p>
              <p className="text-xs font-semibold text-emerald-600 hidden sm:block">
                Press Enter or click Next Question to continue.
              </p>
            </div>
          </div>
        )}
        {status === "wrong" && (
          <div className="text-rose-700 font-extrabold text-base lg:text-xl flex items-center gap-x-3 animate-fade-in">
            <span className="p-2 rounded-full bg-rose-100 text-rose-600">
              <XCircle className="h-6 w-6 lg:h-7 lg:w-7" />
            </span>
            <div>
              <p>Not quite — try again!</p>
              <p className="text-xs font-semibold text-rose-600 hidden sm:block">
                Review your selection carefully before checking.
              </p>
            </div>
          </div>
        )}
        {status === "completed" && (
          <Button
            variant="default"
            size={isMobile ? "sm" : "lg"}
            onClick={() => (window.location.href = `/lesson/${lessonId}`)}
          >
            Practice again
          </Button>
        )}
        <Button
          disabled={disabled}
          className="ml-auto min-w-[132px]"
          onClick={onCheck}
          size={isMobile ? "sm" : "lg"}
          variant={status === "wrong" ? "danger" : "secondary"}
        >
          {status === "none" && "Check Answer"}
          {status === "correct" && "Next Question"}
          {status === "wrong" && "Try Again"}
          {status === "completed" && "Back to Learn"}
        </Button>
      </div>
    </footer>
  );
};
