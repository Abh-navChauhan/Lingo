import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Flame, Sparkles, Target, Zap } from "lucide-react";

import { AdaptivePathCard } from "@/components/adaptive-path-card";
import { loadAdaptiveLearnerContext } from "@/lib/adaptive-server";
import { lessons, units as unitsSchema } from "@/db/schema";
import {
  getCourseProgress,
  getLessonPercentage,
  getUnits,
  getUserProgress,
  getUserSubscription,
} from "@/db/queries";

import { Unit } from "./unit";

const LearnPage = async () => {
  const [
    userProgress,
    units,
    courseProgress,
    lessonPercentage,
    userSubscription,
    adaptive,
  ] = await Promise.all([
    getUserProgress(),
    getUnits(),
    getCourseProgress(),
    getLessonPercentage(),
    getUserSubscription(),
    loadAdaptiveLearnerContext(),
  ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  if (!courseProgress) {
    redirect("/courses");
  }

  const isPro = !!userSubscription?.isActive;
  const totalLessons = units.reduce((acc, unit) => acc + unit.lessons.length, 0);
  const completedLessons = units.reduce(
    (acc, unit) => acc + unit.lessons.filter((lesson) => lesson.completed).length,
    0
  );
  const activeLesson = courseProgress.activeLesson as
    | (typeof lessons.$inferSelect & {
        unit: typeof unitsSchema.$inferSelect;
      })
    | undefined;

  return (
    <div className="max-w-[780px] mx-auto space-y-8 pb-12">
      {/* Top Greeting & Course Context */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-black/65">
            {adaptive.sessionsCount === 0 ? "Welcome to Lingo" : "Welcome back"}
          </p>
          <h1 className="font-serif text-[36px] sm:text-[44px] font-normal text-[#163829] tracking-[-0.015em] leading-[1.08]">
            Continue learning {userProgress.activeCourse.title}
          </h1>
        </div>

        <div className="flex items-center gap-x-2.5">
          <Link
            href="/courses"
            className="inline-flex items-center gap-x-2 rounded-full bg-[#EFE3CE] border border-[#163829]/20 px-3.5 py-1.5 text-xs font-bold text-black hover:border-[#163829]/45 transition-colors"
          >
            <Image
              src={userProgress.activeCourse.imageSrc}
              alt={userProgress.activeCourse.title}
              height={14}
              width={20}
              className="rounded-[3px] object-cover"
            />
            <span>{userProgress.activeCourse.title}</span>
          </Link>
        </div>
      </header>

      {/* Compact Horizontal Progress Strip */}
      <section
        aria-label="Learning progress summary"
        className="rounded-2xl bg-[#EFE3CE] border border-[#163829]/15 grid grid-cols-3 divide-x divide-[#163829]/15"
      >
        <div className="px-4 sm:px-5 py-3.5 flex items-center gap-x-3">
          <Flame className="h-4 w-4 text-[#163829] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-black leading-tight">
              {adaptive.activeDays7d}/7 days
            </p>
            <p className="text-xs text-black/60 truncate">Weekly streak</p>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 flex items-center gap-x-3">
          <Target className="h-4 w-4 text-[#163829] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-black leading-tight">
              {completedLessons} of {totalLessons}
            </p>
            <p className="text-xs text-black/60 truncate">Lessons done</p>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 flex items-center gap-x-3">
          <Zap className="h-4 w-4 text-[#163829] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-black leading-tight">
              {userProgress.points} XP
            </p>
            <p className="text-xs text-black/60 truncate">Total earned</p>
          </div>
        </div>
      </section>

      {/* Primary Continue Learning Module + Single Smart Review Row */}
      <AdaptivePathCard
        learningPath={adaptive.learningPath}
        revision={adaptive.revision}
        activeLessonTitle={activeLesson?.title ?? null}
        activeLessonPercentage={lessonPercentage}
        compact
      />

      {/* Curriculum Path */}
      <div className="space-y-10 pt-2">
        {units.map((unit) => (
          <section key={unit.id}>
            <Unit
              id={unit.id}
              order={unit.order}
              description={unit.description}
              title={unit.title}
              lessons={unit.lessons}
              activeLesson={activeLesson}
              activeLessonPercentage={lessonPercentage}
            />
          </section>
        ))}
      </div>

      {/* Subtle Secondary Links (Quests & Merit Premium without visual noise) */}
      <div className="pt-4 border-t border-[#163829]/15 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-black/70">
        <Link
          href="/quests"
          className="inline-flex items-center gap-x-1.5 hover:text-black transition-colors"
        >
          <Target className="h-3.5 w-3.5 text-[#163829]" />
          <span>Daily Quests</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>

        <Link
          href="/shop"
          className="inline-flex items-center gap-x-1.5 hover:text-black transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#163829]" />
          <span>
            {isPro ? "Merit Premium active" : "Merit Premium"}
          </span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
};

export default LearnPage;
