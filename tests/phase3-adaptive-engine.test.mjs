import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyChallengeDifficulty,
  computeInitialDifficulty,
  updateDifficultyAfterAnswer,
  selectNextAdaptiveChallenge,
  buildSpacedRevisionSchedule,
  buildPersonalizedLearningPath,
} from "../lib/adaptive-engine.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const sampleChallenges = [
  { id: 1, lessonId: 10, type: "SELECT", question: "el hombre", order: 1 },
  { id: 2, lessonId: 10, type: "SELECT", question: "la mujer", order: 2 },
  { id: 3, lessonId: 10, type: "SELECT", question: "el niño", order: 4 },
  { id: 4, lessonId: 10, type: "SELECT", question: "la niña", order: 5 },
  { id: 5, lessonId: 10, type: "ASSIST", question: "yo soy", order: 8 },
];

const sampleUnits = [
  {
    id: 1,
    title: "Unit 1",
    description: "Greetings & Basics",
    order: 1,
    lessons: [
      {
        id: 10,
        title: "Basic Greetings",
        order: 1,
        completed: true,
        challenges: sampleChallenges,
      },
      {
        id: 11,
        title: "Common Phrases",
        order: 2,
        completed: false,
        challenges: [
          { id: 6, lessonId: 11, type: "SELECT", question: "buenos días", order: 1 },
          { id: 7, lessonId: 11, type: "ASSIST", question: "mucho gusto", order: 7 },
        ],
      },
    ],
  },
];

test("Adaptive difficulty safely starts cold-start learners on Easy and scales with observed metrics", () => {
  const coldStart = computeInitialDifficulty([], []);
  assert.equal(coldStart.difficulty, "Easy");
  assert.match(coldStart.reason.toLowerCase(), /easy/);

  const strongLearner = computeInitialDifficulty(
    [
      {
        topic: "Spanish Basics",
        accuracy: 92,
        avgResponseTime: 8,
        avgResponseTimeMs: 8000,
        completedAt: "2026-11-29T10:00:00Z",
      },
      {
        topic: "Spanish Greetings",
        accuracy: 88,
        avgResponseTime: 9,
        avgResponseTimeMs: 9000,
        completedAt: "2026-11-28T10:00:00Z",
      },
    ],
    []
  );
  assert.equal(strongLearner.difficulty, "Hard");

  const strugglingLearner = computeInitialDifficulty(
    [
      {
        topic: "Spanish Basics",
        accuracy: 45,
        avgResponseTime: 22,
        avgResponseTimeMs: 22000,
        completedAt: "2026-11-29T10:00:00Z",
      },
    ],
    []
  );
  assert.equal(strugglingLearner.difficulty, "Easy");
});

test("Real-time adaptation steps up on quick accurate streaks and steps down on struggles", () => {
  let state = {
    difficulty: "Easy",
    consecutiveCorrect: 0,
    consecutiveMistakes: 0,
    recentAnswers: [],
    reason: "Starting on Easy.",
  };

  state = updateDifficultyAfterAnswer(state, {
    challengeId: 1,
    isFirstTryCorrect: true,
    responseTimeMs: 4200,
  });
  assert.equal(state.difficulty, "Easy");

  state = updateDifficultyAfterAnswer(state, {
    challengeId: 2,
    isFirstTryCorrect: true,
    responseTimeMs: 4500,
  });
  assert.equal(state.difficulty, "Medium");

  // Two mistakes drop Medium back to Easy
  state = updateDifficultyAfterAnswer(state, {
    challengeId: 3,
    isFirstTryCorrect: false,
    responseTimeMs: 14000,
  });
  state = updateDifficultyAfterAnswer(state, {
    challengeId: 4,
    isFirstTryCorrect: false,
    responseTimeMs: 18000,
  });
  assert.equal(state.difficulty, "Easy");

  // Slow struggle drops Hard -> Medium immediately
  const hardState = updateDifficultyAfterAnswer(
    {
      difficulty: "Hard",
      consecutiveCorrect: 2,
      consecutiveMistakes: 0,
      recentAnswers: [],
      reason: "Strong streak.",
    },
    {
      challengeId: 5,
      isFirstTryCorrect: false,
      responseTimeMs: 28000,
    }
  );
  assert.equal(hardState.difficulty, "Medium");
});

test("selectNextAdaptiveChallenge prioritizes target tier and due revision items without dropping remaining challenges", () => {
  assert.equal(classifyChallengeDifficulty(sampleChallenges[0]), "Easy");
  assert.equal(classifyChallengeDifficulty(sampleChallenges[2]), "Medium");
  assert.equal(classifyChallengeDifficulty(sampleChallenges[4]), "Hard");

  const pickedHard = selectNextAdaptiveChallenge(sampleChallenges, "Hard", [], []);
  assert.equal(pickedHard.challenge?.id, 5);
  assert.equal(pickedHard.actualDifficulty, "Hard");

  const pickedRevision = selectNextAdaptiveChallenge(sampleChallenges, "Medium", [4], [3]);
  assert.equal(pickedRevision.challenge?.id, 4);
  assert.equal(pickedRevision.isRevisionItem, true);

  // Exhausting all challenges always completes every item cleanly
  let remaining = [...sampleChallenges];
  const seen = [];
  while (remaining.length > 0) {
    const next = selectNextAdaptiveChallenge(remaining, "Medium", [], []);
    assert.ok(next.challenge);
    seen.push(next.challenge.id);
    remaining = remaining.filter((c) => c.id !== next.challenge.id);
  }
  assert.equal(seen.length, sampleChallenges.length);
});

