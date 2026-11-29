import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { buildSessionMLPayload } from "../lib/ml-features.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ML_BACKEND_DIR = path.join(ROOT_DIR, "ml_backend");

function predictWithVersionedBundle(payload, versionSubdir = "v1.2.0") {
  const modelDir = path.join(ML_BACKEND_DIR, "models", versionSubdir);
  const pyCode = [
    "import json, sys",
    `sys.path.insert(0, ${JSON.stringify(path.join(ML_BACKEND_DIR, "src"))})`,
    "from predict import load_model_bundle, predict_with_bundle",
    "body = json.loads(sys.stdin.read())",
    `bundle = load_model_bundle(${JSON.stringify(modelDir)})`,
    "res = predict_with_bundle(bundle, body, include_comparison=True)",
    "print(json.dumps(res))",
  ].join("\n");

  const stdout = execFileSync("python", ["-c", pyCode], {
    input: JSON.stringify(payload),
    encoding: "utf-8",
  });
  return JSON.parse(stdout.trim());
}

test("v1.2.0 artifact accepts exact production TypeScript payloads across cold-start and returning longitudinal sessions", () => {
  const v12Meta = JSON.parse(
    fs.readFileSync(path.join(ML_BACKEND_DIR, "models", "v1.2.0", "model_metadata.json"), "utf-8")
  );
  const v11Meta = JSON.parse(
    fs.readFileSync(path.join(ML_BACKEND_DIR, "models", "model_metadata.json"), "utf-8")
  );

  assert.equal(v12Meta.model_version, "1.2.0");
  assert.equal(v11Meta.model_version, "1.1.0");
  assert.deepEqual(v12Meta.feature_schema.feature_names, v11Meta.feature_schema.feature_names);

  // 1. Cold-start TypeScript payload -> v1.2.0 inference
  const coldFeats = buildSessionMLPayload(
    {
      userId: "stu_v12_cold",
      rawTopicName: "Spanish Basics",
      totalChallenges: 8,
      attemptedChallenges: 4,
      lessonCompletedChallenges: 8,
      correctChallenges: 4,
      attempts: 1,
      avgResponseTime: 6.69,
      predictionTimestamp: "2026-11-29T13:32:59.601Z",
    },
    []
  );
  const predCold = predictWithVersionedBundle(coldFeats.payload, "v1.2.0");
  assert.equal(predCold.model_version, "1.2.0");
  assert.equal(predCold.prediction_pathway, "cold_start");
  assert.equal(predCold.student_cluster_visible, false);
  assert.ok(["Beginner", "Intermediate", "Advanced"].includes(predCold.predicted_mastery));

  // 2. Returning learner TypeScript payload (5 sessions over 5 days) -> v1.2.0 inference
  const past = [
    { topic: "Spanish Basics", accuracy: 80, avgResponseTime: 11, predictedMastery: "Intermediate", completedAt: "2026-11-24T10:00:00Z" },
    { topic: "Grammar & Verbs", accuracy: 85, avgResponseTime: 10, predictedMastery: "Intermediate", completedAt: "2026-11-25T10:00:00Z" },
    { topic: "Food & Dining", accuracy: 88, avgResponseTime: 9, predictedMastery: "Intermediate", completedAt: "2026-11-26T10:00:00Z" },
    { topic: "Travel & Places", accuracy: 92, avgResponseTime: 8, predictedMastery: "Advanced", completedAt: "2026-11-28T10:00:00Z" },
  ];
  const retFeats = buildSessionMLPayload(
    {
      userId: "stu_v12_ret",
      rawTopicName: "Grammar & Verbs",
      totalChallenges: 8,
      attemptedChallenges: 8,
      lessonCompletedChallenges: 8,
      correctChallenges: 8,
      attempts: 1,
      avgResponseTime: 7.5,
      predictionTimestamp: "2026-11-29T10:00:00Z",
    },
    past
  );
  const predRet = predictWithVersionedBundle(retFeats.payload, "v1.2.0");
  assert.equal(predRet.model_version, "1.2.0");
  assert.equal(predRet.prediction_pathway, "trained_model");
  assert.deepEqual(predRet.imputed_features, []);
  assert.equal(predRet.student_cluster_visible, true);
  assert.ok(["Beginner", "Intermediate", "Advanced"].includes(predRet.predicted_mastery));
  assert.equal(Object.keys(predRet.model_comparison).length, 3);
});
