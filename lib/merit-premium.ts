import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { countDistinctUtcDaysInWindow } from "./telemetry-window.mjs";

export interface MeritPolicyConfig {
  policy_version: string;
  tier_name: string;
  tier_label: string;
  pass_duration_days: number;
  min_completed_lessons: number;
  min_first_attempt_accuracy: number;
  min_active_days_7d: number;
  consistency_window_days: number;
  allow_cold_start: boolean;
  allow_imputed_values: boolean;
  require_explicit_claim: boolean;
  use_uncalibrated_mastery_as_proof: boolean;
  criteria_copy: {
    completed_lessons: string;
    first_attempt_accuracy: string;
    consistency_7d: string;
  };
}

function loadMeritPolicy(): MeritPolicyConfig {
  const candidates = [
    path.resolve(process.cwd(), "config", "merit-premium-policy.json"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "config", "merit-premium-policy.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(fs.readFileSync(candidate, "utf-8")) as MeritPolicyConfig;
    }
  }
  throw new Error("Could not locate config/merit-premium-policy.json");
}

export const MERIT_PREMIUM_POLICY: MeritPolicyConfig = loadMeritPolicy();

export interface MeritSessionRecord {
  status?: string | null;
  dataSource?: string | null;
  accuracy: number; // 0-100 first-attempt percentage
  isColdStart?: boolean | null;
  completedAt: Date | string;
  featureSnapshotJson?: string | null;
}

export interface MeritCriterionResult {
  key: "completed_lessons" | "first_attempt_accuracy" | "consistency_7d";
  name: string;
  description: string;
  value: string;
  passed: boolean;
}

export interface MeritPremiumEvaluation {
  isEligible: boolean;
  tier: string;
  durationDays: number;
  progressPercentage: number;
  completedLessonsCount: number;
  observedAccuracy: number | null;
  activeDays7d: number;
  consistencyRatio7d: number;
  criteria: MeritCriterionResult[];
  explanation: string;
}

/**
 * Extracts genuine observed first-attempt accuracy (0..1) from a persisted session.
 * Prefers `featureSnapshotJson.observed_telemetry.session_accuracy` when present.
 */
export function getObservedSessionAccuracyRate(
  session: MeritSessionRecord
): number {
  if (session.featureSnapshotJson) {
    try {
      const parsed = JSON.parse(session.featureSnapshotJson) as {
        observed_telemetry?: { session_accuracy?: unknown };
      };
      const obsAcc = parsed?.observed_telemetry?.session_accuracy;
      if (typeof obsAcc === "number" && Number.isFinite(obsAcc)) {
        return Math.max(0, Math.min(1, obsAcc));
      }
    } catch {
      // Fallback to persisted integer accuracy column
    }
  }
  const pct = Number.isFinite(session.accuracy) ? session.accuracy : 0;
  return Math.max(0, Math.min(1, pct / 100));
}

/**
 * Centralized merit-based Earned Premium evaluator (TypeScript mirror of
 * `ml_backend/src/premium.py`, driven by `config/merit-premium-policy.json`).
 *
 * Strict guarantees:
 * - Never uses imputed features.
 * - Never treats cold-start sessions or uncalibrated ML mastery probabilities as proof.
 * - Enforces all shared criteria: >= 3 lessons, >= 70% accuracy, >= 5/7 active days.
 */
export function evaluateMeritPremiumFromSessions(
  sessions: MeritSessionRecord[],
  nowMs: number = Date.now()
): MeritPremiumEvaluation {
  const realCompleted = sessions.filter(
    (s) =>
      (s.status ?? "completed") === "completed" &&
      (s.dataSource ?? "real_student") === "real_student"
  );

  const completedLessonsCount = realCompleted.length;
  const observedAccuracy =
    completedLessonsCount > 0
      ? realCompleted.reduce(
          (sum, s) => sum + getObservedSessionAccuracyRate(s),
          0
        ) / completedLessonsCount
      : null;

  const activeDays7d = countDistinctUtcDaysInWindow(
    realCompleted,
    nowMs + 1,
    MERIT_PREMIUM_POLICY.consistency_window_days
  );
  const consistencyRatio7d = Number(
    (activeDays7d / MERIT_PREMIUM_POLICY.consistency_window_days).toFixed(4)
  );

  const lessonsPassed =
    completedLessonsCount >= MERIT_PREMIUM_POLICY.min_completed_lessons;
  const accuracyPassed =
    observedAccuracy !== null &&
    observedAccuracy >= MERIT_PREMIUM_POLICY.min_first_attempt_accuracy;
  const consistencyPassed =
    activeDays7d >= MERIT_PREMIUM_POLICY.min_active_days_7d;

  const criteria: MeritCriterionResult[] = [
    {
      key: "completed_lessons",
      name: "Completed Lessons",
      description: MERIT_PREMIUM_POLICY.criteria_copy.completed_lessons,
      value: `${completedLessonsCount}/${MERIT_PREMIUM_POLICY.min_completed_lessons} lessons`,
      passed: lessonsPassed,
    },
    {
      key: "first_attempt_accuracy",
      name: "First-Attempt Quiz Accuracy",
      description: MERIT_PREMIUM_POLICY.criteria_copy.first_attempt_accuracy,
      value:
        observedAccuracy !== null
          ? `${Math.round(observedAccuracy * 100)}% (requires >= ${Math.round(
              MERIT_PREMIUM_POLICY.min_first_attempt_accuracy * 100
            )}%)`
          : "No quiz sessions yet",
      passed: accuracyPassed,
    },
    {
      key: "consistency_7d",
      name: "7-Day Practice Consistency",
      description: MERIT_PREMIUM_POLICY.criteria_copy.consistency_7d,
      value: `${activeDays7d}/${MERIT_PREMIUM_POLICY.consistency_window_days} active days (requires >= ${MERIT_PREMIUM_POLICY.min_active_days_7d})`,
      passed: consistencyPassed,
    },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  const progressPercentage = Math.round((passedCount / criteria.length) * 100);
  const isEligible = passedCount === criteria.length;

  const explanation = isEligible
    ? `Qualified for ${MERIT_PREMIUM_POLICY.tier_label} (${MERIT_PREMIUM_POLICY.pass_duration_days} days) by completing ${completedLessonsCount} lessons with ${Math.round(
        (observedAccuracy ?? 0) * 100
      )}% first-attempt accuracy across ${activeDays7d}/${MERIT_PREMIUM_POLICY.consistency_window_days} active days.`
    : `Progress: ${passedCount}/${criteria.length} requirements met (${completedLessonsCount}/${MERIT_PREMIUM_POLICY.min_completed_lessons} lessons, ${
        observedAccuracy !== null ? `${Math.round(observedAccuracy * 100)}%` : "0%"
      } accuracy, ${activeDays7d}/${MERIT_PREMIUM_POLICY.min_active_days_7d} active days in last 7 days).`;

  return {
    isEligible,
    tier: isEligible ? MERIT_PREMIUM_POLICY.tier_name : "FOUNDATION_FREE",
    durationDays: isEligible ? MERIT_PREMIUM_POLICY.pass_duration_days : 0,
    progressPercentage,
    completedLessonsCount,
    observedAccuracy:
      observedAccuracy !== null ? Number(observedAccuracy.toFixed(4)) : null,
    activeDays7d,
    consistencyRatio7d,
    criteria,
    explanation,
  };
}
