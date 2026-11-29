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
        self.assertEqual(body["primary_model"], "Multinomial Logistic Regression")
        self.assertTrue(all(body["models_loaded"].values()))

    def test_analytics_summary_endpoint(self):
        status, body = self._get_json("/analytics/summary")
        self.assertEqual(status, 200)
        self.assertEqual(body["metadata"]["data_source"], "synthetic_bootstrap")
        self.assertIn("Multinomial Logistic Regression", body["supervised_comparison"])
        self.assertIn("Decision Tree", body["supervised_comparison"])
        self.assertIn("Random Forest", body["supervised_comparison"])
        self.assertIn("cluster_profiles", body["kmeans_clustering"])

    def test_analytics_dataset_endpoint_pagination_and_filter(self):
        status, body = self._get_json("/analytics/dataset?limit=10&offset=0&topic=Spanish%20Basics")
        self.assertEqual(status, 200)
        self.assertEqual(body["data_source"], "synthetic_bootstrap")
        self.assertEqual(len(body["records"]), 10)
        for row in body["records"]:
            self.assertEqual(row["topic"], "Spanish Basics")
            self.assertEqual(row["data_source"], "synthetic")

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


if __name__ == "__main__":
    unittest.main()
