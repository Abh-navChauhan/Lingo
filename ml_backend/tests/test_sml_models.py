"""
UNIT TESTS FOR HANDWRITTEN SML ALGORITHMS, PREPROCESSING & ARTIFACTS
--------------------------------------------------------------------
Covers:
- Numerically stable Softmax & probability sum = 1
- Central-difference numerical gradient verification vs analytical gradient
- L2 regularization shrinkage & unregularized bias verification
- Exact Gini impurity & weighted child impurity calculations
- Decision Tree predictions, duplicate values, constant features, stopping rules
- Random Forest reproducibility & Soft Voting probability averaging
- K-Means centroid updates, empty-cluster reseeding (singleton-safe), & Silhouette
- Missing-value imputation, unknown categories, & fit-on-train-only consistency
- Pickle serialization & reload parity across all models + pipeline
- Trained model_metadata.json & model_comparison_report.json schema checks
"""

import json
import math
import os
import pickle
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
    SMLMajorityClassBaseline,
    SMLLogisticRegression,
    SMLDecisionTreeClassifier,
    SMLRandomForestClassifier,
    SMLKMeans,
    gini_impurity,
    weighted_child_impurity,
    silhouette_score,
    profile_kmeans_clusters,
    name_clusters_from_profiles,
    stratified_train_val_test_split,
    accuracy_score,
    balanced_accuracy_score,
    confusion_matrix,
    classification_report,
)


class TestSMLPreprocessing(unittest.TestCase):
    def test_standard_scaler_round_trip(self):
        X = [[10.0, 100.0], [20.0, 200.0], [30.0, 300.0], [40.0, 400.0]]
        scaler = SMLStandardScaler()
        X_scaled = scaler.fit_transform(X)

        for j in range(2):
            col_mean = sum(row[j] for row in X_scaled) / len(X_scaled)
            self.assertAlmostEqual(col_mean, 0.0, places=6)

        X_recovered = scaler.inverse_transform(X_scaled)
        for orig, rec in zip(X, X_recovered):
            for a, b in zip(orig, rec):
                self.assertAlmostEqual(a, b, places=5)

    def test_one_hot_encoder_handles_unseen_category_and_stable_order(self):
        enc = SMLOneHotEncoder().fit([["B"], ["A"], ["B"]])
        self.assertEqual(enc.categories[0], ["A", "B"])
        transformed = enc.transform([["A"], ["B"], ["UNSEEN"]])
        self.assertEqual(transformed[0], [1.0, 0.0])
        self.assertEqual(transformed[1], [0.0, 1.0])
        self.assertEqual(transformed[2], [0.0, 0.0])

    def test_pipeline_missing_value_imputation_and_unknown_categories(self):
        train_rows = [
            {"num1": 10.0, "num2": 1.0, "cat1": "Spanish Basics"},
            {"num1": 20.0, "num2": 2.0, "cat1": "Spanish Basics"},
            {"num1": 30.0, "num2": 3.0, "cat1": "Food & Dining"},
            {"num1": None, "num2": 4.0, "cat1": None},  # median num1=20.0, mode cat1="Spanish Basics"
        ]
        pipe = SMLPipeline(num_cols=["num1", "num2"], cat_cols=["cat1"]).fit(train_rows)
        self.assertEqual(pipe.num_medians["num1"], 20.0)
        self.assertEqual(pipe.cat_modes["cat1"], "Spanish Basics")

        # Transform test row with missing numeric, missing categorical, and unknown categorical
        test_rows = [
            {"num1": "", "num2": "nan", "cat1": "Unknown Topic"},
            {"num1": 20.0, "num2": 2.5, "cat1": None},
        ]
        X_test, reports = pipe.transform_with_report(test_rows)

        self.assertEqual(reports[0]["imputed_features"], ["num1", "num2"])
        self.assertEqual(reports[0]["unknown_categories"], ["cat1"])
        # Unknown category produces all-zero one-hot block at the end
        self.assertEqual(X_test[0][2:], [0.0, 0.0])

        self.assertEqual(reports[1]["imputed_features"], ["cat1"])
        self.assertEqual(reports[1]["filled_row"]["cat1"], "Spanish Basics")
        self.assertEqual(reports[1]["unknown_categories"], [])

        schema = pipe.get_feature_schema()
        self.assertEqual(schema["feature_names"], pipe.feature_names)
        self.assertEqual(schema["n_features"], len(pipe.feature_names))

    def test_stratified_split_70_15_15_is_disjoint_and_balanced(self):
        rows = [
            {"id": i, "target": ["Beginner", "Intermediate", "Advanced"][i % 3]}
            for i in range(300)
        ]
        train, val, test = stratified_train_val_test_split(
            rows, target_col="target", train_ratio=0.70, val_ratio=0.15, test_ratio=0.15, seed=42
        )
        self.assertEqual(len(train), 210)
        self.assertEqual(len(val), 45)
        self.assertEqual(len(test), 45)

        ids_train = {r["id"] for r in train}
        ids_val = {r["id"] for r in val}
        ids_test = {r["id"] for r in test}
        self.assertEqual(len(ids_train & ids_val), 0)
        self.assertEqual(len(ids_train & ids_test), 0)
        self.assertEqual(len(ids_val & ids_test), 0)

        for cls in ["Beginner", "Intermediate", "Advanced"]:
            self.assertEqual(sum(1 for r in test if r["target"] == cls), 15)


