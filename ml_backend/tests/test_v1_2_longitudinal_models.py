import json
import os
import pickle
import sys
import unittest

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE_DIR, "src")
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from predict import (
    clear_model_cache,
    get_active_model_config,
    get_all_models,
    load_model_bundle,
    predict_student_mastery,
    predict_with_bundle,
)
from sml_models import SMLRandomForestClassifier


class TestV12LongitudinalModels(unittest.TestCase):
    def tearDown(self):
        os.environ.pop("LINGO_ACTIVE_MODEL_VERSION", None)
        clear_model_cache()

    def test_v1_2_is_active_and_all_artifacts_loaded_from_v1_2_directory(self):
        clear_model_cache()
        cfg = get_active_model_config()
        self.assertEqual(cfg["active_version"], "1.2.0")

        prod_bundle = get_all_models()
        expected_dir = os.path.abspath(os.path.join(BASE_DIR, "models", "v1.2.0"))
        self.assertEqual(prod_bundle["models_dir"], expected_dir)
        self.assertEqual(prod_bundle["active_version"], "1.2.0")
        self.assertEqual(prod_bundle["metadata"]["model_version"], "1.2.0")
        self.assertIsInstance(prod_bundle["best_model"], SMLRandomForestClassifier)
        self.assertEqual(
            list(prod_bundle["preprocessor"].feature_names),
            list(prod_bundle["metadata"]["feature_schema"]["feature_names"]),
        )

    def test_v1_1_preserved_and_single_setting_rollback_loads_v1_1(self):
        v11_dir = os.path.abspath(os.path.join(BASE_DIR, "models"))
        v11_meta_path = os.path.join(v11_dir, "model_metadata.json")
        with open(v11_meta_path, "r", encoding="utf-8") as f:
            v11_meta = json.load(f)
        self.assertEqual(v11_meta["model_version"], "1.1.0")
        self.assertEqual(v11_meta["training_data_metadata"]["data_file"], "student_performance.csv")

        # Simulate atomic rollback via LINGO_ACTIVE_MODEL_VERSION=1.1.0
        os.environ["LINGO_ACTIVE_MODEL_VERSION"] = "1.1.0"
        clear_model_cache()
        rollback_bundle = get_all_models()
        self.assertEqual(rollback_bundle["models_dir"], v11_dir)
        self.assertEqual(rollback_bundle["active_version"], "1.1.0")
        self.assertEqual(rollback_bundle["metadata"]["model_version"], "1.1.0")

        # Revert back to active default (1.2.0)
        os.environ.pop("LINGO_ACTIVE_MODEL_VERSION", None)
        clear_model_cache()
        restored = get_all_models()
        self.assertEqual(restored["active_version"], "1.2.0")

    def test_all_inference_pathways_active_v1_2(self):
        clear_model_cache()
        v12_bundle = load_model_bundle(os.path.join(BASE_DIR, "models", "v1.2.0"))

        # A. New learner with missing historical features (cold-start)
        cold_sample = {
            "topic_accuracy": 1.0,
            "num_attempts": 1,
            "avg_response_time": 6.69,
            "completion_rate": 1.0,
            "topic": "Spanish Basics",
            "is_cold_start": True,
            "completed_sessions_count": 1,
        }
        pred_cold = predict_student_mastery(cold_sample, include_comparison=True)
        direct_cold = predict_with_bundle(v12_bundle, cold_sample, include_comparison=True)
        self.assertEqual(pred_cold["model_version"], "1.2.0")
        self.assertEqual(pred_cold["model_used"], "Random Forest")
        self.assertEqual(pred_cold["class_probabilities"], direct_cold["class_probabilities"])
        self.assertEqual(pred_cold["prediction_pathway"], "cold_start")
        self.assertFalse(pred_cold["student_cluster_visible"])
        self.assertEqual(pred_cold["probability_calibration_status"], "uncalibrated_synthetic_experimental")
        self.assertIn("Multinomial Logistic Regression", pred_cold["feature_contributions_model"])

        # B. Returning learner with observed longitudinal history
        ret_sample = {
            "previous_accuracy": 0.86,
            "topic_accuracy": 0.91,
            "num_attempts": 1,
            "avg_response_time": 8.2,
            "completion_rate": 1.0,
            "learning_consistency": 0.7143,
            "recent_improvement": 0.06,
            "topic": "Grammar & Verbs",
            "previous_mastery": "Intermediate",
            "completed_sessions_count": 5,
        }
        pred_ret = predict_student_mastery(ret_sample, include_comparison=True)
        self.assertEqual(pred_ret["model_version"], "1.2.0")
        self.assertEqual(pred_ret["prediction_pathway"], "trained_model")
        self.assertEqual(pred_ret["imputed_features"], [])
        self.assertTrue(pred_ret["student_cluster_visible"])

        # C. Unknown topic
        unk_sample = {**ret_sample, "topic": "Subjunctive Clauses", "completed_sessions_count": 4}
        pred_unk = predict_student_mastery(unk_sample)
        self.assertEqual(pred_unk["unknown_categories"], ["topic"])
        self.assertEqual(pred_unk["model_version"], "1.2.0")

        # D. Missing & invalid feature inputs
        with self.assertRaises(ValueError):
            predict_student_mastery({**ret_sample, "topic_accuracy": "invalid-string"})
        # All numeric/categorical missing -> imputes from v1.2.0 training medians/modes without crash
        all_missing = predict_student_mastery({})
        self.assertEqual(all_missing["model_version"], "1.2.0")
        self.assertEqual(len(all_missing["imputed_features"]), 9)
        self.assertFalse(all_missing["student_cluster_visible"])

    def test_v1_2_artifacts_metadata_schema_and_training_times(self):
        v12_dir = os.path.join(BASE_DIR, "models", "v1.2.0")
        v12_meta_path = os.path.join(v12_dir, "model_metadata.json")
        v11_meta_path = os.path.join(BASE_DIR, "models", "model_metadata.json")
        self.assertTrue(os.path.exists(v12_meta_path))

        with open(v12_meta_path, "r", encoding="utf-8") as f:
            v12_meta = json.load(f)
        with open(v11_meta_path, "r", encoding="utf-8") as f:
            v11_meta = json.load(f)

        self.assertEqual(v12_meta["model_version"], "1.2.0")
        self.assertEqual(v12_meta["training_data_metadata"]["data_source"], "synthetic_longitudinal")
        self.assertEqual(
            v12_meta["training_data_metadata"]["label_source"],
            "synthetic_longitudinal_formula_of_input_features",
        )
        self.assertEqual(v12_meta["training_data_metadata"]["total_samples"], 1800)
        self.assertEqual(v12_meta["training_data_metadata"]["train_samples"], 1260)
        self.assertEqual(v12_meta["training_data_metadata"]["validation_samples"], 270)
        self.assertEqual(v12_meta["training_data_metadata"]["test_samples"], 270)

        # Schema parity with production v1.1.0
        self.assertEqual(
            v12_meta["feature_schema"]["numeric_features"],
            v11_meta["feature_schema"]["numeric_features"],
        )
        self.assertEqual(
            v12_meta["feature_schema"]["categorical_features"],
            v11_meta["feature_schema"]["categorical_features"],
        )
        self.assertEqual(
            v12_meta["feature_schema"]["feature_names"],
            v11_meta["feature_schema"]["feature_names"],
        )

        # Training time logged for every algorithm
        for key in (
            "Majority-Class Baseline",
            "Multinomial Logistic Regression",
            "Decision Tree",
            "Random Forest",
            "K-Means",
        ):
            self.assertIn(key, v12_meta["training_times_sec"])
            self.assertGreater(v12_meta["training_times_sec"][key], 0.0)

        # Selected model matches highest Validation Macro-F1 (excluding test set)
        val_macro_f1 = {
            name: v12_meta["validation_results"][name]["macro_f1"]
            for name in ("Multinomial Logistic Regression", "Decision Tree", "Random Forest")
        }
        expected_best = max(val_macro_f1, key=val_macro_f1.get)
        self.assertEqual(v12_meta["best_validation_model"], expected_best)

    def test_v1_2_pickle_reload_and_prediction_parity(self):
        v12_dir = os.path.join(BASE_DIR, "models", "v1.2.0")
        bundle = load_model_bundle(v12_dir)

        samples = [
            {
                "previous_accuracy": None,
                "topic_accuracy": 1.0,
                "num_attempts": 1,
                "avg_response_time": 6.69,
                "completion_rate": 1.0,
                "learning_consistency": None,
                "recent_improvement": None,
                "topic": "Spanish Basics",
                "previous_mastery": None,
                "is_cold_start": True,
                "completed_sessions_count": 1,
            },
            {
                "previous_accuracy": 0.85,
                "topic_accuracy": 0.90,
                "num_attempts": 1,
                "avg_response_time": 8.5,
                "completion_rate": 1.0,
                "learning_consistency": 0.7143,
                "recent_improvement": 0.06,
                "topic": "Grammar & Verbs",
                "previous_mastery": "Intermediate",
                "is_cold_start": False,
                "completed_sessions_count": 5,
            },
        ]

        reloaded_bundle = {
            k: pickle.loads(pickle.dumps(v)) if k != "metadata" else v
            for k, v in bundle.items()
        }

        for sample in samples:
            p1 = predict_with_bundle(bundle, sample, include_comparison=True)
            p2 = predict_with_bundle(reloaded_bundle, sample, include_comparison=True)
            self.assertEqual(p1["model_version"], "1.2.0")
            self.assertEqual(p1["predicted_mastery"], p2["predicted_mastery"])
            self.assertEqual(p1["class_probabilities"], p2["class_probabilities"])
            self.assertEqual(p1["cluster_id"], p2["cluster_id"])
            self.assertAlmostEqual(sum(p1["class_probabilities"].values()), 1.0, places=2)


if __name__ == "__main__":
    unittest.main()
