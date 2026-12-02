import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type {
  PersonalizedPathRecommendation,
  SpacedRevisionSummary,
} from "@/lib/adaptive-engine";

type Props = {
  learningPath: PersonalizedPathRecommendation;
  revision: SpacedRevisionSummary;
  activeLessonTitle?: string | null;
  activeLessonPercentage?: number;
  compact?: boolean;
};

export const AdaptivePathCard = ({
  learningPath,
  revision,
  activeLessonTitle,
  activeLessonPercentage,
  compact = false,
}: Props) => {
  const firstDueItem = revision.dueItems[0] ?? null;
  const showSeparateReviewBanner =
    revision.dueCount > 0 &&
    learningPath.primaryActionType !== "SMART_REVISION" &&
    firstDueItem !== null;

  const progressValue =
    typeof activeLessonPercentage === "number" && !Number.isNaN(activeLessonPercentage)
      ? Math.round(activeLessonPercentage)
      : null;

  return (
    <div className="space-y-3">
      {/* Primary Continue Learning Card */}
      <section className="rounded-3xl bg-[#EFE3CE] border border-[#163829]/15 p-6 sm:p-7 shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-bold text-[#163829]">
              {activeLessonTitle
                ? `Up next · ${activeLessonTitle}`
                : learningPath.startingDifficulty + " pace"}
            </p>
            <h2 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#163829] tracking-[-0.01em] leading-[1.12]">
              {learningPath.title}
            </h2>
            <p className="text-sm text-black/75 max-w-xl leading-relaxed">
              {learningPath.description}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <Link href={learningPath.targetHref}>
              <Button
                size="lg"
                variant="secondary"
                className="rounded-full px-7 gap-x-2 w-full sm:w-auto"
              >
                {learningPath.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>

            {learningPath.secondaryHref && learningPath.secondaryLabel && (
              <Link
                href={learningPath.secondaryHref}
                className="text-xs font-semibold text-black/65 hover:text-black transition-colors text-center sm:text-right"
              >
                {learningPath.secondaryLabel} →
              </Link>
            )}
          </div>
        </div>

        {progressValue !== null && (
          <div className="mt-5 pt-4 border-t border-[#163829]/12 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-black/65">
              <span>Current lesson progress</span>
              <span className="text-black font-bold">{progressValue}%</span>
            </div>
            <Progress
              value={progressValue}
              className="h-2 bg-[#163829]/15 [&>div]:bg-[#163829]"
            />
          </div>
        )}
      </section>

      {/* Single Clean Smart Review Recommendation (only when due & not already the primary CTA) */}
      {showSeparateReviewBanner && firstDueItem && (
        <section className="rounded-2xl bg-[#EFE3CE] border border-[#163829]/20 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-x-3.5 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[#163829]/12 text-[#163829] flex items-center justify-center shrink-0">
              <RotateCcw className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-black">
                Smart Review
              </p>
              <p className="text-xs text-black/70">
                {revision.dueCount} {revision.dueCount === 1 ? "item" : "items"} ready to refresh
                {!compact && firstDueItem.lessonTitle ? ` · ${firstDueItem.lessonTitle}` : ""}
              </p>
            </div>
          </div>

          <Link href={`/lesson/${firstDueItem.lessonId}?revision=1`}>
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full px-5"
            >
              Review
            </Button>
          </Link>
        </section>
      )}
    </div>
  );
};