class TestLogisticRegressionMath(unittest.TestCase):
    def test_softmax_numerical_stability_and_sum_to_one(self):
        extreme_logits = [1000.0, 1002.0, 999.0]
        probs = SMLLogisticRegression.softmax(extreme_logits)
        self.assertAlmostEqual(sum(probs), 1.0, places=9)
        self.assertTrue(all(0.0 < p < 1.0 for p in probs))
        self.assertGreater(probs[1], probs[0])
        self.assertGreater(probs[0], probs[2])

    def test_numerical_gradient_matches_analytical_with_and_without_l2(self):
        Xb = [
            [1.0, 0.5, -1.2],
            [1.0, -0.8, 0.4],
            [1.0, 1.3, 0.9],
            [1.0, -0.2, -0.5],
        ]
        y_idx = [0, 1, 2, 0]
        W = [
            [0.2, -0.4, 0.3],
            [-0.1, 0.5, -0.2],
            [0.05, 0.1, 0.4],
        ]
        eps = 1e-6

        for l2_reg in (0.0, 0.15):
            model = SMLLogisticRegression(l2_reg=l2_reg)
            _, analytical = model.compute_loss_and_gradient(Xb, y_idx, W, l2_reg=l2_reg)

            for c in range(len(W)):
                for j in range(len(W[0])):
                    W_plus = [list(row) for row in W]
                    W_minus = [list(row) for row in W]
                    W_plus[c][j] += eps
                    W_minus[c][j] -= eps
                    loss_plus, _ = model.compute_loss_and_gradient(Xb, y_idx, W_plus, l2_reg=l2_reg)
                    loss_minus, _ = model.compute_loss_and_gradient(Xb, y_idx, W_minus, l2_reg=l2_reg)
                    num_grad = (loss_plus - loss_minus) / (2.0 * eps)
                    self.assertAlmostEqual(analytical[c][j], num_grad, places=5)

    def test_l2_regularization_shrinks_weights_and_bias_unregularized(self):
        Xb = [[1.0, 0.7, -0.3], [1.0, -0.5, 0.8]]
        y_idx = [0, 1]
        W = [[1.5, 2.0, -1.0], [-1.5, -2.0, 1.0]]

        m0 = SMLLogisticRegression(l2_reg=0.0)
        m1 = SMLLogisticRegression(l2_reg=0.5)
        _, g0 = m0.compute_loss_and_gradient(Xb, y_idx, W, l2_reg=0.0)
        _, g1 = m1.compute_loss_and_gradient(Xb, y_idx, W, l2_reg=0.5)

        # Bias gradient (j=0) must be identical regardless of l2_reg
        for c in range(2):
            self.assertAlmostEqual(g0[c][0], g1[c][0], places=10)
            # Non-bias gradient differs by exact lambda * W[c][j]
            for j in (1, 2):
                self.assertAlmostEqual(g1[c][j] - g0[c][j], 0.5 * W[c][j], places=10)

        # Stronger L2 shrinks L2 norm of fitted non-bias weights
        X_train = [[0.2, 0.1], [0.9, 0.8], [-0.4, -0.6], [1.1, 0.9]]
        y_train = ["A", "B", "A", "B"]
        weak_l2 = SMLLogisticRegression(lr=0.2, n_iters=150, l2_reg=0.001).fit(X_train, y_train)
        strong_l2 = SMLLogisticRegression(lr=0.2, n_iters=150, l2_reg=0.5).fit(X_train, y_train)

        norm_weak = sum(w ** 2 for row in weak_l2.weights for w in row[1:])
        norm_strong = sum(w ** 2 for row in strong_l2.weights for w in row[1:])
        self.assertLess(norm_strong, norm_weak)


