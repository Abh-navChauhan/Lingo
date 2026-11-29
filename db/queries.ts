import { cache } from "react";
import { and, eq, desc } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";

import db from "@/db/drizzle";
import { 
  challengeProgress,
  courses, 
  lessons, 
  units, 
  userProgress,
  userLearningSessions,
  userQuestionAttempts,
  independentAssessments,
  userEarnedPremium
} from "@/db/schema";
import { evaluateMeritPremiumFromSessions } from "@/lib/merit-premium";

export const getUserProgress = cache(async () => {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  const data = await db.query.userProgress.findFirst({
    where: eq(userProgress.userId, userId),
    with: {
      activeCourse: true,
    },
  });

  return data;
});

export const getUnits = cache(async () => {
  const { userId } = await auth();
  const userProgress = await getUserProgress();

  if (!userId || !userProgress?.activeCourseId) {
    return [];
  }

  const data = await db.query.units.findMany({
    orderBy: (units, { asc }) => [asc(units.order)],
    where: eq(units.courseId, userProgress.activeCourseId),
    with: {
      lessons: {
        orderBy: (lessons, { asc }) => [asc(lessons.order)],
        with: {
          challenges: {
            orderBy: (challenges, { asc }) => [asc(challenges.order)],
            with: {
              challengeProgress: {
                where: eq(
                  challengeProgress.userId,
                  userId,
                ),
              },
            },
          },
        },
      },
    },
  });

  const normalizedData = data.map((unit) => {
    const lessonsWithCompletedStatus = unit.lessons.map((lesson) => {
      if (
        lesson.challenges.length === 0
      ) {
        return { ...lesson, completed: false };
      }

      const allCompletedChallenges = lesson.challenges.every((challenge) => {
        return challenge.challengeProgress
          && challenge.challengeProgress.length > 0
          && challenge.challengeProgress.every((progress) => progress.completed);
      });

      return { ...lesson, completed: allCompletedChallenges };
    });

    return { ...unit, lessons: lessonsWithCompletedStatus };
  });

  return normalizedData;
});

export const getCourses = cache(async () => {
  const data = await db.query.courses.findMany();

  return data;
});

export const getCourseById = cache(async (courseId: number) => {
  const data = await db.query.courses.findFirst({
    where: eq(courses.id, courseId),
    with: {
      units: {
        orderBy: (units, { asc }) => [asc(units.order)],
        with: {
          lessons: {
            orderBy: (lessons, { asc }) => [asc(lessons.order)],
          },
        },
      },
    },
  });

  return data;
});

export const getCourseProgress = cache(async () => {
  const { userId } = await auth();
  const userProgress = await getUserProgress();

  if (!userId || !userProgress?.activeCourseId) {
    return null;
  }

  const unitsInActiveCourse = await db.query.units.findMany({
    orderBy: (units, { asc }) => [asc(units.order)],
    where: eq(units.courseId, userProgress.activeCourseId),
    with: {
      lessons: {
        orderBy: (lessons, { asc }) => [asc(lessons.order)],
        with: {
          unit: true,
          challenges: {
            with: {
              challengeProgress: {
                where: eq(challengeProgress.userId, userId),
              },
            },
          },
        },
      },
    },
  });

  const firstUncompletedLesson = unitsInActiveCourse
    .flatMap((unit) => unit.lessons)
    .find((lesson) => {
      return lesson.challenges.some((challenge) => {
        return !challenge.challengeProgress 
          || challenge.challengeProgress.length === 0 
          || challenge.challengeProgress.some((progress) => progress.completed === false)
      });
    });

  return {
    activeLesson: firstUncompletedLesson,
    activeLessonId: firstUncompletedLesson?.id,
  };
});

export const getLesson = cache(async (id?: number) => {
  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  const courseProgress = await getCourseProgress();

  const lessonId = id || courseProgress?.activeLessonId;

  if (!lessonId) {
    return null;
  }

  const data = await db.query.lessons.findFirst({
    where: eq(lessons.id, lessonId),
    with: {
      challenges: {
        orderBy: (challenges, { asc }) => [asc(challenges.order)],
        with: {
          challengeOptions: true,
          challengeProgress: {
            where: eq(challengeProgress.userId, userId),
          },
        },
      },
    },
  });

  if (!data || !data.challenges) {
    return null;
  }

  const normalizedChallenges = data.challenges.map((challenge) => {
    const completed = challenge.challengeProgress 
      && challenge.challengeProgress.length > 0
      && challenge.challengeProgress.every((progress) => progress.completed)

    return { ...challenge, completed };
  });

  return { ...data, challenges: normalizedChallenges }
});

