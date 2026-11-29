"""
UNIT TESTS FOR HANDWRITTEN SML ALGORITHMS & TRAINING PIPELINE
-------------------------------------------------------------
Verifies mathematical properties, data leakage prevention, dynamic K-Means
cluster naming, explainability outputs, and serialized training artifacts.
"""

import json
import os
import sys
import unittest

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE_DIR, "src")
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from sml_models import (
    SMLStandardScaler,
    SMLOneHotEncoder,
    SMLPipeline,
    SMLLogisticRegression,
    SMLDecisionTreeClassifier,
    SMLRandomForestClassifier,
    SMLKMeans,
    stratified_train_val_test_split,
    accuracy_score,
    confusion_matrix,
    classification_report,
)


class TestSMLPreprocessing(unittest.TestCase):
    def test_standard_scaler_round_trip(self):
        X = [[10.0, 100.0], [20.0, 200.0], [30.0, 300.0], [40.0, 400.0]]
        scaler = SMLStandardScaler()
        X_scaled = scaler.fit_transform(X)

        # Mean should be ~0 for each column
        for j in range(2):
            col_mean = sum(row[j] for row in X_scaled) / len(X_scaled)
            self.assertAlmostEqual(col_mean, 0.0, places=6)

        # Inverse transform recovers original values
        X_recovered = scaler.inverse_transform(X_scaled)
        for orig, rec in zip(X, X_recovered):
            for a, b in zip(orig, rec):
                self.assertAlmostEqual(a, b, places=5)

    def test_one_hot_encoder_handles_unseen_category(self):
        enc = SMLOneHotEncoder().fit([["A"], ["B"], ["A"]])
        transformed = enc.transform([["A"], ["B"], ["UNSEEN"]])
        self.assertEqual(transformed[0], [1.0, 0.0])
        self.assertEqual(transformed[1], [0.0, 1.0])
        self.assertEqual(transformed[2], [0.0, 0.0])

    def test_stratified_split_is_disjoint_and_balanced(self):
        rows = [
            {"id": i, "target": ["Beginner", "Intermediate", "Advanced"][i % 3]}
            for i in range(150)
        ]
        train, val, test = stratified_train_val_test_split(
            rows, target_col="target", train_ratio=0.60, val_ratio=0.20, test_ratio=0.20, seed=42
        )
        self.assertEqual(len(train), 90)
        self.assertEqual(len(val), 30)
        self.assertEqual(len(test), 30)

        # Strictly disjoint IDs
        ids_train = {r["id"] for r in train}
        ids_val = {r["id"] for r in val}
        ids_test = {r["id"] for r in test}
        self.assertEqual(len(ids_train & ids_val), 0)
        self.assertEqual(len(ids_train & ids_test), 0)
        self.assertEqual(len(ids_val & ids_test), 0)

        # Each class balanced in test set
        for cls in ["Beginner", "Intermediate", "Advanced"]:
            self.assertEqual(sum(1 for r in test if r["target"] == cls), 10)