class TestDecisionTreeAndRandomForest(unittest.TestCase):
    def test_gini_and_weighted_child_impurity_exact(self):
        self.assertAlmostEqual(gini_impurity([10, 0]), 0.0, places=8)
        self.assertAlmostEqual(gini_impurity([5, 5]), 0.5, places=8)
        self.assertAlmostEqual(gini_impurity([3, 3, 3]), 2.0 / 3.0, places=8)

        # Left=[4, 0] (gini=0), Right=[1, 5] (gini=1 - (1/36 + 25/36) = 10/36)
        # Weighted = (4/10)*0 + (6/10)*(10/36) = 1/6
        w_imp = weighted_child_impurity([4, 0], [1, 5])
        self.assertAlmostEqual(w_imp, 1.0 / 6.0, places=8)

    def test_decision_tree_handles_duplicates_and_constant_features(self):
        # Feature 0 is completely constant; feature 1 has duplicate values at threshold boundary
        X = [
            [99.0, 1.0],
            [99.0, 1.0],
            [99.0, 1.0],
            [99.0, 5.0],
            [99.0, 5.0],
            [99.0, 5.0],
        ]
        y = ["Low", "Low", "Low", "High", "High", "High"]
        dt = SMLDecisionTreeClassifier(max_depth=3, min_samples_split=2).fit(X, y)

        self.assertEqual(dt.predict([[99.0, 1.0], [99.0, 5.0]]), ["Low", "High"])
        # Constant feature 0 gets zero importance; feature 1 gets 1.0
        self.assertAlmostEqual(dt.feature_importances_[0], 0.0, places=8)
        self.assertAlmostEqual(dt.feature_importances_[1], 1.0, places=8)

    def test_random_forest_reproducibility_and_soft_voting(self):
        X = [[float(i), float(i % 3)] for i in range(40)]
        y = ["A" if i < 20 else "B" for i in range(40)]

        rf1 = SMLRandomForestClassifier(n_estimators=12, max_depth=4, random_state=42).fit(X, y)
        rf2 = SMLRandomForestClassifier(n_estimators=12, max_depth=4, random_state=42).fit(X, y)

        self.assertEqual(rf1.predict_proba(X[:5]), rf2.predict_proba(X[:5]))
        self.assertAlmostEqual(sum(rf1.feature_importances_), 1.0, places=6)

        # Manual soft-voting verification across all constituent trees
        row = X[10]
        rf_probs = rf1.predict_proba([row])[0]
        manual_probs = [0.0, 0.0]
        for tree in rf1.trees:
            tp = tree.predict_proba([row])[0]
            manual_probs[0] += tp[0]
            manual_probs[1] += tp[1]
        manual_probs = [v / len(rf1.trees) for v in manual_probs]
        self.assertAlmostEqual(rf_probs[0], manual_probs[0], places=8)
        self.assertAlmostEqual(rf_probs[1], manual_probs[1], places=8)


