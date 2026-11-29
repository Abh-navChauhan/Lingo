"""
HTTP REST MACHINE LEARNING MICROSERVICE
---------------------------------------
Subject: BTech CSE 2nd Year - Statistical Machine Learning Lab
Project: Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Pure Python standard-library REST microservice (zero external runtime dependencies)
serving:
- GET  /health               -> Service & model readiness
- GET  /analytics/summary    -> Full SML evaluation report (all 4 models, CMs, weights, K-Means)
- GET  /analytics/dataset    -> Paginated synthetic bootstrap dataset inspection
- POST /predict              -> Real-time ML inference (Primary LR + DT/RF comparison + K-Means)
- POST /recommend            -> Explicit rule-based pedagogical recommendations
- POST /premium-eligibility  -> Merit-based premium evaluation
- POST /evaluate-session     -> Complete post-quiz evaluation pipeline
"""

import os
import sys
import csv
import json
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(BASE_DIR, "src")
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

import sml_models  # noqa: F401 - required for pickle loading

from src.predict import (
    predict_student_mastery,
    get_all_models,
    get_active_model_config,
)
from src.recommendations import generate_recommendations
from src.premium import evaluate_premium_eligibility

PORT = int(os.environ.get("ML_PORT", "8000"))


class MLRequestHandler(BaseHTTPRequestHandler):
    def _send_json(self, payload, status_code=200):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path in ("/health", "/"):
            cfg = get_active_model_config()
            try:
                bundle = get_all_models()
                loaded = {
                    "best_model": bundle.get("best_model") is not None,
                    "logistic_regression": bundle.get("logistic_regression") is not None,
                    "decision_tree": bundle.get("decision_tree") is not None,
                    "random_forest": bundle.get("random_forest") is not None,
                    "kmeans": bundle.get("kmeans") is not None,
                    "preprocessor": bundle.get("preprocessor") is not None,
                }
                meta = bundle.get("metadata") or {}
                primary_model = meta.get("best_validation_model", "unknown")
                model_version = meta.get("model_version", cfg["active_version"])
                all_ready = all(loaded.values())
            except Exception:
                loaded = {}
                primary_model = "unknown"
                model_version = cfg["active_version"]
                all_ready = False

            self._send_json(
                {
                    "status": "healthy" if all_ready else "degraded",
                    "service": "Lingo SML Adaptive Engine",
                    "active_version": cfg["active_version"],
                    "model_version": model_version,
                    "primary_model": primary_model,
                    "models_dir": cfg["models_dir_rel"],
                    "data_source": cfg["data_source"],
                    "models_loaded": loaded,
                    "framework": "Handwritten Statistical Machine Learning (Pure Python)",
                }
            )

        elif path == "/analytics/summary":
            cfg = get_active_model_config()
            report_path = cfg["report_path"]
            if os.path.exists(report_path):
                with open(report_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                self._send_json(data)
            else:
                self._send_json({"status": "pending_training"}, status_code=404)

        elif path == "/analytics/dataset":
            cfg = get_active_model_config()
            dataset_path = cfg["dataset_path"]
            if not os.path.exists(dataset_path):
                self._send_json({"error": "Synthetic dataset file not found"}, status_code=404)
                return

            try:
                limit = max(1, min(100, int(query.get("limit", ["20"])[0])))
                offset = max(0, int(query.get("offset", ["0"])[0]))
                topic_filter = query.get("topic", [None])[0]
                mastery_filter = query.get("mastery", [None])[0]
            except ValueError:
                self._send_json({"error": "Invalid pagination parameters"}, status_code=400)
                return

            with open(dataset_path, mode="r", encoding="utf-8") as f:
                rows = list(csv.DictReader(f))

            if topic_filter:
                rows = [r for r in rows if r.get("topic") == topic_filter]
            if mastery_filter:
                rows = [r for r in rows if r.get("target_mastery") == mastery_filter]

            self._send_json(
                {
                    "model_version": cfg["active_version"],
                    "data_source": cfg["data_source"],
                    "disclaimer": (
                        "Synthetic longitudinal dataset (matching production calendar feature semantics) "
                        "used for training and comparing the four handwritten SML algorithms. Kept strictly separate from real student records."
                        if cfg["data_source"] == "synthetic_longitudinal"
                        else "Synthetic bootstrap dataset used for training and comparing the four handwritten SML algorithms. Kept strictly separate from real student records."
                    ),
                    "total_matching": len(rows),
                    "offset": offset,
                    "limit": limit,
                    "records": rows[offset : offset + limit],
                }
            )

        else:
            self._send_json({"error": f"Endpoint not found: {path}"}, status_code=404)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        content_length = int(self.headers.get("Content-Length", 0))
        post_data = self.rfile.read(content_length)

        try:
            body = json.loads(post_data.decode("utf-8")) if post_data else {}
            if not isinstance(body, dict):
                raise ValueError("JSON request body must be an object.")
        except Exception as e:
            self._send_json({"error": f"Malformed JSON: {str(e)}"}, status_code=400)
            return

        try:
            if path == "/predict":
                result = predict_student_mastery(body, include_comparison=True)
                self._send_json(
                    {
                        "student_id": body.get("student_id", "guest"),
                        "topic": body.get("topic", "Spanish Basics"),
                        **result,
                    }
                )

            elif path == "/recommend":
                raw_topic_acc = body.get("recent_accuracy", body.get("topic_accuracy"))
                is_cs = bool(body.get("is_cold_start", False))
                sess_count = body.get("completed_sessions_count")
                recs = generate_recommendations(
                    predicted_mastery=body.get("predicted_mastery", "Intermediate"),
                    confidence=float(body.get("confidence", 0.5)),
                    current_topic=body.get("current_topic", body.get("topic", "Spanish Basics")),
                    topic_history=body.get("topic_history"),
                    recent_accuracy=float(raw_topic_acc) if raw_topic_acc is not None else None,
                    avg_response_time=float(body["avg_response_time"]) if body.get("avg_response_time") is not None else None,
                    cluster_name=body.get("cluster_name"),
                    is_cold_start=is_cs,
                    completed_sessions_count=int(sess_count) if sess_count is not None else None,
                )
                self._send_json(recs)

            elif path == "/premium-eligibility":
                obs = body.get("observed_metrics") if isinstance(body.get("observed_metrics"), dict) else {}
                imputed = body.get("imputed_features", [])
                is_cs = bool(body.get("is_cold_start", False))
                lessons_cnt = obs.get("completed_sessions_count", body.get("completed_lessons_count", 0 if is_cs else 1))
                obs_acc = obs.get(
                    "observed_overall_accuracy",
                    obs.get("observed_topic_accuracy", body.get("observed_accuracy", body.get("recent_accuracy"))),
                )
                active_days = obs.get("observed_active_days_7d", body.get("active_days_7d"))
                eligibility = evaluate_premium_eligibility(
                    completed_lessons_count=int(lessons_cnt) if lessons_cnt is not None else 0,
                    observed_accuracy=float(obs_acc) if obs_acc is not None else None,
                    active_days_7d=int(active_days) if active_days is not None else None,
                    is_cold_start=is_cs,
                    imputed_features=imputed,
                )
                self._send_json(eligibility)

            elif path == "/evaluate-session":
                pred_res = predict_student_mastery(body, include_comparison=True)
                mastery = pred_res["predicted_mastery"]
                conf = pred_res["confidence"]
                is_cs = bool(pred_res["is_cold_start"])
                imputed = list(pred_res.get("imputed_features") or [])
                imputed_set = set(imputed)

                # STRICTLY use raw observed metrics (never post-imputation `normalized_features`)!
                obs = body.get("observed_metrics") if isinstance(body.get("observed_metrics"), dict) else {}
                completed_sessions_count = obs.get(
                    "completed_sessions_count",
                    body.get("completed_sessions_count", 1 if is_cs else None),
                )
                if completed_sessions_count is not None:
                    completed_sessions_count = int(completed_sessions_count)

                raw_topic_acc = obs.get("observed_topic_accuracy")
                if raw_topic_acc is None and "topic_accuracy" not in imputed_set:
                    raw_topic_acc = body.get("topic_accuracy", body.get("topic_wise_accuracy"))
                observed_overall_acc = obs.get("observed_overall_accuracy")
                observed_recent_acc = (
                    float(raw_topic_acc)
                    if raw_topic_acc is not None
                    else (float(observed_overall_acc) if observed_overall_acc is not None else None)
                )
                raw_resp_time = body.get("avg_response_time")
                observed_resp_time = (
                    float(raw_resp_time)
                    if raw_resp_time is not None and "avg_response_time" not in imputed_set
                    else None
                )
                observed_topic = (
                    str(body["topic"]).strip()
                    if body.get("topic") is not None and "topic" not in imputed_set
                    else pred_res["normalized_features"]["topic"]
                )

                recs = generate_recommendations(
                    predicted_mastery=mastery,
                    confidence=conf,
                    current_topic=observed_topic,
                    topic_history=body.get("topic_history"),
                    recent_accuracy=observed_recent_acc,
                    avg_response_time=observed_resp_time,
                    cluster_name=pred_res["cluster_name"] if pred_res.get("student_cluster_visible") else None,
                    is_cold_start=is_cs,
                    completed_sessions_count=completed_sessions_count,
                )

                active_days_7d = obs.get("observed_active_days_7d", body.get("active_days_7d"))
                if (
                    active_days_7d is None
                    and "learning_consistency" not in imputed_set
                    and body.get("learning_consistency") is not None
                ):
                    active_days_7d = int(round(float(body["learning_consistency"]) * 7))

                premium_acc = (
                    float(observed_overall_acc)
                    if observed_overall_acc is not None
                    else observed_recent_acc
                )
                premium = evaluate_premium_eligibility(
                    completed_lessons_count=completed_sessions_count if completed_sessions_count is not None else (1 if is_cs else 3),
                    observed_accuracy=premium_acc,
                    active_days_7d=int(active_days_7d) if active_days_7d is not None else None,
                    is_cold_start=is_cs,
                    imputed_features=imputed,
                )

                self._send_json(
                    {
                        "prediction": pred_res,
                        "recommendations": recs,
                        "premium_eligibility": premium,
                    }
                )

            else:
                self._send_json({"error": f"Endpoint not found: {path}"}, status_code=404)

        except ValueError as e:
            self._send_json({"error": f"Invalid input: {str(e)}"}, status_code=400)
        except Exception as e:
            self._send_json({"error": f"Internal ML error: {str(e)}"}, status_code=500)

    def log_message(self, format, *args):
        sys.stdout.write(
            f"[{self.log_date_time_string()}] {self.address_string()} - {format % args}\n"
        )
        sys.stdout.flush()


def run_server(port=PORT):
    server_address = ("127.0.0.1", port)
    httpd = ThreadingHTTPServer(server_address, MLRequestHandler)
    print("=" * 72)
    print(f"Lingo SML Adaptive Learning Microservice running on http://127.0.0.1:{port}")
    print("Endpoints: /health, /analytics/summary, /analytics/dataset, /predict, /recommend, /evaluate-session")
    print("=" * 72)
    sys.stdout.flush()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping ML server.")
        httpd.server_close()


if __name__ == "__main__":
    run_server()