test("Spaced vocabulary revision prioritizes mistakes/weak topics and marks sustained clean streaks mastered", () => {
  const nowMs = Date.parse("2026-11-30T12:00:00Z");
  const attempts = [
    // Item 1: mistake most recently -> due now
    {
      challengeId: 1,
      lessonId: 10,
      topic: "Spanish Basics",
      isCorrect: false,
      responseTimeMs: 9000,
      attemptNumber: 1,
      answeredAt: "2026-11-30T11:30:00Z",
    },
    // Item 2: 3 consecutive fast first-try clean answers recently -> mastered
    {
      challengeId: 2,
      lessonId: 10,
      topic: "Spanish Basics",
      isCorrect: true,
      responseTimeMs: 3200,
      attemptNumber: 1,
      answeredAt: "2026-11-28T10:00:00Z",
    },
    {
      challengeId: 2,
      lessonId: 10,
      topic: "Spanish Basics",
      isCorrect: true,
      responseTimeMs: 3100,
      attemptNumber: 1,
      answeredAt: "2026-11-29T10:00:00Z",
    },
    {
      challengeId: 2,
      lessonId: 10,
      topic: "Spanish Basics",
      isCorrect: true,
      responseTimeMs: 2900,
      attemptNumber: 1,
      answeredAt: "2026-11-30T10:00:00Z",
    },
  ];

  const schedule = buildSpacedRevisionSchedule(
    attempts,
    sampleUnits,
    [
      {
        topic: "Spanish Basics",
        accuracy: 58,
        avgResponseTime: 11,
        avgResponseTimeMs: 11000,
        completedAt: "2026-11-30T11:35:00Z",
      },
    ],
    nowMs
  );

  assert.ok(schedule.dueChallengeIds.includes(1));
  assert.ok(schedule.masteredChallengeIds.includes(2));
  assert.ok(!schedule.dueChallengeIds.includes(2));
  assert.equal(schedule.weakTopics[0]?.topic, "Spanish Basics");
});

test("Personalized learning path prioritizes due revision / weak areas without blocking curriculum progression", () => {
  const nowMs = Date.parse("2026-11-30T12:00:00Z");
  const revision = buildSpacedRevisionSchedule(
    [
      {
        challengeId: 1,
        lessonId: 10,
        topic: "Spanish Basics",
        isCorrect: false,
        responseTimeMs: 10000,
        attemptNumber: 1,
        answeredAt: "2026-11-30T11:00:00Z",
      },
    ],
    sampleUnits,
    [
      {
        topic: "Spanish Basics",
        accuracy: 60,
        avgResponseTime: 12,
        avgResponseTimeMs: 12000,
        completedAt: "2026-11-30T11:05:00Z",
      },
    ],
    nowMs
  );

  const pathRec = buildPersonalizedLearningPath({
    units: sampleUnits,
    pastSessions: [
      {
        topic: "Spanish Basics",
        accuracy: 60,
        avgResponseTime: 12,
        avgResponseTimeMs: 12000,
        completedAt: "2026-11-30T11:05:00Z",
      },
    ],
    revision,
    activeLessonId: 11,
  });

  assert.equal(pathRec.primaryActionType, "SMART_REVISION");
  assert.equal(pathRec.targetHref, "/lesson/10?revision=1");
  // Must keep next uncompleted curriculum lesson accessible
  assert.equal(pathRec.secondaryHref, "/lesson/11");
  assert.equal(pathRec.nextCurriculumLesson?.id, 11);
});

test("Phase 3 UI and lesson pages wire adaptive engine cleanly without breaking telemetry", () => {
  const quizSrc = fs.readFileSync(path.join(rootDir, "app/lesson/quiz.tsx"), "utf8");
  const learnSrc = fs.readFileSync(path.join(rootDir, "app/(main)/learn/page.tsx"), "utf8");
  const intelligenceSrc = fs.readFileSync(path.join(rootDir, "app/(main)/intelligence/page.tsx"), "utf8");

  assert.match(quizSrc, /updateDifficultyAfterAnswer/);
  assert.match(quizSrc, /selectNextAdaptiveChallenge/);
  assert.match(quizSrc, /recordLearningSession/);
  assert.match(learnSrc, /AdaptivePathCard/);
  assert.match(intelligenceSrc, /AdaptivePathCard/);
});
