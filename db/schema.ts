import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  imageSrc: text("image_src").notNull(),
});

export const coursesRelations = relations(courses, ({ many }) => ({
  userProgress: many(userProgress),
  units: many(units),
}));

export const units = pgTable("units", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(), // Unit 1
  description: text("description").notNull(), // Learn the basics of spanish
  courseId: integer("course_id").references(() => courses.id, { onDelete: "cascade" }).notNull(),
  order: integer("order").notNull(),
});

export const unitsRelations = relations(units, ({ many, one }) => ({
  course: one(courses, {
    fields: [units.courseId],
    references: [courses.id],
  }),
  lessons: many(lessons),
}));

export const lessons = pgTable("lessons", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  unitId: integer("unit_id").references(() => units.id, { onDelete: "cascade" }).notNull(),
  order: integer("order").notNull(),
});

export const lessonsRelations = relations(lessons, ({ one, many }) => ({
  unit: one(units, {
    fields: [lessons.unitId],
    references: [units.id],
  }),
  challenges: many(challenges),
}));

export const challengesEnum = pgEnum("type", ["SELECT", "ASSIST"]);

export const challenges = pgTable("challenges", {
  id: serial("id").primaryKey(),
  lessonId: integer("lesson_id").references(() => lessons.id, { onDelete: "cascade" }).notNull(),
  type: challengesEnum("type").notNull(),
  question: text("question").notNull(),
  order: integer("order").notNull(),
});

export const challengesRelations = relations(challenges, ({ one, many }) => ({
  lesson: one(lessons, {
    fields: [challenges.lessonId],
    references: [lessons.id],
  }),
  challengeOptions: many(challengeOptions),
  challengeProgress: many(challengeProgress),
}));

export const challengeOptions = pgTable("challenge_options", {
  id: serial("id").primaryKey(),
  challengeId: integer("challenge_id").references(() => challenges.id, { onDelete: "cascade" }).notNull(),
  text: text("text").notNull(),
  correct: boolean("correct").notNull(),
  imageSrc: text("image_src"),
  audioSrc: text("audio_src"),
});

export const challengeOptionsRelations = relations(challengeOptions, ({ one }) => ({
  challenge: one(challenges, {
    fields: [challengeOptions.challengeId],
    references: [challenges.id],
  }),
}));

export const challengeProgress = pgTable("challenge_progress", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  challengeId: integer("challenge_id").references(() => challenges.id, { onDelete: "cascade" }).notNull(),
  completed: boolean("completed").notNull().default(false),
});

export const challengeProgressRelations = relations(challengeProgress, ({ one }) => ({
  challenge: one(challenges, {
    fields: [challengeProgress.challengeId],
    references: [challenges.id],
  }),
}));

export const userProgress = pgTable("user_progress", {
  userId: text("user_id").primaryKey(),
  userName: text("user_name").notNull().default("User"),
  userImageSrc: text("user_image_src").notNull().default("/mascot.svg"),
  activeCourseId: integer("active_course_id").references(() => courses.id, { onDelete: "cascade" }),
  hearts: integer("hearts").notNull().default(5),
  points: integer("points").notNull().default(0),
});

export const userProgressRelations = relations(userProgress, ({ one }) => ({
  activeCourse: one(courses, {
    fields: [userProgress.activeCourseId],
    references: [courses.id],
  }),
}));

export const userSubscription = pgTable("user_subscription", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  stripeCustomerId: text("stripe_customer_id").notNull().unique(),
  stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
  stripePriceId: text("stripe_price_id").notNull(),
  stripeCurrentPeriodEnd: timestamp("stripe_current_period_end").notNull(),
});

// ML-Powered Learning Intelligence Session Telemetry (Real Student Data ONLY)
export const userLearningSessions = pgTable(
  "user_learning_sessions",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    sessionKey: text("session_key"), // Client idempotency key to prevent duplicate submissions
    lessonId: integer("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
    dataSource: text("data_source").notNull().default("real_student"),
    topic: text("topic").notNull().default("Spanish Basics"),
    status: text("status").notNull().default("completed"), // "in_progress" | "completed"
    accuracy: integer("accuracy").notNull(), // percentage 0-100
    completionRate: integer("completion_rate").notNull().default(100), // percentage 0-100
    totalChallenges: integer("total_challenges").notNull().default(0),
    correctChallenges: integer("correct_challenges").notNull().default(0),
    attempts: integer("attempts").notNull().default(1),
    avgResponseTime: integer("avg_response_time").notNull().default(15), // in seconds
    avgResponseTimeMs: integer("avg_response_time_ms"), // in milliseconds
    hintsUsed: integer("hints_used").notNull().default(0),
    predictedMastery: text("predicted_mastery"), // "Beginner" | "Intermediate" | "Advanced" | null if ML offline
    confidence: integer("confidence"), // percentage 0-100 | null if ML offline
    clusterId: integer("cluster_id"),
    clusterLabel: text("cluster_label"),
    clusterProfileJson: text("cluster_profile_json"),
    modelUsed: text("model_used"),
    modelVersion: text("model_version"),
    selectionCriterion: text("selection_criterion"),
    predictionPathway: text("prediction_pathway"), // "trained_model" | "cold_start" | "rule_based_fallback" | null
    probabilitiesJson: text("probabilities_json"), // JSON: { Beginner, Intermediate, Advanced }
    imputedFeaturesJson: text("imputed_features_json"), // JSON: string[]
    unknownCategoriesJson: text("unknown_categories_json"), // JSON: string[]
    featureSnapshotJson: text("feature_snapshot_json"), // JSON of exact 9 input features before prediction
    recommendationAction: text("recommendation_action"),
    recommendationRationale: text("recommendation_rationale"),
    isColdStart: boolean("is_cold_start").notNull().default(false),
    predictionTimestamp: timestamp("prediction_timestamp"),
    completedAt: timestamp("completed_at").notNull().defaultNow(),
  },
  (table) => ({
    userCompletedIdx: index("idx_learning_sessions_user_completed").on(
      table.userId,
      table.completedAt
    ),
    userTopicIdx: index("idx_learning_sessions_user_topic").on(
      table.userId,
      table.topic
    ),
    userSessionKeyUq: uniqueIndex("uq_learning_sessions_user_session_key").on(
      table.userId,
      table.sessionKey
    ),
  })
);

