import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  formatDatasetSourceLabel,
  formatQuizModelLabel,
  resolveAdminAnalyticsDisplay,
} from "../lib/ml-analytics-display.mjs";
import { FEATURE_SEMANTIC_DOCUMENTATION } from "../lib/ml-features.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

test("Admin Analytics display helper dynamically selects best_algorithm and longitudinal dataset metadata", () => {
  const v12Report = JSON.parse(
    fs.readFileSync(
      path.join(ROOT_DIR, "ml_backend", "notebooks", "v1.2.0", "model_comparison_report.json"),
      "utf-8"
    )
  );

  const display = resolveAdminAnalyticsDisplay(v12Report);
  assert.equal(display.primaryModelName, "Random Forest");
  assert.equal(display.primaryModelMetrics.accuracy, 0.9481);
  assert.equal(display.primaryModelMetrics.macro_f1, 0.9325);
  assert.equal(display.datasetSourceLabel, "Synthetic Longitudinal");
  assert.equal(display.modelVersionLabel, "v1.2.0");
  assert.equal(display.totalSamples, 1800);
  assert.equal(display.trainSamples, 1260);
  assert.equal(display.validationSamples, 270);
  assert.equal(display.testSamples, 270);
  assert.match(display.splitStrategyLabel, /70% Train \/ 15% Validation \/ 15% Final Test/);

  // Also test dynamic switching if another algorithm were best_algorithm
  const hypotheticalSummary = {
    metadata: {
      best_algorithm: "Decision Tree",
      data_source: "synthetic_bootstrap",
      model_version: null,
      total_samples: 1000,
      train_samples: 700,
      validation_samples: 150,
      test_samples: 150,
    },
    supervised_comparison: {
      "Decision Tree": { accuracy: 0.88, macro_f1: 0.87 },
      "Random Forest": { accuracy: 0.84, macro_f1: 0.83 },
    },
  };
  const switched = resolveAdminAnalyticsDisplay(hypotheticalSummary);
  assert.equal(switched.primaryModelName, "Decision Tree");
  assert.equal(switched.primaryModelMetrics.accuracy, 0.88);
  assert.equal(switched.datasetSourceLabel, "Synthetic Bootstrap");
  assert.equal(switched.modelVersionLabel, "Version unavailable");
  assert.equal(formatDatasetSourceLabel("real_student"), "Real Student");
});

test("Quiz model label shows live version and falls back to neutral 'Version unavailable' when missing", () => {
  assert.equal(
    formatQuizModelLabel("Random Forest", "1.2.0"),
    "Random Forest (v1.2.0) + K-Means"
  );
  assert.equal(
    formatQuizModelLabel("Random Forest", null),
    "Random Forest (Version unavailable) + K-Means"
  );
  assert.equal(
    formatQuizModelLabel("Random Forest", undefined),
    "Random Forest (Version unavailable) + K-Means"
  );
  assert.equal(
    formatQuizModelLabel(null, null),
    "Handwritten SML Pipeline + K-Means"
  );
});

test("Admin Analytics and Quiz UI contain zero stale v1.1.0 / 360-record / 60-20-20 / hardcoded LR primary claims", () => {
  const adminSrc = fs.readFileSync(
    path.join(ROOT_DIR, "app", "admin", "analytics", "analytics-client.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(adminSrc, /360-record/);
  assert.doesNotMatch(adminSrc, /60\/20\/20/);
  assert.doesNotMatch(adminSrc, /Synthetic Bootstrap Split/);
  assert.doesNotMatch(adminSrc, /Synthetic Bootstrap Dataset/);
  assert.doesNotMatch(adminSrc, /name === "Multinomial Logistic Regression" && \(/);
  assert.doesNotMatch(adminSrc, /supModels\["Multinomial Logistic Regression"\]\?\.accuracy/);
  assert.match(adminSrc, /resolveAdminAnalyticsDisplay/);
  assert.match(adminSrc, /Auxiliary Explanatory Contributions \(Multinomial Logistic Regression\)/);

  const quizSrc = fs.readFileSync(
    path.join(ROOT_DIR, "app", "lesson", "quiz.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(quizSrc, /1\.1\.0/);
  assert.match(quizSrc, /formatQuizModelLabel/);

  // Feature documentation reflects v1.2.0 longitudinal alignment
  assert.equal(FEATURE_SEMANTIC_DOCUMENTATION.learning_consistency.compatible, true);
  assert.equal(FEATURE_SEMANTIC_DOCUMENTATION.recent_improvement.compatible, true);
  assert.match(
    FEATURE_SEMANTIC_DOCUMENTATION.learning_consistency.syntheticTrainingComparison,
    /v1\.2\.0/
  );
  assert.match(
    FEATURE_SEMANTIC_DOCUMENTATION.recent_improvement.syntheticTrainingComparison,
    /v1\.2\.0/
  );
});
