import json
import os
import sys
import unittest

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE_DIR, "src")
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from main import MLRequestHandler
from src.dataset_generator import generate_longitudinal_student_dataset
from src.longitudinal_features import (
    build_session_ml_features,
    compute_seven_day_consistency,
)
from src.predict import predict_student_mastery
from src.premium import evaluate_premium_eligibility, load_merit_policy
from src.recommendations import generate_recommendations
from tests.test_api import InProcessHandler


class TestPhase22BusinessLogicRepairs(unittest.TestCase):
    def test_resumed_lesson_4_of_4_consistent_recommendation_and_blocked_premium(self):
        resumed_payload = {
            "student_id": "stu_resumed_01",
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
            "prediction_timestamp": "2026-11-29T13:32:59.601Z",
            "topic_history": {"Spanish Basics": 1.0},
            "observed_metrics": {
                "observed_session_accuracy": 1.0,
                "observed_topic_accuracy": 1.0,
                "observed_overall_accuracy": 1.0,
                "observed_active_days_7d": 1,
                "observed_learning_consistency_7d": 0.1429,
                "observed_recent_improvement": None,
                "completed_sessions_count": 1,
                "session_first_try_correct": 4,
                "session_attempted_challenges": 4,
                "lesson_completed_challenges": 8,
                "lesson_total_challenges": 8,
                "session_question_coverage": 0.5,
                "lesson_completion_rate": 1.0,
            },
        }
        handler = InProcessHandler("POST", "/evaluate-session", body=resumed_payload)
        handler.do_POST()
        self.assertEqual(handler.status_code, 200)
        body = json.loads(handler.wfile.getvalue().decode("utf-8"))

        pred = body["prediction"]
        recs = body["recommendations"]
        prem = body["premium_eligibility"]

        # Recommendation cites consistent 100% (never mixing 100% and 50%) and stays neutral on difficulty
        self.assertEqual(recs["recommended_action"], "CONTINUE_LEARNING")
        self.assertIn("100%", recs["rationale"])
        self.assertNotIn("50%", recs["rationale"])
        self.assertEqual(recs["weakest_topic"]["accuracy"], 1.0)
        self.assertIn("complete 3+ sessions", recs["difficulty_adjustment"].lower())

        # K-Means hidden from student on cold-start & probability flagged uncalibrated
        self.assertFalse(pred["student_cluster_visible"])
        self.assertEqual(pred["probability_calibration_status"], "uncalibrated_synthetic_experimental")
        self.assertIsNone(recs["cluster_name"])

        # Premium MUST fail cold-start (not unlocked by imputed 0.6648 consistency!)
        self.assertFalse(prem["is_eligible"])
        self.assertEqual(prem["tier"], "FOUNDATION_FREE")
        self.assertEqual(prem["duration_days"], 0)
        self.assertIsNone(prem["unlocked_at"])
        self.assertIsNone(prem["expires_at"])

    def test_imputed_consistency_never_satisfies_premium_eligibility(self):
        res = evaluate_premium_eligibility(
            completed_lessons_count=4,
            observed_accuracy=0.92,
            active_days_7d=None,
            learning_consistency=0.85,  # should be ignored when imputed!
            is_cold_start=False,
            imputed_features=["learning_consistency"],
            predicted_mastery="Advanced",
            confidence=0.95,
        )
        self.assertFalse(res["is_eligible"])
        cons_crit = [c for c in res["criteria"] if c["key"] == "consistency_7d"][0]
        self.assertFalse(cons_crit["passed"])

    def test_one_or_two_sessions_fail_and_three_qualifying_sessions_pass(self):
        policy = load_merit_policy()
        self.assertEqual(policy["min_completed_lessons"], 3)
        self.assertAlmostEqual(policy["min_first_attempt_accuracy"], 0.70)
        self.assertEqual(policy["min_active_days_7d"], 5)

        for count in (1, 2):
            fail_res = evaluate_premium_eligibility(
                completed_lessons_count=count,
                observed_accuracy=1.0,
                active_days_7d=6,
                is_cold_start=(count == 1),
                imputed_features=[],
            )
            self.assertFalse(fail_res["is_eligible"])

        pass_res = evaluate_premium_eligibility(
            completed_lessons_count=3,
            observed_accuracy=0.75,
            active_days_7d=5,
            is_cold_start=False,
            imputed_features=[],
        )
        self.assertTrue(pass_res["is_eligible"])
        self.assertEqual(pass_res["tier"], policy["tier_name"])
        self.assertEqual(pass_res["progress_percentage"], 100)
        self.assertIsNone(pass_res["unlocked_at"])  # Never auto-activates before claim

    def test_recommendation_never_cites_imputed_topic_accuracy(self):
        # Missing topic_accuracy -> predict_student_mastery imputes ~0.72315 for model ONLY
        payload = {
            "student_id": "stu_missing_acc",
            "topic": "Spanish Basics",
            "previous_accuracy": 0.80,
            "topic_accuracy": None,
            "num_attempts": 1,
            "avg_response_time": 10.0,
            "completion_rate": 1.0,
            "learning_consistency": 0.7143,
            "recent_improvement": 0.05,
            "previous_mastery": "Intermediate",
            "is_cold_start": False,
            "completed_sessions_count": 4,
            "topic_history": {},
        }
        handler = InProcessHandler("POST", "/evaluate-session", body=payload)
        handler.do_POST()
        body = json.loads(handler.wfile.getvalue().decode("utf-8"))
        recs = body["recommendations"]
        # Imputed median 72% must NOT be reported as student's accuracy
        self.assertEqual(recs["recommended_action"], "CONTINUE_LEARNING")
        self.assertNotIn("72%", recs["rationale"])

    def test_kmeans_visibility_requires_3_sessions_and_zero_imputed_numeric_features(self):
        base = {
            "previous_accuracy": 0.85,
            "topic_accuracy": 0.90,
            "num_attempts": 1,
            "avg_response_time": 9.0,
            "completion_rate": 1.0,
            "learning_consistency": 0.7143,
            "recent_improvement": 0.05,
            "topic": "Spanish Basics",
            "previous_mastery": "Intermediate",
        }
        r2 = predict_student_mastery({**base, "completed_sessions_count": 2})
        self.assertFalse(r2["student_cluster_visible"])

        r3 = predict_student_mastery({**base, "completed_sessions_count": 3})
        self.assertTrue(r3["student_cluster_visible"])
        self.assertIn("cluster_distances", r3)

    def test_longitudinal_synthetic_generator_uses_operational_calendar_definitions(self):
        rows = generate_longitudinal_student_dataset(n_students=10, sessions_per_student=5, random_state=42)
        self.assertEqual(len(rows), 40)  # 10 students * (5 - 1 non-cold-start sessions)
        valid_7d = {round(d / 7.0, 4) for d in range(8)}
        for row in rows:
            self.assertEqual(row["data_source"], "synthetic_longitudinal")
            self.assertIn(row["learning_consistency"], valid_7d)
            self.assertGreaterEqual(row["recent_improvement"], -1.0)
            self.assertLessEqual(row["recent_improvement"], 1.0)


if __name__ == "__main__":
    unittest.main()