class TestKMeansAndSilhouette(unittest.TestCase):
    def test_kmeans_centroid_updates_and_silhouette(self):
        X = [[0.0, 0.0], [0.2, 0.0], [10.0, 10.0], [10.2, 10.0]]
        km = SMLKMeans(k=2, init=[[0.0, 0.0], [10.0, 10.0]], random_state=42).fit(X)
        self.assertTrue(km.converged_)
        centroids_sorted = sorted(km.centroids)
        self.assertAlmostEqual(centroids_sorted[0][0], 0.1, places=6)
        self.assertAlmostEqual(centroids_sorted[1][0], 10.1, places=6)

        # Exact manual silhouette check on 1D/2D tight clusters:
        # a(i) = 0.2, b(i) = sqrt(10^2 + 10^2) ~ 14.14 -> s ~ (14.14 - 0.2) / 14.14
        sil = silhouette_score(X, km.labels_)
        expected_a = 0.2
        expected_b = (math.sqrt(10.0 ** 2 + 10.0 ** 2) + math.sqrt(9.8 ** 2 + 10.0 ** 2)) / 2.0
        expected_sil = (expected_b - expected_a) / expected_b
        self.assertAlmostEqual(sil, expected_sil, places=2)

    def test_kmeans_empty_cluster_reseeding_preserves_singleton_cluster(self):
        # Cluster 0: singleton at [0.0, 0.0]
        # Cluster 1: 3 points at [10.0, 0.0], [10.1, 0.0], [15.0, 0.0]
        # Cluster 2: initially placed far away at [1000.0, 1000.0] -> EMPTY on step 1!
        # [0.0, 0.0] is singleton, so _reseed_empty MUST steal from Cluster 1 ([15.0, 0.0])
        X = [[0.0, 0.0], [10.0, 0.0], [10.1, 0.0], [15.0, 0.0]]
        km = SMLKMeans(
            k=3,
            init=[[0.0, 0.0], [10.0, 0.0], [1000.0, 1000.0]],
            max_iter=50,
            random_state=42,
        ).fit(X)

        self.assertGreaterEqual(km.empty_cluster_reseeds_, 1)
        # All 3 clusters must be non-empty after fit
        self.assertEqual(len(set(km.labels_)), 3)
        # Singleton [0.0, 0.0] must remain in its own cluster
        self.assertEqual(km.labels_.count(km.labels_[0]), 1)

    def test_kmeans_profile_before_naming(self):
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
        for _ in range(20):
            X_beh.append([0.45, 0.42, 3.0, 28.0, 0.65, 0.40, -0.05])
            X_beh.append([0.74, 0.72, 2.0, 15.0, 0.85, 0.70, 0.04])
            X_beh.append([0.93, 0.95, 1.0, 7.5, 0.98, 0.92, 0.10])

        scaler = SMLStandardScaler()
        X_s = scaler.fit_transform(X_beh)
        km = SMLKMeans(k=3, max_iter=100, n_init=5, random_state=42).fit(X_s)

        # Before naming, K-Means has neutral IDs only
        self.assertEqual(km.cluster_names_, {0: "Cluster 0", 1: "Cluster 1", 2: "Cluster 2"})

        profiles = profile_kmeans_clusters(km, scaler, num_cols, X_s)
        names, _, rule_info = name_clusters_from_profiles(profiles)
        self.assertTrue(rule_info["centroid_accuracy_gap_met"])
        self.assertIn("caveat", rule_info)
        for p in profiles:
            p["name"] = names[p["cluster_id"]]

        by_name = {p["name"]: p for p in profiles}
        self.assertIn("Rapid Fluent Achievers", by_name)
        self.assertIn("Steady Methodical Learners", by_name)
        self.assertIn("Foundation-Building Learners", by_name)
        self.assertGreater(
            by_name["Rapid Fluent Achievers"]["centroid_original_scale"]["topic_accuracy"],
            by_name["Foundation-Building Learners"]["centroid_original_scale"]["topic_accuracy"],
        )


