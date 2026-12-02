import { lessons, units } from "@/db/schema"

import { UnitBanner } from "./unit-banner";
import { LessonButton } from "./lesson-button";

type Props = {
  id: number;
  order: number;
  title: string;
  description: string;
  lessons: (typeof lessons.$inferSelect & {
    completed: boolean;
  })[];
  activeLesson: typeof lessons.$inferSelect & {
    unit: typeof units.$inferSelect;
  } | undefined;
  activeLessonPercentage: number;
};

export const Unit = ({
  id,
  order,
  title,
  description,
  lessons,
  activeLesson,
  activeLessonPercentage,
}: Props) => {
  const completedInUnit = lessons.filter((lesson) => lesson.completed).length;
  const firstUncompletedInUnit =
    lessons.find((lesson) => !lesson.completed) ?? lessons[0];

  return (
    <>
      <UnitBanner
        order={order}
        title={title}
        description={description}
        completedLessons={completedInUnit}
        totalLessons={lessons.length}
        continueHref={
          firstUncompletedInUnit ? `/lesson/${firstUncompletedInUnit.id}` : "/lesson"
        }
      />
      <div className="flex items-center flex-col relative pt-2 pb-4">
        {lessons.map((lesson, index) => {
          const isCurrent = lesson.id === activeLesson?.id;
          const isUnitNext = lesson.id === firstUncompletedInUnit?.id;
          const isLocked = !lesson.completed && !isCurrent && !isUnitNext;

          return (
            <LessonButton
              key={lesson.id}
              id={lesson.id}
              title={lesson.title}
              index={index}
              totalCount={lessons.length - 1}
              current={isCurrent}
              unlockedNext={isUnitNext && !isCurrent}
              locked={isLocked}
              percentage={isCurrent ? activeLessonPercentage : 0}
            />
          );
        })}
      </div>
    </>
  );
};
