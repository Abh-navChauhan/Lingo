import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  seedSpanishCurriculum,
  SPANISH_CURRICULUM_SPEC,
} from "../lib/curriculum-seed.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

class InMemoryCurriculumDatabase {
  constructor() {
    this.courses = [];
    this.units = [];
    this.lessons = [];
    this.challenges = [];
    this.challengeOptions = [];

    // Pre-existing student data that MUST remain untouched
    this.userProgress = [
      { userId: "stu_1", userName: "Alice", activeCourseId: null, hearts: 5, points: 120 },
    ];
    this.userSubscription = [
      { id: 1, userId: "stu_1", stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1" },
    ];
    this.userEarnedPremium = [
      { id: 1, userId: "stu_1", isEligible: true, tier: "3_DAY_PRACTICE_BOOST" },
    ];
    this.userLearningSessions = [
      { id: 1, userId: "stu_1", lessonId: 999, topic: "Spanish Basics", accuracy: 90 },
    ];
    this.userQuestionAttempts = [
      { id: 1, userId: "stu_1", sessionId: 1, challengeId: 999, isCorrect: true, responseTimeMs: 4200 },
    ];

    this.seq = { c: 1, u: 1, l: 1, ch: 1, o: 1 };
    this.writeCount = 0;
  }

  asStore() {
    return {
      findCourseByTitle: async (title) =>
        this.courses.find((c) => c.title === title) ?? null,
      insertCourse: async (data) => {
        this.writeCount++;
        const row = { id: this.seq.c++, ...data };
        this.courses.push(row);
        return row;
      },
      findUnitsByCourse: async (courseId) =>
        this.units.filter((u) => u.courseId === courseId),
      insertUnit: async (data) => {
        this.writeCount++;
        const row = { id: this.seq.u++, ...data };
        this.units.push(row);
        return row;
      },
      findLessonsByUnit: async (unitId) =>
        this.lessons.filter((l) => l.unitId === unitId),
      insertLesson: async (data) => {
        this.writeCount++;
        const row = { id: this.seq.l++, ...data };
        this.lessons.push(row);
        return row;
      },
      findChallengesByLesson: async (lessonId) =>
        this.challenges.filter((ch) => ch.lessonId === lessonId),
      insertChallenge: async (data) => {
        this.writeCount++;
        const row = { id: this.seq.ch++, ...data };
        this.challenges.push(row);
        return row;
      },
      findOptionsByChallenge: async (challengeId) =>
        this.challengeOptions.filter((o) => o.challengeId === challengeId),
      insertOptions: async (rows) => {
        this.writeCount++;
        for (const r of rows) {
          this.challengeOptions.push({ id: this.seq.o++, ...r });
        }
      },
    };
  }
}

test("scripts/prod.ts contains zero DELETE, TRUNCATE, or DROP operations", () => {
  const prodSrc = fs.readFileSync(path.join(ROOT_DIR, "scripts", "prod.ts"), "utf-8");
  const seedLibSrc = fs.readFileSync(path.join(ROOT_DIR, "lib", "curriculum-seed.ts"), "utf-8");

  for (const src of [prodSrc, seedLibSrc]) {
    assert.doesNotMatch(src, /\.delete\s*\(/);
    assert.doesNotMatch(src, /\bTRUNCATE\s+(?:TABLE\s+)?["`\w]/i);
    assert.doesNotMatch(src, /\bDROP\s+TABLE\b/i);
  }
  // Drizzle store helper in scripts/prod.ts exposes ONLY query & insert (never delete)
  assert.match(prodSrc, /Pick<ReturnType<typeof drizzle<typeof schema>>, "query" \| "insert">/);
  assert.match(prodSrc, /db\.transaction\(/);
  assert.match(prodSrc, /--dry-run/);
});

test("First seed inserts exact Spanish curriculum; second seed is 100% idempotent; all student data preserved", async () => {
  const fakeDb = new InMemoryCurriculumDatabase();
  const snapshotBefore = JSON.stringify({
    userProgress: fakeDb.userProgress,
    userSubscription: fakeDb.userSubscription,
    userEarnedPremium: fakeDb.userEarnedPremium,
    userLearningSessions: fakeDb.userLearningSessions,
    userQuestionAttempts: fakeDb.userQuestionAttempts,
  });

  // 0. Dry-run performs zero writes
  const drySummary = await seedSpanishCurriculum(fakeDb.asStore(), { dryRun: true });
  assert.equal(drySummary.dryRun, true);
  assert.equal(fakeDb.writeCount, 0);
  assert.equal(fakeDb.courses.length, 0);
  assert.equal(drySummary.courses.inserted, 1);
  assert.equal(drySummary.units.inserted, 5);
  assert.equal(drySummary.lessons.inserted, 25);
  assert.equal(drySummary.challenges.inserted, 200);
  assert.equal(drySummary.challengeOptions.inserted, 600);

  // 1. First execution inserts expected curriculum
  const firstRun = await seedSpanishCurriculum(fakeDb.asStore(), { dryRun: false });
  assert.equal(firstRun.destructiveOperationsExecuted, 0);
  assert.equal(fakeDb.courses.length, 1);
  assert.equal(fakeDb.units.length, 5);
  assert.equal(fakeDb.lessons.length, 25);
  assert.equal(fakeDb.challenges.length, 200);
  assert.equal(fakeDb.challengeOptions.length, 600);

  const courseIdAfterFirst = fakeDb.courses[0].id;
  const writesAfterFirst = fakeDb.writeCount;

  // 2. Second execution creates ZERO duplicates and performs ZERO new inserts
  const secondRun = await seedSpanishCurriculum(fakeDb.asStore(), { dryRun: false });
  assert.equal(secondRun.courses.inserted, 0);
  assert.equal(secondRun.courses.reused, 1);
  assert.equal(secondRun.units.inserted, 0);
  assert.equal(secondRun.units.reused, 5);
  assert.equal(secondRun.lessons.inserted, 0);
  assert.equal(secondRun.lessons.reused, 25);
  assert.equal(secondRun.challenges.inserted, 0);
  assert.equal(secondRun.challenges.reused, 200);
  assert.equal(secondRun.challengeOptions.inserted, 0);
  assert.equal(secondRun.challengeOptions.reused, 600);
  assert.equal(fakeDb.writeCount, writesAfterFirst);
  assert.equal(fakeDb.courses[0].id, courseIdAfterFirst);

  // 3, 4, 5. Student progress, subscriptions, earned premium, learning sessions & question attempts preserved
  const snapshotAfter = JSON.stringify({
    userProgress: fakeDb.userProgress,
    userSubscription: fakeDb.userSubscription,
    userEarnedPremium: fakeDb.userEarnedPremium,
    userLearningSessions: fakeDb.userLearningSessions,
    userQuestionAttempts: fakeDb.userQuestionAttempts,
  });
  assert.equal(snapshotAfter, snapshotBefore);

  // 6. All challenge-option relationships remain valid
  for (const ch of fakeDb.challenges) {
    const opts = fakeDb.challengeOptions.filter((o) => o.challengeId === ch.id);
    assert.equal(opts.length, 3, `Challenge ${ch.id} should have 3 options`);
    const correctCount = opts.filter((o) => o.correct).length;
    assert.equal(correctCount, 1, `Challenge ${ch.id} should have exactly 1 correct option`);
  }

  // Verify curriculum covers all 5 canonical Spanish ML topics
  assert.equal(
    SPANISH_CURRICULUM_SPEC[0].units.map((u) => u.title).join(","),
    "Spanish Basics,Grammar & Verbs,Food & Dining,Travel & Places,Numbers & Time"
  );

  // Verify every lesson across all 5 units has a distinct set of questions
  const lessonSignatures = new Set();
  for (const unit of SPANISH_CURRICULUM_SPEC[0].units) {
    for (const lesson of unit.lessons) {
      const sig = lesson.challenges.map((c) => c.question).join("|");
      assert.ok(
        !lessonSignatures.has(sig),
        `Duplicate question set found in ${unit.title} -> ${lesson.title}`
      );
      lessonSignatures.add(sig);
    }
  }
  assert.equal(lessonSignatures.size, 25);

  // Easy & Medium SELECT questions (order <= 6) include valid local reference images; Hard/ASSIST questions have no images
  for (const unit of SPANISH_CURRICULUM_SPEC[0].units) {
    for (const lesson of unit.lessons) {
      for (const ch of lesson.challenges) {
        const shouldHaveImage = ch.order <= 6 && ch.type === "SELECT";
        if (shouldHaveImage) {
          for (const opt of ch.options) {
            assert.ok(
              opt.imageSrc,
              `Easy/Medium option "${opt.text}" in ${unit.title} -> ${lesson.title} Q${ch.order} must have a reference image`
            );
            const imgPath = path.join(ROOT_DIR, "public", opt.imageSrc.replace(/^\//, ""));
            assert.ok(fs.existsSync(imgPath), `Missing image asset: ${opt.imageSrc}`);
          }
        } else {
          for (const opt of ch.options) {
            assert.equal(
              opt.imageSrc ?? null,
              null,
              `Hard/ASSIST option "${opt.text}" in ${unit.title} -> ${lesson.title} Q${ch.order} should not show an image`
            );
          }
        }
      }
    }
  }
});
