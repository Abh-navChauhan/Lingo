import "dotenv/config";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "../db/schema";
import { SPANISH_CURRICULUM_SPEC } from "../lib/curriculum-seed";

/**
 * NON-DESTRUCTIVE IN-PLACE LESSON CONTENT UPDATER
 * -----------------------------------------------
 * Updates existing Unit 1 & Unit 2 lessons/challenges/options in place so every
 * single lesson across all 5 Spanish units has unique, topic-appropriate Spanish
 * questions — while preserving all challenge IDs, user progress, sessions, and
 * question attempts (ZERO DELETE / TRUNCATE / DROP operations).
 */
const main = async () => {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    const spanishSpec = SPANISH_CURRICULUM_SPEC.find((c) => c.title === "Spanish");
    if (!spanishSpec) throw new Error("Spanish spec missing");

    const course = await db.query.courses.findFirst({
      where: eq(schema.courses.title, "Spanish"),
    });
    if (!course) throw new Error("Spanish course not found in database");

    let lessonsUpdated = 0;
    let challengesUpdated = 0;
    let optionsUpdated = 0;

    await db.transaction(async (tx) => {
      const dbUnits = await tx.query.units.findMany({
        where: eq(schema.units.courseId, course.id),
        orderBy: [asc(schema.units.order)],
      });

      for (const unitSpec of spanishSpec.units) {
        const dbUnit = dbUnits.find(
          (u) => u.order === unitSpec.order || u.title === unitSpec.title
        );
        if (!dbUnit) continue;

        const dbLessons = await tx.query.lessons.findMany({
          where: eq(schema.lessons.unitId, dbUnit.id),
          orderBy: [asc(schema.lessons.order)],
        });

        for (const lessonSpec of unitSpec.lessons) {
          const dbLesson = dbLessons.find((l) => l.order === lessonSpec.order);
          if (!dbLesson) continue;

          if (dbLesson.title !== lessonSpec.title) {
            await tx
              .update(schema.lessons)
              .set({ title: lessonSpec.title })
              .where(eq(schema.lessons.id, dbLesson.id));
            lessonsUpdated += 1;
          }

          const dbChallenges = await tx.query.challenges.findMany({
            where: eq(schema.challenges.lessonId, dbLesson.id),
            orderBy: [asc(schema.challenges.order)],
          });

          for (const chSpec of lessonSpec.challenges) {
            const dbChallenge = dbChallenges.find((c) => c.order === chSpec.order);
            if (!dbChallenge) continue;

            if (
              dbChallenge.question !== chSpec.question ||
              dbChallenge.type !== chSpec.type
            ) {
              await tx
                .update(schema.challenges)
                .set({ type: chSpec.type, question: chSpec.question })
                .where(eq(schema.challenges.id, dbChallenge.id));
              challengesUpdated += 1;
            }

            const dbOptions = await tx.query.challengeOptions.findMany({
              where: eq(schema.challengeOptions.challengeId, dbChallenge.id),
              orderBy: [asc(schema.challengeOptions.id)],
            });

            for (let i = 0; i < chSpec.options.length && i < dbOptions.length; i++) {
              const optSpec = chSpec.options[i];
              const dbOpt = dbOptions[i];
              const nextImg = optSpec.imageSrc ?? null;
              const nextAudio = optSpec.audioSrc ?? null;

              if (
                dbOpt.text !== optSpec.text ||
                dbOpt.correct !== optSpec.correct ||
                (dbOpt.imageSrc ?? null) !== nextImg ||
                (dbOpt.audioSrc ?? null) !== nextAudio
              ) {
                await tx
                  .update(schema.challengeOptions)
                  .set({
                    text: optSpec.text,
                    correct: optSpec.correct,
                    imageSrc: nextImg,
                    audioSrc: nextAudio,
                  })
                  .where(eq(schema.challengeOptions.id, dbOpt.id));
                optionsUpdated += 1;
              }
            }
          }
        }
      }
    });

    console.log(
      `[OK] In-place non-destructive lesson sync complete: lessonsUpdated=${lessonsUpdated}, challengesUpdated=${challengesUpdated}, optionsUpdated=${optionsUpdated}`
    );
  } finally {
    await pool.end();
  }
};

main().catch((err) => {
  console.error("[ERROR]", err);
  process.exit(1);
});