export const getLessonPercentage = cache(async () => {
  const courseProgress = await getCourseProgress();

  if (!courseProgress?.activeLessonId) {
    return 0;
  }

  const lesson = await getLesson(courseProgress.activeLessonId);

  if (!lesson) {
    return 0;
  }

  const completedChallenges = lesson.challenges
    .filter((challenge) => challenge.completed);
  const percentage = Math.round(
    (completedChallenges.length / lesson.challenges.length) * 100,
  );

  return percentage;
});

// Merit-based 'Earn Your Premium' check (verifies genuine observed session evidence)
export const getUserSubscription = cache(async () => {
  const { userId } = await auth();

  if (!userId) return null;

  const [earned, sessions] = await Promise.all([
    db.query.userEarnedPremium.findFirst({
      where: eq(userEarnedPremium.userId, userId),
    }),
    getUserLearningSessions(),
  ]);

  const meritEval = evaluateMeritPremiumFromSessions(sessions);
  const hasUnexpiredClaim = Boolean(
    earned && earned.isEligible && earned.expiresAt && earned.expiresAt.getTime() > Date.now()
  );
  const isActive = hasUnexpiredClaim && meritEval.isEligible;

  return {
    isActive,
    hasLegacyUnverifiedRow: hasUnexpiredClaim && !meritEval.isEligible,
    tier: isActive ? earned!.tier : meritEval.tier,
    expiresAt: isActive ? earned!.expiresAt : null,
    legacyExpiresAt: earned?.expiresAt || null,
    predictedMastery: earned?.predictedMastery || "Beginner",
    unlockedReason: meritEval.explanation,
    progressPercentage: meritEval.progressPercentage,
  };
});

export const getUserEarnedPremium = cache(async () => {
  const { userId } = await auth();
  if (!userId) return null;

  const earned = await db.query.userEarnedPremium.findFirst({
    where: eq(userEarnedPremium.userId, userId),
  });

  return earned || null;
});

export const getUserLearningSessions = cache(async () => {
  const { userId } = await auth();
  if (!userId) return [];

  const sessions = await db.query.userLearningSessions.findMany({
    where: eq(userLearningSessions.userId, userId),
    orderBy: [desc(userLearningSessions.completedAt)],
    limit: 50,
  });

  return sessions;
});

export const getUserQuestionAttempts = cache(async (sessionId?: number) => {
  const { userId } = await auth();
  if (!userId) return [];

  const whereClause = sessionId
    ? and(
        eq(userQuestionAttempts.userId, userId),
        eq(userQuestionAttempts.sessionId, sessionId)
      )
    : eq(userQuestionAttempts.userId, userId);

  return db.query.userQuestionAttempts.findMany({
    where: whereClause,
    orderBy: [desc(userQuestionAttempts.answeredAt)],
    limit: 200,
  });
});

export const getUserIndependentAssessments = cache(async () => {
  const { userId } = await auth();
  if (!userId) return [];

  return db.query.independentAssessments.findMany({
    where: eq(independentAssessments.userId, userId),
    orderBy: [desc(independentAssessments.assessedAt)],
    limit: 50,
  });
});

export const getAllIndependentAssessmentsForAdmin = cache(async (limit = 100) => {
  return db.query.independentAssessments.findMany({
    orderBy: [desc(independentAssessments.assessedAt)],
    limit,
  });
});

export const getAllRealLearningSessionsForAdmin = cache(async (limit = 100) => {
  const sessions = await db.query.userLearningSessions.findMany({
    orderBy: [desc(userLearningSessions.completedAt)],
    limit,
  });

  return sessions;
});

export const getTopTenUsers = cache(async () => {
  const { userId } = await auth();

  if (!userId) {
    return [];
  }

  const data = await db.query.userProgress.findMany({
    orderBy: (userProgress, { desc }) => [desc(userProgress.points)],
    limit: 10,
    columns: {
      userId: true,
      userName: true,
      userImageSrc: true,
      points: true,
    },
  });

  return data;
});