class TestEndToEndAndSerialization(unittest.TestCase):
    def setUp(self):
        self.rows = []
        for i in range(30):
            self.rows.append({"x1": 0.2 + i * 0.005, "x2": 30.0, "cat": "A", "y": "Beginner"})
            self.rows.append({"x1": 0.6 + i * 0.005, "x2": 15.0, "cat": "B", "y": "Intermediate"})
            self.rows.append({"x1": 0.9 + i * 0.003, "x2": 7.0, "cat": "C", "y": "Advanced"})

    def test_serialization_and_reload_parity(self):
        pipe = SMLPipeline(num_cols=["x1", "x2"], cat_cols=["cat"]).fit(self.rows)
        X = pipe.transform(self.rows)
        y = [r["y"] for r in self.rows]

        models = [
            SMLMajorityClassBaseline().fit(X, y),
            SMLLogisticRegression(lr=0.15, n_iters=150, l2_reg=0.001).fit(X, y),
            SMLDecisionTreeClassifier(max_depth=4, random_state=42).fit(X, y),
            SMLRandomForestClassifier(n_estimators=10, max_depth=4, random_state=42).fit(X, y),
        ]

        # Reload pipeline
        reloaded_pipe = pickle.loads(pickle.dumps(pipe))
        X_reloaded = reloaded_pipe.transform(self.rows[:5])
        self.assertEqual(X[:5], X_reloaded)

        for model in models:
            reloaded_model = pickle.loads(pickle.dumps(model))
            self.assertEqual(model.predict(X_reloaded), reloaded_model.predict(X_reloaded))
            self.assertEqual(model.predict_proba(X_reloaded), reloaded_model.predict_proba(X_reloaded))

        km = SMLKMeans(k=3, n_init=3, random_state=42).fit([row[:2] for row in X])
        reloaded_km = pickle.loads(pickle.dumps(km))
        self.assertEqual(km.predict([row[:2] for row in X_reloaded]), reloaded_km.predict([row[:2] for row in X_reloaded]))

    def test_logistic_regression_loss_monotone_and_metrics(self):
        pipe = SMLPipeline(num_cols=["x1", "x2"], cat_cols=["cat"]).fit(self.rows)
        X = pipe.transform(self.rows)
        y = [r["y"] for r in self.rows]

        lr = SMLLogisticRegression(lr=0.15, n_iters=150, l2_reg=0.001).fit(X, y)
        self.assertGreater(lr.loss_history_[0], lr.loss_history_[-1])
        self.assertEqual(len(lr.loss_history_), 151)

        acc = accuracy_score(y, lr.predict(X))
        bal_acc = balanced_accuracy_score(y, lr.predict(X), ["Beginner", "Intermediate", "Advanced"])
        self.assertGreaterEqual(acc, 0.95)
        self.assertGreaterEqual(bal_acc, 0.95)

        cm = confusion_matrix(["Beginner", "Intermediate", "Advanced"], ["Beginner", "Intermediate", "Intermediate"], ["Beginner", "Intermediate", "Advanced"])
        self.assertEqual(cm, [[1, 0, 0], [0, 1, 0], [0, 1, 0]])
        rep = classification_report(["Beginner", "Intermediate", "Advanced"], ["Beginner", "Intermediate", "Intermediate"], ["Beginner", "Intermediate", "Advanced"])
        self.assertIn("balanced_accuracy", rep)