// Granular Question-Level Attempt Telemetry (Real Student Responses)
export const userQuestionAttempts = pgTable(
  "user_question_attempts",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    sessionId: integer("session_id")
      .references(() => userLearningSessions.id, { onDelete: "cascade" })
      .notNull(),
    lessonId: integer("lesson_id")
      .references(() => lessons.id, { onDelete: "cascade" })
      .notNull(),
    challengeId: integer("challenge_id")
      .references(() => challenges.id, { onDelete: "cascade" })
      .notNull(),
    topic: text("topic").notNull().default("Spanish Basics"),
    submittedAnswer: text("submitted_answer").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    responseTimeMs: integer("response_time_ms").notNull(),
    attemptNumber: integer("attempt_number").notNull().default(1),
    hintsUsed: integer("hints_used").notNull().default(0),
    answeredAt: timestamp("answered_at").notNull().defaultNow(),
  },
  (table) => ({
    userAnsweredIdx: index("idx_question_attempts_user_answered").on(
      table.userId,
      table.answeredAt
    ),
    sessionIdx: index("idx_question_attempts_session").on(table.sessionId),
    sessionChallengeAttemptUq: uniqueIndex(
      "uq_question_attempts_session_challenge_attempt"
    ).on(table.sessionId, table.challengeId, table.attemptNumber),
  })
);

// Independent Educator/Admin Assessment Outcomes (Strictly Separate from Quiz Sessions)
export const independentAssessments = pgTable(
  "independent_assessments",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    topic: text("topic").notNull().default("Spanish Basics"),
    assessmentType: text("assessment_type").notNull().default("instructor_rubric"),
    outcomeMastery: text("outcome_mastery").notNull(), // "Beginner" | "Intermediate" | "Advanced"
    scorePct: integer("score_pct").notNull(), // 0-100
    notes: text("notes"),
    recordedByUserId: text("recorded_by_user_id").notNull(),
    dataSource: text("data_source").notNull().default("real_student"),
    labelSource: text("label_source").notNull().default("independent_assessment"),
    assessedAt: timestamp("assessed_at").notNull().defaultNow(),
  },
  (table) => ({
    userAssessedIdx: index("idx_independent_assessments_user_assessed").on(
      table.userId,
      table.assessedAt
    ),
  })
);

export const userLearningSessionsRelations = relations(
  userLearningSessions,
  ({ one, many }) => ({
    lesson: one(lessons, {
      fields: [userLearningSessions.lessonId],
      references: [lessons.id],
    }),
    questionAttempts: many(userQuestionAttempts),
  })
);

export const userQuestionAttemptsRelations = relations(
  userQuestionAttempts,
  ({ one }) => ({
    session: one(userLearningSessions, {
      fields: [userQuestionAttempts.sessionId],
      references: [userLearningSessions.id],
    }),
    challenge: one(challenges, {
      fields: [userQuestionAttempts.challengeId],
      references: [challenges.id],
    }),
  })
);

// Merit-Based 'Earn Your Premium' Status
export const userEarnedPremium = pgTable("user_earned_premium", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  isEligible: boolean("is_eligible").notNull().default(false),
  tier: text("tier").notNull().default("FOUNDATION_FREE"),
  predictedMastery: text("predicted_mastery").notNull().default("Beginner"),
  masteryConfidence: integer("mastery_confidence").notNull().default(0),
  clusterLabel: text("cluster_label").notNull().default("Consistent Learner"),
  unlockedAt: timestamp("unlocked_at"),
  expiresAt: timestamp("expires_at"),
  unlockedReason: text("unlocked_reason"),
  progressPercentage: integer("progress_percentage").notNull().default(0),
});