class TestHandwrittenSMLAlgorithms(unittest.TestCase):
    def setUp(self):
        # Clean separable 3-class synthetic toy dataset
        self.X = []
        self.y = []
        for i in range(30):
            self.X.append([0.2 + (i % 5) * 0.03, 0.25 + (i % 4) * 0.02, 30.0 - (i % 3)])
            self.y.append("Beginner")
            self.X.append([0.65 + (i % 5) * 0.02, 0.68 + (i % 4) * 0.02, 16.0 - (i % 3)])
            self.y.append("Intermediate")
            self.X.append([0.92 + (i % 5) * 0.01, 0.94 + (i % 4) * 0.01, 7.0 - (i % 2)])
            self.y.append("Advanced")

        self.scaler = SMLStandardScaler()
        self.X_scaled = self.scaler.fit_transform(self.X)
        self.feature_names = ["previous_accuracy", "topic_accuracy", "avg_response_time"]

    def test_logistic_regression_converges_and_explains(self):
        lr = SMLLogisticRegression(lr=0.15, n_iters=200, l2_reg=0.001, random_state=42)
        lr.fit(self.X_scaled, self.y)

        # Loss decreases over training
        self.assertGreater(lr.loss_history_[0]["loss"], lr.loss_history_[-1]["loss"])

        probas = lr.predict_proba(self.X_scaled)
        for p in probas:
            self.assertAlmostEqual(sum(p), 1.0, places=5)

        acc = accuracy_score(self.y, lr.predict(self.X_scaled))
        self.assertGreaterEqual(acc, 0.95)

        weights = lr.get_feature_weights(self.feature_names)
        self.assertEqual(set(weights.keys()), {"Beginner", "Intermediate", "Advanced"})

        explanation = lr.explain_prediction(self.X_scaled[0], self.feature_names, top_k=3)
        self.assertEqual(len(explanation), 3)
        self.assertIn("contribution", explanation[0])

    def test_decision_tree_predicts_and_exports_rules(self):
        dt = SMLDecisionTreeClassifier(max_depth=4, min_samples_split=4)
        dt.fit(self.X_scaled, self.y)

        acc = accuracy_score(self.y, dt.predict(self.X_scaled))
        self.assertGreaterEqual(acc, 0.95)

        rules = dt.export_rules(self.feature_names, max_rules=5)
        self.assertGreater(len(rules), 0)
        self.assertIn("rule_text", rules[0])

    def test_random_forest_ensemble_predicts(self):
        rf = SMLRandomForestClassifier(n_estimators=10, max_depth=4, min_samples_split=4, random_state=42)
        rf.fit(self.X_scaled, self.y)

        acc = accuracy_score(self.y, rf.predict(self.X_scaled))
        self.assertGreaterEqual(acc, 0.95)
        self.assertAlmostEqual(sum(rf.feature_importances_), 1.0, places=2)

    def test_kmeans_dynamic_semantic_profiling(self):
        # 7-feature behavioral matrix matching production schema
        num_cols = [
            "previous_accuracy",
            "topic_accuracy",
            "num_attempts",
            "avg_response_time",
            "completion_rate",
            "learning_consistency",
            "recent_improvement",
        ]
        X_beh = []
        for _ in range(25):
            X_beh.append([0.45, 0.42, 3.0, 28.0, 0.65, 0.40, -0.05])
            X_beh.append([0.74, 0.72, 2.0, 15.0, 0.85, 0.70, 0.04])
            X_beh.append([0.93, 0.95, 1.0, 7.5, 0.98, 0.92, 0.10])

        scaler = SMLStandardScaler()
        X_s = scaler.fit_transform(X_beh)
        km = SMLKMeans(k=3, max_iter=50, random_state=42).fit(X_s)
        profiles = km.assign_semantic_profiles(scaler, num_cols, X_s)

        # Verify that Rapid Fluent Achievers has higher topic_accuracy than Foundation-Building Learners
        by_name = {p["name"]: p for p in profiles.values()}
        self.assertIn("Rapid Fluent Achievers", by_name)
        self.assertIn("Steady Methodical Learners", by_name)
        self.assertIn("Foundation-Building Learners", by_name)

        rapid_acc = by_name["Rapid Fluent Achievers"]["centroid_original_scale"]["topic_accuracy"]
        steady_acc = by_name["Steady Methodical Learners"]["centroid_original_scale"]["topic_accuracy"]
        found_acc = by_name["Foundation-Building Learners"]["centroid_original_scale"]["topic_accuracy"]
        self.assertGreater(rapid_acc, steady_acc)
        self.assertGreater(steady_acc, found_acc)

        sil = km.silhouette_score(X_s, km.predict(X_s))
        self.assertGreater(sil, 0.5)

    def test_confusion_matrix_and_classification_report(self):
        y_true = ["Beginner", "Intermediate", "Advanced", "Beginner"]
        y_pred = ["Beginner", "Intermediate", "Intermediate", "Beginner"]
        labels = ["Beginner", "Intermediate", "Advanced"]
        cm = confusion_matrix(y_true, y_pred, labels)
        self.assertEqual(cm, [[2, 0, 0], [0, 1, 0], [0, 1, 0]])

        rep = classification_report(y_true, y_pred, labels)
        self.assertEqual(rep["accuracy"], 0.75)
        self.assertEqual(rep["Beginner"]["f1-score"], 1.0)


class TestTrainedArtifacts(unittest.TestCase):
    def test_evaluation_report_has_no_leakage_and_all_models(self):
        report_path = os.path.join(BASE_DIR, "notebooks", "model_comparison_report.json")
        if not os.path.exists(report_path):
            self.skipTest("Training report not yet generated.")

        with open(report_path, "r", encoding="utf-8") as f:
            report = json.load(f)

        meta = report["metadata"]
        self.assertEqual(meta["data_source"], "synthetic_bootstrap")
        self.assertIn("synthetic", meta["synthetic_data_disclaimer"].lower())
        self.assertEqual(
            meta["train_samples"] + meta["validation_samples"] + meta["test_samples"],
            meta["total_samples"],
        )

        # All 3 supervised models present with both validation and test metrics
        sup = report["supervised_comparison"]
        for name in ["Multinomial Logistic Regression", "Decision Tree", "Random Forest"]:
            self.assertIn(name, sup)
            self.assertIn("validation_metrics", sup[name])
            self.assertIn("test_metrics", sup[name])
            self.assertIn("confusion_matrix", sup[name]["test_metrics"])

        # K-Means profiles & elbow present
        km = report["kmeans_clustering"]
        self.assertEqual(len(km["cluster_profiles"]), 3)
        self.assertGreaterEqual(len(km["elbow_analysis"]), 3)


if __name__ == "__main__":
    unittest.main()
