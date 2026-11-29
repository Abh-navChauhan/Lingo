import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Flame,
  Gauge,
  GraduationCap,
  RotateCcw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type {
  DifficultyTier,
  PersonalizedPathRecommendation,
  SpacedRevisionSummary,
} from "@/lib/adaptive-engine";

type CourseSummaryProps = {
  courseTitle: string;
  completedLessons: number;
  totalLessons: number;
  activeDays7d: number;
  sessionsCount: number;
};

type Props = {
  learningPath: PersonalizedPathRecommendation;
  revision: SpacedRevisionSummary;
  courseSummary?: CourseSummaryProps;
  compact?: boolean;
};

const DIFFICULTY_PILL_STYLES: Record<DifficultyTier, string> = {
  Easy: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Medium: "bg-sky-50 text-sky-700 border-sky-200",
  Hard: "bg-indigo-50 text-indigo-700 border-indigo-200",
};

export const AdaptivePathCard = ({
  learningPath,
  revision,
  courseSummary,
  compact = false,
}: Props) => {
  const previewDueItems = revision.dueItems.slice(0, compact ? 2 : 3);
  const completionPct =
    courseSummary && courseSummary.totalLessons > 0
      ? Math.round(
          (courseSummary.completedLessons / courseSummary.totalLessons) * 100
        )
      : 0;

  return (
    <section className="mb-8 rounded-3xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
      {/* Unified Course Overview Strip (shown on Learning Dashboard) */}
      {courseSummary && (
        <div className="bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 px-6 py-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-x-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-100">
                <GraduationCap className="h-3.5 w-3.5" />
                <span>{courseSummary.courseTitle} Curriculum</span>
              </div>
              <h2 className="text-xl font-black tracking-tight">
                {courseSummary.sessionsCount === 0
                  ? "Ready for your first Spanish session"
                  : `Keep your ${courseSummary.courseTitle} momentum going`}
              </h2>
            </div>

            <div className="flex items-center gap-x-3">
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 px-3.5 py-2 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100 flex items-center justify-center gap-x-1">
                  <Flame className="h-3 w-3 text-amber-300" />
                  7-Day Streak
                </p>
                <p className="text-sm font-black">
                  {courseSummary.activeDays7d}/7 days
                </p>
              </div>
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 px-3.5 py-2 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                  Progress
                </p>
                <p className="text-sm font-black">
                  {courseSummary.completedLessons}/{courseSummary.totalLessons} lessons
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-50">
              <span>Overall course completion</span>
              <span>{completionPct}%</span>
            </div>
            <Progress
              value={completionPct}
              className="h-2.5 bg-emerald-950/30 [&>div]:bg-white"
            />
          </div>
        </div>
      )}

      {/* Adaptive Recommendation + Smart Revision */}
      <div className="p-5 sm:p-6 flex flex-col gap-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-x-3">
            <div className="p-2.5 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 shrink-0">
              <Compass className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                Recommended Next Step
              </p>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                {learningPath.title}
              </h3>
              <p className="text-sm text-slate-600">{learningPath.description}</p>
              <p className="text-xs text-slate-500 pt-0.5">{learningPath.reason}</p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-x-1.5 rounded-full border px-3 py-1 text-xs font-bold shrink-0 ${
              DIFFICULTY_PILL_STYLES[learningPath.startingDifficulty]
            }`}
          >
            <Gauge className="h-3.5 w-3.5" />
            Starts on {learningPath.startingDifficulty}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href={learningPath.targetHref}>
            <Button variant="secondary" className="font-bold gap-x-2">
              {learningPath.ctaLabel}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>

          {learningPath.secondaryHref && learningPath.secondaryLabel && (
            <Link href={learningPath.secondaryHref}>
              <Button variant="default" className="font-bold">
                {learningPath.secondaryLabel}
              </Button>
            </Link>
          )}

          <div className="sm:ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
            <span className="inline-flex items-center gap-x-1.5 text-amber-700">
              <RotateCcw className="h-3.5 w-3.5" />
              {revision.dueCount} {revision.dueCount === 1 ? "item" : "items"} due for review
            </span>
            {revision.masteredCount > 0 && (
              <span className="inline-flex items-center gap-x-1.5 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {revision.masteredCount} mastered
              </span>
            )}
          </div>
        </div>

        {/* Smart Vocabulary Revision Queue */}
        {previewDueItems.length > 0 && (
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-x-1.5">
                <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                Smart Vocabulary Revision Queue
              </p>
              <span className="text-[11px] font-semibold text-slate-400">
                Mastered phrases are skipped automatically
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {previewDueItems.map((item) => (
                <div
                  key={item.challengeId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 px-4 py-3 text-xs transition-colors hover:bg-amber-50/80"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-800 truncate">
                      {item.question}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {item.lessonTitle} &bull; {item.reason}
                    </p>
                  </div>
                  <Link
                    href={`/lesson/${item.lessonId}?revision=1`}
                    className="shrink-0 inline-flex items-center gap-x-1 rounded-xl bg-white border border-amber-200 px-3 py-1.5 font-extrabold text-amber-800 hover:bg-amber-100/70 transition-colors"
                  >
                    Review
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
