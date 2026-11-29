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
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(BASE_DIR, "src")
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

import sml_models  # noqa: F401 - required for pickle loading

from src.predict import predict_student_mastery, get_all_models
from src.recommendations import generate_recommendations
from src.premium import evaluate_premium_eligibility

PORT = int(os.environ.get("ML_PORT", "8000"))
REPORT_PATH = os.path.join(BASE_DIR, "notebooks", "model_comparison_report.json")
DATASET_PATH = os.path.join(BASE_DIR, "data", "student_performance.csv")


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
            try:
                bundle = get_all_models()
                loaded = {
                    "logistic_regression": bundle["logistic_regression"] is not None,
                    "decision_tree": bundle["decision_tree"] is not None,
                    "random_forest": bundle["random_forest"] is not None,
                    "kmeans": bundle["kmeans"] is not None,
                    "preprocessor": bundle["preprocessor"] is not None,
                }
                all_ready = all(loaded.values())
            except Exception:
                loaded = {}
                all_ready = False

            self._send_json(
                {
                    "status": "healthy" if all_ready else "degraded",
                    "service": "Lingo SML Adaptive Engine",
                    "primary_model": "Multinomial Logistic Regression",
                    "models_loaded": loaded,
                    "framework": "Handwritten Statistical Machine Learning (Pure Python)",
                }
            )

        elif path == "/analytics/summary":
            if os.path.exists(REPORT_PATH):
                with open(REPORT_PATH, "r", encoding="utf-8") as f:
                    data = json.load(f)
                self._send_json(data)
            else:
                self._send_json({"status": "pending_training"}, status_code=404)

        elif path == "/analytics/dataset":
            if not os.path.exists(DATASET_PATH):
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

            with open(DATASET_PATH, mode="r", encoding="utf-8") as f:
                rows = list(csv.DictReader(f))

            if topic_filter:
                rows = [r for r in rows if r.get("topic") == topic_filter]
            if mastery_filter:
                rows = [r for r in rows if r.get("target_mastery") == mastery_filter]

            self._send_json(
                {
                    "data_source": "synthetic_bootstrap",
                    "disclaimer": (
                        "Synthetic bootstrap dataset used for training and comparing the four "
                        "handwritten SML algorithms. Kept strictly separate from real student records."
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
                recs = generate_recommendations(
                    predicted_mastery=body.get("predicted_mastery", "Intermediate"),
                    confidence=float(body.get("confidence", 0.5)),
                    current_topic=body.get("current_topic", body.get("topic", "Spanish Basics")),
                    topic_history=body.get("topic_history"),
                    recent_accuracy=float(
                        body.get("recent_accuracy", body.get("topic_accuracy", 0.5))
                    ),
                    avg_response_time=float(body.get("avg_response_time", 15.0)),
                    cluster_name=body.get("cluster_name"),
                    is_cold_start=bool(body.get("is_cold_start", False)),
                )
                self._send_json(recs)

            elif path == "/premium-eligibility":
                eligibility = evaluate_premium_eligibility(
                    predicted_mastery=body.get("predicted_mastery", "Beginner"),
                    confidence=float(body.get("confidence", 0.5)),
                    learning_consistency=float(body.get("learning_consistency", 0.5)),
                    recent_improvement=float(body.get("recent_improvement", 0.0)),
                    recent_accuracy=float(
                        body.get("recent_accuracy", body.get("topic_accuracy", 0.5))
                    ),
                    number_of_attempts=int(
                        body.get("num_attempts", body.get("number_of_attempts", 1))
                    ),
                )
                self._send_json(eligibility)

            elif path == "/evaluate-session":
                pred_res = predict_student_mastery(body, include_comparison=True)
                norm = pred_res["normalized_features"]
                mastery = pred_res["predicted_mastery"]
                conf = pred_res["confidence"]

                recs = generate_recommendations(
                    predicted_mastery=mastery,
                    confidence=conf,
                    current_topic=norm["topic"],
                    topic_history=body.get("topic_history"),
                    recent_accuracy=norm["topic_accuracy"],
                    avg_response_time=norm["avg_response_time"],
                    cluster_name=pred_res["cluster_name"],
                    is_cold_start=bool(body.get("is_cold_start", False)),
                )

                premium = evaluate_premium_eligibility(
                    predicted_mastery=mastery,
                    confidence=conf,
                    learning_consistency=norm["learning_consistency"],
                    recent_improvement=norm["recent_improvement"],
                    recent_accuracy=norm["topic_accuracy"],
                    number_of_attempts=norm["num_attempts"],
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

        except Exception as e:
            self._send_json({"error": f"Internal ML error: {str(e)}"}, status_code=500)

    def log_message(self, format, *args):
        sys.stdout.write(
            f"[{self.log_date_time_string()}] {self.address_string()} - {format % args}\n"
        )
        sys.stdout.flush()


def run_server(port=PORT):
    server_address = ("127.0.0.1", port)
    httpd = HTTPServer(server_address, MLRequestHandler)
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
