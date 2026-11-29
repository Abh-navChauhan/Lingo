/**
 * NON-DESTRUCTIVE, IDEMPOTENT SPANISH CURRICULUM SEEDER
 * ------------------------------------------------------
 * Preserves all existing users, progress, subscriptions, earned premium,
 * learning sessions, and question attempts. Never executes DELETE, TRUNCATE,
 * or DROP. Inserts only missing courses, units, lessons, challenges, and
 * challenge options using natural identifiers.
 */

export interface CourseSpec {
  title: string;
  imageSrc: string;
  units: UnitSpec[];
}

export interface UnitSpec {
  title: string;
  description: string;
  order: number;
  lessons: LessonSpec[];
}

export interface LessonSpec {
  title: string;
  order: number;
  challenges: ChallengeSpec[];
}

export interface ChallengeSpec {
  type: "SELECT" | "ASSIST";
  question: string;
  order: number;
  options: ChallengeOptionSpec[];
}

export interface ChallengeOptionSpec {
  text: string;
  correct: boolean;
  imageSrc?: string | null;
  audioSrc?: string | null;
}

const DEFAULT_CHALLENGES: ChallengeSpec[] = [
  {
    type: "SELECT",
    question: 'Which one of these is "the man"?',
    order: 1,
    options: [
      { text: "el hombre", correct: true, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
      { text: "la mujer", correct: false, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el chico", correct: false, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the woman"?',
    order: 2,
    options: [
      { text: "la mujer", correct: true, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el chico", correct: false, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the boy"?',
    order: 3,
    options: [
      { text: "la mujer", correct: false, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
      { text: "el chico", correct: true, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "ASSIST",
    question: '"the man"',
    order: 4,
    options: [
      { text: "la mujer", correct: false, audioSrc: "/es_woman.mp3" },
      { text: "el hombre", correct: true, audioSrc: "/es_man.mp3" },
      { text: "el chico", correct: false, audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the zombie"?',
    order: 5,
    options: [
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
      { text: "la mujer", correct: false, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el zombie", correct: true, imageSrc: "/zombie.svg", audioSrc: "/es_zombie.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the robot"?',
    order: 6,
    options: [
      { text: "el robot", correct: true, imageSrc: "/robot.svg", audioSrc: "/es_robot.mp3" },
      { text: "el zombie", correct: false, imageSrc: "/zombie.svg", audioSrc: "/es_zombie.mp3" },
      { text: "el chico", correct: false, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the girl"?',
    order: 7,
    options: [
      { text: "la nina", correct: true, imageSrc: "/girl.svg", audioSrc: "/es_girl.mp3" },
      { text: "el zombie", correct: false, imageSrc: "/zombie.svg", audioSrc: "/es_zombie.mp3" },
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
    ],
  },
  {
    type: "ASSIST",
    question: '"the zombie"',
    order: 8,
    options: [
      { text: "la mujer", correct: false, audioSrc: "/es_woman.mp3" },
      { text: "el zombie", correct: true, audioSrc: "/es_zombie.mp3" },
      { text: "el chico", correct: false, audioSrc: "/es_boy.mp3" },
    ],
  },
];

const DEFAULT_LESSONS: LessonSpec[] = [
  { title: "Nouns", order: 1, challenges: DEFAULT_CHALLENGES },
  { title: "Verbs", order: 2, challenges: DEFAULT_CHALLENGES },
  { title: "Adjectives", order: 3, challenges: DEFAULT_CHALLENGES },
  { title: "Phrases", order: 4, challenges: DEFAULT_CHALLENGES },
  { title: "Sentences", order: 5, challenges: DEFAULT_CHALLENGES },
];

export const SPANISH_CURRICULUM_SPEC: CourseSpec[] = [
  {
    title: "Spanish",
    imageSrc: "/es.svg",
    units: [
      {
        title: "Spanish Basics",
        description: "Learn foundational Spanish vocabulary and phrases",
        order: 1,
        lessons: DEFAULT_LESSONS,
      },
      {
        title: "Grammar & Verbs",
        description: "Practice intermediate Spanish grammar and verbs",
        order: 2,
        lessons: DEFAULT_LESSONS,
      },
    ],
  },
];

export interface ExistingCourse {
  id: number;
  title: string;
}
export interface ExistingUnit {
  id: number;
  courseId: number;
  title: string;
  order: number;
}
export interface ExistingLesson {
  id: number;
  unitId: number;
  title: string;
  order: number;
}
export interface ExistingChallenge {
  id: number;
  lessonId: number;
  question: string;
  order: number;
}
export interface ExistingChallengeOption {
  id: number;
  challengeId: number;
  text: string;
}

export interface CurriculumSeedStore {
  findCourseByTitle(title: string): Promise<ExistingCourse | null>;
  insertCourse(data: { title: string; imageSrc: string }): Promise<ExistingCourse>;

  findUnitsByCourse(courseId: number): Promise<ExistingUnit[]>;
  insertUnit(data: {
    courseId: number;
    title: string;
    description: string;
    order: number;
  }): Promise<ExistingUnit>;

  findLessonsByUnit(unitId: number): Promise<ExistingLesson[]>;
  insertLesson(data: {
    unitId: number;
    title: string;
    order: number;
  }): Promise<ExistingLesson>;

  findChallengesByLesson(lessonId: number): Promise<ExistingChallenge[]>;
  insertChallenge(data: {
    lessonId: number;
    type: "SELECT" | "ASSIST";
    question: string;
    order: number;
  }): Promise<ExistingChallenge>;

  findOptionsByChallenge(challengeId: number): Promise<ExistingChallengeOption[]>;
  insertOptions(
    rows: Array<{
      challengeId: number;
      text: string;
      correct: boolean;
      imageSrc?: string | null;
      audioSrc?: string | null;
    }>
  ): Promise<void>;
}

export interface SeedSummary {
  dryRun: boolean;
  destructiveOperationsExecuted: 0;
  courses: { inserted: number; reused: number };
  units: { inserted: number; reused: number };
  lessons: { inserted: number; reused: number };
  challenges: { inserted: number; reused: number };
  challengeOptions: { inserted: number; reused: number };
  plannedOperations: string[];
}

export async function seedSpanishCurriculum(
  store: CurriculumSeedStore,
  options: { dryRun?: boolean; curriculum?: CourseSpec[] } = {}
): Promise<SeedSummary> {
  const dryRun = Boolean(options.dryRun);
  const curriculum = options.curriculum ?? SPANISH_CURRICULUM_SPEC;

  const summary: SeedSummary = {
    dryRun,
    destructiveOperationsExecuted: 0,
    courses: { inserted: 0, reused: 0 },
    units: { inserted: 0, reused: 0 },
    lessons: { inserted: 0, reused: 0 },
    challenges: { inserted: 0, reused: 0 },
    challengeOptions: { inserted: 0, reused: 0 },
    plannedOperations: [],
  };

  let virtualId = -1;

  for (const courseSpec of curriculum) {
    let course = await store.findCourseByTitle(courseSpec.title);
    if (course) {
      summary.courses.reused += 1;
      summary.plannedOperations.push(`REUSE course "${courseSpec.title}" (id=${course.id})`);
    } else {
      summary.courses.inserted += 1;
      summary.plannedOperations.push(`INSERT course "${courseSpec.title}"`);
      if (dryRun) {
        course = { id: virtualId--, title: courseSpec.title };
      } else {
        course = await store.insertCourse({
          title: courseSpec.title,
          imageSrc: courseSpec.imageSrc,
        });
      }
    }

    const existingUnits =
      course.id > 0 ? await store.findUnitsByCourse(course.id) : [];

    for (const unitSpec of courseSpec.units) {
      let unit =
        existingUnits.find(
          (u) => u.title === unitSpec.title || u.order === unitSpec.order
        ) ?? null;

      if (unit) {
        summary.units.reused += 1;
        summary.plannedOperations.push(
          `REUSE unit "${unit.title}" (order=${unit.order}, id=${unit.id})`
        );
      } else {
        summary.units.inserted += 1;
        summary.plannedOperations.push(
          `INSERT unit "${unitSpec.title}" (order=${unitSpec.order}) under course "${courseSpec.title}"`
        );
        if (dryRun) {
          unit = {
            id: virtualId--,
            courseId: course.id,
            title: unitSpec.title,
            order: unitSpec.order,
          };
        } else {
          unit = await store.insertUnit({
            courseId: course.id,
            title: unitSpec.title,
            description: unitSpec.description,
            order: unitSpec.order,
          });
          existingUnits.push(unit);
        }
      }

      const existingLessons =
        unit.id > 0 ? await store.findLessonsByUnit(unit.id) : [];

      for (const lessonSpec of unitSpec.lessons) {
        let lesson =
          existingLessons.find(
            (l) => l.order === lessonSpec.order || l.title === lessonSpec.title
          ) ?? null;

        if (lesson) {
          summary.lessons.reused += 1;
        } else {
          summary.lessons.inserted += 1;
          summary.plannedOperations.push(
            `INSERT lesson "${lessonSpec.title}" (order=${lessonSpec.order}) under unit "${unitSpec.title}"`
          );
          if (dryRun) {
            lesson = {
              id: virtualId--,
              unitId: unit.id,
              title: lessonSpec.title,
              order: lessonSpec.order,
            };
          } else {
            lesson = await store.insertLesson({
              unitId: unit.id,
              title: lessonSpec.title,
              order: lessonSpec.order,
            });
            existingLessons.push(lesson);
          }
        }

        const existingChallenges =
          lesson.id > 0 ? await store.findChallengesByLesson(lesson.id) : [];

        for (const chSpec of lessonSpec.challenges) {
          let challenge =
            existingChallenges.find(
              (c) => c.order === chSpec.order || c.question === chSpec.question
            ) ?? null;

          if (challenge) {
            summary.challenges.reused += 1;
          } else {
            summary.challenges.inserted += 1;
            if (dryRun) {
              challenge = {
                id: virtualId--,
                lessonId: lesson.id,
                question: chSpec.question,
                order: chSpec.order,
              };
            } else {
              challenge = await store.insertChallenge({
                lessonId: lesson.id,
                type: chSpec.type,
                question: chSpec.question,
                order: chSpec.order,
              });
              existingChallenges.push(challenge);
            }
          }

          const existingOpts =
            challenge.id > 0
              ? await store.findOptionsByChallenge(challenge.id)
              : [];
          const existingTexts = new Set(existingOpts.map((o) => o.text));

          const missingOpts = chSpec.options.filter(
            (opt) => !existingTexts.has(opt.text)
          );
          summary.challengeOptions.reused +=
            chSpec.options.length - missingOpts.length;

          if (missingOpts.length > 0) {
            summary.challengeOptions.inserted += missingOpts.length;
            if (!dryRun) {
              await store.insertOptions(
                missingOpts.map((opt) => ({
                  challengeId: challenge!.id,
                  text: opt.text,
                  correct: opt.correct,
                  imageSrc: opt.imageSrc ?? null,
                  audioSrc: opt.audioSrc ?? null,
                }))
              );
            }
          }
        }
      }
    }
  }

  return summary;
}
