import { redirect } from "next/navigation";

import { getLesson, getUserProgress, getUserSubscription } from "@/db/queries";
import { loadAdaptiveLearnerContext } from "@/lib/adaptive-server";

import { Quiz } from "../quiz";

export const dynamic = "force-dynamic";

type Props = {
  params: {
    lessonId: number;
  };
  searchParams?: {
    revision?: string;
  };
};

const LessonIdPage = async ({
  params,
  searchParams,
}: Props) => {
  const numericLessonId = Number(params.lessonId);
  const lessonData = getLesson(numericLessonId);
  const userProgressData = getUserProgress();
  const userSubscriptionData = getUserSubscription();
  const adaptiveData = loadAdaptiveLearnerContext(numericLessonId);

  const [
    lesson,
    userProgress,
    userSubscription,
    adaptive,
  ] = await Promise.all([
    lessonData,
    userProgressData,
    userSubscriptionData,
    adaptiveData,
  ]);

  if (!lesson || !userProgress) {
    redirect("/learn");
  }

  const initialPercentage = lesson.challenges
    .filter((challenge) => challenge.completed)
    .length / lesson.challenges.length * 100;

  return ( 
    <Quiz
      initialLessonId={lesson.id}
      initialLessonChallenges={lesson.challenges}
      initialHearts={userProgress.hearts}
      initialPercentage={initialPercentage}
      userSubscription={userSubscription}
      initialDifficulty={adaptive.initialDifficulty.difficulty}
      initialDifficultyReason={adaptive.initialDifficulty.reason}
      dueChallengeIds={adaptive.revision.dueChallengeIds}
      masteredChallengeIds={adaptive.revision.masteredChallengeIds}
      isRevisionMode={searchParams?.revision === "1"}
    />
  );
};
 
export default LessonIdPage;
