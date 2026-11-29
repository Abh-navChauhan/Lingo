import "dotenv/config";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "../db/schema";
import {
  seedSpanishCurriculum,
  type CurriculumSeedStore,
} from "../lib/curriculum-seed";

function createDrizzleStore(
  dbClient: Pick<ReturnType<typeof drizzle<typeof schema>>, "query" | "insert">
): CurriculumSeedStore {
  return {
    async findCourseByTitle(title) {
      const found = await dbClient.query.courses.findFirst({
        where: eq(schema.courses.title, title),
        columns: { id: true, title: true },
      });
      return found ?? null;
    },
    async insertCourse(data) {
      const [inserted] = await dbClient
        .insert(schema.courses)
        .values(data)
        .returning({ id: schema.courses.id, title: schema.courses.title });
      return inserted;
    },
    async findUnitsByCourse(courseId) {
      return dbClient.query.units.findMany({
        where: eq(schema.units.courseId, courseId),
        columns: { id: true, courseId: true, title: true, order: true },
      });
    },
    async insertUnit(data) {
      const [inserted] = await dbClient
        .insert(schema.units)
        .values(data)
        .returning({
          id: schema.units.id,
          courseId: schema.units.courseId,
          title: schema.units.title,
          order: schema.units.order,
        });
      return inserted;
    },
    async findLessonsByUnit(unitId) {
      return dbClient.query.lessons.findMany({
        where: eq(schema.lessons.unitId, unitId),
        columns: { id: true, unitId: true, title: true, order: true },
      });
    },
    async insertLesson(data) {
      const [inserted] = await dbClient
        .insert(schema.lessons)
        .values(data)
        .returning({
          id: schema.lessons.id,
          unitId: schema.lessons.unitId,
          title: schema.lessons.title,
          order: schema.lessons.order,
        });
      return inserted;
    },
    async findChallengesByLesson(lessonId) {
      return dbClient.query.challenges.findMany({
        where: eq(schema.challenges.lessonId, lessonId),
        columns: { id: true, lessonId: true, question: true, order: true },
      });
    },
    async insertChallenge(data) {
      const [inserted] = await dbClient
        .insert(schema.challenges)
        .values(data)
        .returning({
          id: schema.challenges.id,
          lessonId: schema.challenges.lessonId,
          question: schema.challenges.question,
          order: schema.challenges.order,
        });
      return inserted;
    },
    async findOptionsByChallenge(challengeId) {
      return dbClient.query.challengeOptions.findMany({
        where: eq(schema.challengeOptions.challengeId, challengeId),
        columns: { id: true, challengeId: true, text: true },
      });
    },
    async insertOptions(rows) {
      await dbClient.insert(schema.challengeOptions).values(rows);
    },
  };
}

const main = async () => {
  const dryRun = process.argv.includes("--dry-run");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    console.log(
      dryRun
        ? "[DRY-RUN] Inspecting Spanish curriculum state (NO database writes will occur)..."
        : "[SEED] Running non-destructive, idempotent Spanish curriculum seed inside transaction..."
    );

    const summary = dryRun
      ? await seedSpanishCurriculum(createDrizzleStore(db), { dryRun: true })
      : await db.transaction(async (tx) => {
          return seedSpanishCurriculum(createDrizzleStore(tx), { dryRun: false });
        });

    console.log("Summary:", JSON.stringify({
      dryRun: summary.dryRun,
      destructiveOperationsExecuted: summary.destructiveOperationsExecuted,
      courses: summary.courses,
      units: summary.units,
      lessons: summary.lessons,
      challenges: summary.challenges,
      challengeOptions: summary.challengeOptions,
    }, null, 2));

    if (dryRun) {
      console.log(`Planned operations (${summary.plannedOperations.length} steps):`);
      for (const op of summary.plannedOperations) {
        console.log(`  - ${op}`);
      }
      console.log("[DRY-RUN] Confirmed: 0 DELETE, 0 TRUNCATE, 0 DROP, and 0 writes executed.");
    } else {
      console.log("[OK] Non-destructive curriculum seed committed successfully.");
    }
  } finally {
    await pool.end();
  }
};

main().catch((error) => {
  console.error("Curriculum seeding failed:", error);
  process.exit(1);
});