class TestTrainedArtifacts(unittest.TestCase):
    def test_metadata_and_report_schema_70_15_15(self):
        meta_path = os.path.join(BASE_DIR, "models", "model_metadata.json")
        report_path = os.path.join(BASE_DIR, "notebooks", "model_comparison_report.json")
        if not os.path.exists(meta_path) or not os.path.exists(report_path):
            self.skipTest("Training artifacts not yet generated.")

        with open(meta_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
        with open(report_path, "r", encoding="utf-8") as f:
            report = json.load(f)

        for required_key in (
            "model_version",
            "random_seed",
            "class_mapping",
            "feature_schema",
            "hyperparameters",
            "training_data_metadata",
            "validation_results",
            "final_test_results",
        ):
            self.assertIn(required_key, meta)

        td = meta["training_data_metadata"]
        self.assertEqual(td["data_source"], "synthetic")
        self.assertLessEqual(abs(td["train_samples"] - 1260), 4)
        self.assertLessEqual(abs(td["validation_samples"] - 270), 2)
        self.assertLessEqual(abs(td["test_samples"] - 270), 2)
        self.assertEqual(
            td["train_samples"] + td["validation_samples"] + td["test_samples"],
            td["total_samples"],
        )
        self.assertEqual(td["total_samples"], 1800)

        sup = report["supervised_comparison"]
        for name in (
            "Majority-Class Baseline",
            "Multinomial Logistic Regression",
            "Decision Tree",
            "Random Forest",
        ):
            self.assertIn(name, sup)
            self.assertIn("validation_metrics", sup[name])
            self.assertIn("test_metrics", sup[name])
            self.assertIn("balanced_accuracy", sup[name]["test_metrics"])
            self.assertIn("confusion_matrix", sup[name]["test_metrics"])

        km = report["kmeans_clustering"]
        self.assertEqual(len(km["cluster_profiles"]), 3)
        self.assertGreaterEqual(len(km["elbow_analysis"]), 3)
        self.assertIn("separation_assessment", km)

        # Verify model selection uses Validation Macro-F1 ONLY and best_model.pkl matches
        candidate_models = ("Multinomial Logistic Regression", "Decision Tree", "Random Forest")
        val_winner = max(candidate_models, key=lambda m: meta["validation_results"][m]["macro_f1"])
        self.assertEqual(meta["best_validation_model"], val_winner)
        self.assertEqual(meta["primary_model"], val_winner)
        self.assertEqual(report["metadata"]["primary_algorithm"], val_winner)
        self.assertEqual(report["metadata"]["best_algorithm"], val_winner)

        expected_cls_map = {
            "Multinomial Logistic Regression": SMLLogisticRegression,
            "Decision Tree": SMLDecisionTreeClassifier,
            "Random Forest": SMLRandomForestClassifier,
        }
        with open(os.path.join(BASE_DIR, "models", "best_model.pkl"), "rb") as f:
            best_obj = pickle.load(f)
        self.assertIsInstance(best_obj, expected_cls_map[val_winner])

        # Verify every model's reported metrics match recomputation from its confusion matrix
        for split_key in ("validation_results", "final_test_results"):
            for m_name, res in meta[split_key].items():
                cm = res["confusion_matrix"]
                total = sum(sum(r) for r in cm)
                correct = sum(cm[i][i] for i in range(len(cm)))
                recalls, f1s, supps = [], [], []
                for i in range(len(cm)):
                    tp = cm[i][i]
                    supp = sum(cm[i])
                    fp = sum(cm[r][i] for r in range(len(cm)) if r != i)
                    prec = tp / (tp + fp) if (tp + fp) else 0.0
                    rec = tp / supp if supp else 0.0
                    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
                    recalls.append(rec)
                    f1s.append(f1)
                    supps.append(supp)
                self.assertEqual(res["accuracy"], round(correct / total, 4), f"{split_key} {m_name} acc")
                self.assertEqual(res["balanced_accuracy"], round(sum(recalls) / len(recalls), 4), f"{split_key} {m_name} bal_acc")
                self.assertEqual(res["macro_f1"], round(sum(f1s) / len(f1s), 4), f"{split_key} {m_name} macro_f1")
                self.assertEqual(
                    res["weighted_f1"],
                    round(sum(f * s for f, s in zip(f1s, supps)) / total, 4),
                    f"{split_key} {m_name} weighted_f1",
                )


if __name__ == "__main__":
    unittest.main()
