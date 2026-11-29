"""
COMPATIBLE CROSS-VERSION MODEL COMPARISON (v1.1.0 vs. v1.2.0)
---------------------------------------------------------------
Evaluates both v1.1.0 (bootstrap-trained) and v1.2.0 (longitudinal-trained)
bundles side-by-side on the EXACT SAME held-out evaluation splits so scores are
never compared across mismatched datasets as though they were equivalent.
"""

import json
import os
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE_DIR, "src")
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from predict import load_model_bundle, predict_with_bundle
from sml_models import evaluate_classifier, silhouette_score, stratified_train_val_test_split
from train import MASTERY_CLASSES, TARGET_COL, load_data


def _evaluate_bundle_on_rows(bundle, rows, classes=MASTERY_CLASSES):
    preprocessor = bundle["preprocessor"]
    kmeans = bundle["kmeans"]
    X = preprocessor.transform(rows)
    y_true = [r[TARGET_COL] for r in rows]

    models = {
        "Majority-Class Baseline": bundle["majority_baseline"],
        "Multinomial Logistic Regression": bundle["logistic_regression"],
        "Decision Tree": bundle["decision_tree"],
        "Random Forest": bundle["random_forest"],
        "Selected Best Model": bundle["best_model"],
    }
    supervised = {}
    for name, model in models.items():
        if model is None:
            continue
        supervised[name] = evaluate_classifier(y_true, model.predict(X), classes)

    n_num = len(preprocessor.num_cols)
    X_cluster = [row[:n_num] for row in X]
    k_labels = kmeans.predict(X_cluster)
    sil = round(silhouette_score(X_cluster, k_labels, sample_size=min(400, len(X_cluster)), random_state=42), 4)

    return {
        "model_version": (bundle.get("metadata") or {}).get("model_version", "unknown"),
        "selected_model": (bundle.get("metadata") or {}).get("best_validation_model", "unknown"),
        "n_samples": len(rows),
        "supervised": supervised,
        "kmeans_silhouette": sil,
    }


def run_version_comparison():
    v11_dir = os.path.join(BASE_DIR, "models")
    v12_dir = os.path.join(BASE_DIR, "models", "v1.2.0")
    bundle_v11 = load_model_bundle(v11_dir)
    bundle_v12 = load_model_bundle(v12_dir)

    # Holdout test sets ONLY (never training rows), stratified with seed=42
    long_csv = os.path.join(BASE_DIR, "data", "student_performance_longitudinal_v1.2.csv")
    boot_csv = os.path.join(BASE_DIR, "data", "student_performance.csv")

    _, _, long_test = stratified_train_val_test_split(
        load_data(long_csv), TARGET_COL, train_ratio=0.70, val_ratio=0.15, test_ratio=0.15, seed=42
    )
    _, _, boot_test = stratified_train_val_test_split(
        load_data(boot_csv), TARGET_COL, train_ratio=0.70, val_ratio=0.15, test_ratio=0.15, seed=42
    )

    production_probes = [
        {
            "probe_name": "cold_start_resumed_session",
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
            "probe_name": "returning_struggling_learner",
            "previous_accuracy": 0.45,
            "topic_accuracy": 0.40,
            "num_attempts": 3,
            "avg_response_time": 26.0,
            "completion_rate": 0.625,
            "learning_consistency": 0.2857,  # 2/7 UTC days
            "recent_improvement": -0.05,
            "topic": "Grammar & Verbs",
            "previous_mastery": "Beginner",
            "is_cold_start": False,
            "completed_sessions_count": 4,
        },
        {
            "probe_name": "returning_consistent_high_performer",
            "previous_accuracy": 0.88,
            "topic_accuracy": 0.92,
            "num_attempts": 1,
            "avg_response_time": 8.0,
            "completion_rate": 1.0,
            "learning_consistency": 0.8571,  # 6/7 UTC days
            "recent_improvement": 0.08,
            "topic": "Food & Dining",
            "previous_mastery": "Intermediate",
            "is_cold_start": False,
            "completed_sessions_count": 6,
        },
    ]

    probe_results = []
    for probe in production_probes:
        p11 = predict_with_bundle(bundle_v11, probe, include_comparison=True)
        p12 = predict_with_bundle(bundle_v12, probe, include_comparison=True)
        probe_results.append({
            "probe_name": probe["probe_name"],
            "v1.1.0": {
                "predicted_mastery": p11["predicted_mastery"],
                "confidence": p11["confidence"],
                "cluster_name": p11["cluster_name"],
                "student_cluster_visible": p11["student_cluster_visible"],
                "imputed_features": p11["imputed_features"],
            },
            "v1.2.0": {
                "predicted_mastery": p12["predicted_mastery"],
                "confidence": p12["confidence"],
                "cluster_name": p12["cluster_name"],
                "student_cluster_visible": p12["student_cluster_visible"],
                "imputed_features": p12["imputed_features"],
            },
        })

    comparison_report = {
        "evaluation_note": (
            "Each dataset benchmark evaluates BOTH v1.1.0 and v1.2.0 on the exact same "
            "held-out final test split so cross-version comparisons remain methodologically fair."
        ),
        "on_longitudinal_v1_2_holdout_test": {
            "dataset": "student_performance_longitudinal_v1.2.csv (15% Final Test, seed=42)",
            "v1.1.0": _evaluate_bundle_on_rows(bundle_v11, long_test),
            "v1.2.0": _evaluate_bundle_on_rows(bundle_v12, long_test),
        },
        "on_bootstrap_v1_1_holdout_test": {
            "dataset": "student_performance.csv (15% Final Test, seed=42)",
            "v1.1.0": _evaluate_bundle_on_rows(bundle_v11, boot_test),
            "v1.2.0": _evaluate_bundle_on_rows(bundle_v12, boot_test),
        },
        "production_schema_probes": probe_results,
    }

    out_path = os.path.join(BASE_DIR, "notebooks", "v1.2.0", "version_comparison_report.json")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(comparison_report, f, indent=2)

    print(json.dumps(comparison_report, indent=2))
    return comparison_report


if __name__ == "__main__":
    run_version_comparison()
