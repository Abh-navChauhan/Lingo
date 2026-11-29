"""
API INTEGRATION TESTS FOR LINGO SML MICROSERVICE
------------------------------------------------
Tests MLRequestHandler GET and POST routing, serialization, pagination,
field alias handling, and real inference responses in-process (zero socket
overhead; works identically in sandboxed and CI environments).
"""

import io
import json
import os
import sys
import unittest

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from main import MLRequestHandler
from src.predict import get_active_model_config


class InProcessHandler(MLRequestHandler):
    """Lightweight test harness around MLRequestHandler without opening TCP sockets."""

    def __init__(self, method, path, body=None):
        self.command = method
        self.path = path
        self.request_version = "HTTP/1.1"
        raw_body = json.dumps(body).encode("utf-8") if body is not None else b""
        self.headers = {"Content-Length": str(len(raw_body))}
        self.rfile = io.BytesIO(raw_body)
        self.wfile = io.BytesIO()
        self.status_code = None
        self.response_headers = {}

    def send_response(self, code, message=None):
        self.status_code = code

    def send_header(self, keyword, value):
        self.response_headers[keyword] = value

    def end_headers(self):
        pass

    def log_message(self, format, *args):
        pass


class TestMLMicroserviceAPI(unittest.TestCase):
    def _get_json(self, path):
        handler = InProcessHandler("GET", path)
        handler.do_GET()
        return handler.status_code, json.loads(handler.wfile.getvalue().decode("utf-8"))

    def _post_json(self, path, payload):
        handler = InProcessHandler("POST", path, body=payload)
        handler.do_POST()
        return handler.status_code, json.loads(handler.wfile.getvalue().decode("utf-8"))

    def test_health_endpoint(self):
        status, body = self._get_json("/health")
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "healthy")
        cfg = get_active_model_config()
        with open(os.path.join(cfg["models_dir"], "model_metadata.json"), "r", encoding="utf-8") as f:
            meta = json.load(f)
        self.assertEqual(body["active_version"], cfg["active_version"])
        self.assertEqual(body["model_version"], "1.2.0")
        self.assertEqual(body["primary_model"], meta["best_validation_model"])
        self.assertEqual(body["data_source"], "synthetic_longitudinal")
        self.assertTrue(all(body["models_loaded"].values()))

    def test_analytics_summary_endpoint(self):
        status, body = self._get_json("/analytics/summary")
        self.assertEqual(status, 200)
        self.assertEqual(body["metadata"]["model_version"], "1.2.0")
        self.assertEqual(body["metadata"]["data_source"], "synthetic_longitudinal")
        self.assertIn("Multinomial Logistic Regression", body["supervised_comparison"])
        self.assertIn("Decision Tree", body["supervised_comparison"])
        self.assertIn("Random Forest", body["supervised_comparison"])
        self.assertIn("cluster_profiles", body["kmeans_clustering"])

    def test_analytics_dataset_endpoint_pagination_and_filter(self):
        status, body = self._get_json("/analytics/dataset?limit=10&offset=0&topic=Spanish%20Basics")
        self.assertEqual(status, 200)
        self.assertEqual(body["model_version"], "1.2.0")
        self.assertEqual(body["data_source"], "synthetic_longitudinal")
        self.assertEqual(len(body["records"]), 10)
        for row in body["records"]:
            self.assertEqual(row["topic"], "Spanish Basics")
            self.assertEqual(row["data_source"], "synthetic_longitudinal")

    def test_predict_high_vs_low_performer(self):
        high_payload = {
            "student_id": "test_high",
            "topic": "Spanish Basics",
            "previous_accuracy": 0.94,
            "topic_accuracy": 0.96,
            "num_attempts": 1,
            "avg_response_time": 7.0,
            "completion_rate": 1.0,
            "learning_consistency": 0.92,
            "recent_improvement": 0.10,
            "previous_mastery": "Advanced",
        }
        status_h, res_h = self._post_json("/predict", high_payload)
        self.assertEqual(status_h, 200)
        with open(os.path.join(BASE_DIR, "models", "model_metadata.json"), "r", encoding="utf-8") as f:
            meta = json.load(f)
        self.assertEqual(res_h["model_used"], meta["best_validation_model"])
        self.assertEqual(res_h["prediction_pathway"], "trained_model")
        self.assertIn("class_probabilities", res_h)
        self.assertIn("prediction_timestamp", res_h)
        self.assertEqual(res_h["imputed_features"], [])
        self.assertIn("Multinomial Logistic Regression", res_h["feature_contributions_model"])
        self.assertEqual(res_h["predicted_mastery"], "Advanced")
        self.assertEqual(res_h["cluster_name"], "Rapid Fluent Achievers")
        self.assertIn("Multinomial Logistic Regression", res_h["model_comparison"])
        self.assertIn("Decision Tree", res_h["model_comparison"])
        self.assertIn("Random Forest", res_h["model_comparison"])
        self.assertGreater(len(res_h["feature_contributions"]), 0)

        low_payload = {
            "student_id": "test_low",
            "topic": "Grammar & Verbs",
            "previous_accuracy": 0.38,
            "topic_accuracy": 0.35,
            "num_attempts": 4,
            "avg_response_time": 32.0,
            "completion_rate": 0.55,
            "learning_consistency": 0.30,
            "recent_improvement": -0.08,
            "previous_mastery": "Beginner",
        }
        status_l, res_l = self._post_json("/predict", low_payload)
        self.assertEqual(status_l, 200)
        self.assertEqual(res_l["predicted_mastery"], "Beginner")
        self.assertEqual(res_l["cluster_name"], "Foundation-Building Learners")

    def test_evaluate_session_handles_legacy_aliases_and_rule_based_label(self):
        payload = {
            "student_id": "test_cold_start",
            "topic": "Food & Dining",
            "previous_accuracy": 0.72,
            "topic_wise_accuracy": 0.72,  # legacy alias
            "number_of_attempts": 2,      # legacy alias
            "avg_response_time": 16.0,
            "completion_rate": 1.0,
            "learning_consistency": 0.50,
            "recent_improvement": 0.0,
            "previous_mastery": "Beginner",
            "is_cold_start": True,
            "topic_history": {"Food & Dining": 0.72},
        }
        status, body = self._post_json("/evaluate-session", payload)
        self.assertEqual(status, 200)

        pred = body["prediction"]
        recs = body["recommendations"]
        self.assertEqual(pred["normalized_features"]["topic_accuracy"], 0.72)
        self.assertEqual(pred["normalized_features"]["num_attempts"], 2)
        self.assertTrue(pred["is_cold_start"])

        # Verify recommendation engine is explicitly identified as rule-based logic
        self.assertEqual(recs["engine_type"], "rule_based_application_logic")
        self.assertFalse(recs["is_ml_model"])
        self.assertIn("first completed session", recs["rationale"].lower())

    def test_predict_cold_start_imputes_missing_history_and_reports_metadata(self):
        # Brand-new learner with only single-session telemetry (no fake history supplied)
        cold_payload = {
            "student_id": "new_student_01",
            "topic": "Unseen Future Topic",
            "topic_accuracy": 0.85,
            "num_attempts": 1,
            "avg_response_time": 11.0,
            "completion_rate": 1.0,
        }
        status, body = self._post_json("/predict", cold_payload)
        self.assertEqual(status, 200)
        self.assertEqual(body["prediction_pathway"], "cold_start")
        self.assertTrue(body["is_cold_start"])
        self.assertIn("model_version", body)
        self.assertIn("cluster_profile", body)
        self.assertIn("previous_accuracy", body["imputed_features"])
        self.assertIn("learning_consistency", body["imputed_features"])
        self.assertIn("recent_improvement", body["imputed_features"])
        self.assertIn("previous_mastery", body["imputed_features"])
        self.assertIn("topic", body["unknown_categories"])
        self.assertIn("class_probabilities", body)
        self.assertIn("prediction_timestamp", body)
        self.assertAlmostEqual(sum(body["probabilities"].values()), 1.0, places=2)

    def test_invalid_request_and_malformed_json_return_400(self):
        # Non-numeric value for numeric feature returns 400 Bad Request
        bad_payload = {
            "student_id": "bad_req_01",
            "topic": "Spanish Basics",
            "topic_accuracy": "not-a-number",
            "num_attempts": 1,
        }
        status, body = self._post_json("/predict", bad_payload)
        self.assertEqual(status, 400)
        self.assertIn("error", body)

        # Malformed JSON body returns 400
        handler = InProcessHandler("POST", "/predict")
        raw = b"{not-valid-json"
        handler.headers = {"Content-Length": str(len(raw))}
        handler.rfile = io.BytesIO(raw)
        handler.do_POST()
        self.assertEqual(handler.status_code, 400)

    def test_end_to_end_new_vs_returning_learner_evaluate_session(self):
        # 1. Brand-new learner (all longitudinal history null/missing)
        new_learner_payload = {
            "student_id": "stu_phase2_new",
            "previous_accuracy": None,
            "topic_accuracy": 0.80,
            "num_attempts": 2,
            "avg_response_time": 11.4,
            "completion_rate": 1.0,
            "learning_consistency": None,
            "recent_improvement": None,
            "topic": "Spanish Basics",
            "previous_mastery": None,
            "is_cold_start": True,
            "prediction_timestamp": "2026-11-29T18:00:00Z",
            "topic_history": {"Spanish Basics": 0.80},
        }
        s1, b1 = self._post_json("/evaluate-session", new_learner_payload)
        self.assertEqual(s1, 200)
        p1 = b1["prediction"]
        self.assertEqual(p1["model_used"], "Random Forest")
        self.assertEqual(p1["prediction_pathway"], "cold_start")
        self.assertTrue(p1["is_cold_start"])
        self.assertEqual(p1["prediction_timestamp"], "2026-11-29T18:00:00Z")
        self.assertEqual(
            set(p1["imputed_features"]),
            {"previous_accuracy", "learning_consistency", "recent_improvement", "previous_mastery"},
        )
        self.assertIn("cluster_profile", p1)
        self.assertFalse(b1["recommendations"]["is_ml_model"])

        # 2. Returning learner (all 9 features observed)
        returning_payload = {
            "student_id": "stu_phase2_ret",
            "previous_accuracy": 0.90,
            "topic_accuracy": 0.94,
            "num_attempts": 1,
            "avg_response_time": 8.0,
            "completion_rate": 1.0,
            "learning_consistency": 0.7143,  # 5/7 active days
            "recent_improvement": 0.06,
            "topic": "Grammar & Verbs",
            "previous_mastery": "Intermediate",
            "is_cold_start": False,
            "prediction_timestamp": "2026-11-29T18:05:00Z",
            "topic_history": {"Spanish Basics": 0.90, "Grammar & Verbs": 0.94},
        }
        s2, b2 = self._post_json("/evaluate-session", returning_payload)
        self.assertEqual(s2, 200)
        p2 = b2["prediction"]
        self.assertEqual(p2["model_used"], "Random Forest")
        self.assertEqual(p2["prediction_pathway"], "trained_model")
        self.assertFalse(p2["is_cold_start"])
        self.assertEqual(p2["imputed_features"], [])
        self.assertEqual(p2["predicted_mastery"], "Advanced")
        self.assertEqual(p2["cluster_name"], "Rapid Fluent Achievers")


if __name__ == "__main__":
    unittest.main()
