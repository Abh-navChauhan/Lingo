"""
MODEL TRAINING, VALIDATION & ALGORITHM COMPARISON PIPELINE
----------------------------------------------------------
Subject: BTech CSE 2nd Year - Statistical Machine Learning Lab
Project: Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Methodology (strictly leak-free):
1. Stratified 60% Train / 20% Validation / 20% Holdout Test split.
2. Fit SMLPipeline (Z-score scaling + One-Hot encoding) on Train ONLY.
3. Tune hyperparameters on Validation set ONLY (Test set is never touched).
4. Evaluate all three handwritten supervised models on both Validation and
   untouched Holdout Test sets:
   - Multinomial Logistic Regression (Primary production mastery classifier)
   - Decision Tree Classifier (Comparison & interpretable rule extraction)
   - Random Forest Classifier (Ensemble comparison & feature importance)
5. Fit handwritten K-Means clustering on standardized behavioral features,
   dynamically assign semantic cluster profiles from original-scale centroids,
   and compute Silhouette + Elbow analysis (K = 2..5).
6. Serialize all trained models and export a transparent JSON report that
   explicitly marks synthetic bootstrap data provenance.
"""

import os
import sys
import csv
import json
import math
import pickle
from collections import Counter
from datetime import datetime, timezone

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from sml_models import (
    SMLPipeline,
    SMLLogisticRegression,
    SMLDecisionTreeClassifier,
    SMLRandomForestClassifier,
    SMLKMeans,
    stratified_train_val_test_split,
    compute_kmeans_elbow,
    accuracy_score,
    confusion_matrix,
    classification_report,
    generate_confusion_matrix_svg,
    generate_model_comparison_svg,
)

NUM_COLS = [
    "previous_accuracy",
    "topic_accuracy",
    "num_attempts",
    "avg_response_time",
    "completion_rate",
    "learning_consistency",
    "recent_improvement",
]

CAT_COLS = [
    "topic",
    "previous_mastery",
]

TARGET_COL = "target_mastery"
MASTERY_CLASSES = ["Beginner", "Intermediate", "Advanced"]
PRIMARY_MODEL_NAME = "Multinomial Logistic Regression"


def load_data(filepath: str):
    with open(filepath, mode="r", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def compute_dataset_summary(rows):
    """Computes descriptive statistics for the synthetic bootstrap dataset."""
    class_counts = dict(Counter(r[TARGET_COL] for r in rows))
    topic_counts = dict(Counter(r["topic"] for r in rows))

    feature_stats = {}
    for col in NUM_COLS:
        vals = [float(r[col]) for r in rows]
        n = len(vals)
        mean = sum(vals) / n
        var = sum((v - mean) ** 2 for v in vals) / max(1, n - 1)
        feature_stats[col] = {
            "min": round(min(vals), 4),
            "max": round(max(vals), 4),
            "mean": round(mean, 4),
            "std": round(math.sqrt(var), 4),
        }

    return {
        "data_source": "synthetic_bootstrap",
        "total_records": len(rows),
        "unique_synthetic_students": len(set(r["student_id"] for r in rows)),
        "class_distribution": {cls: class_counts.get(cls, 0) for cls in MASTERY_CLASSES},
        "topic_distribution": topic_counts,
        "numerical_feature_stats": feature_stats,
        "categorical_features": CAT_COLS,
    }


def evaluate_predictions(y_true, y_pred):
    report = classification_report(y_true, y_pred, labels=MASTERY_CLASSES)
    cm = confusion_matrix(y_true, y_pred, labels=MASTERY_CLASSES)
    return {
        "accuracy": report["accuracy"],
        "macro_f1": report["macro avg"]["f1-score"],
        "weighted_f1": report["weighted avg"]["f1-score"],
        "macro_precision": report["macro avg"]["precision"],
        "macro_recall": report["macro avg"]["recall"],
        "confusion_matrix": cm,
        "classification_report": report,
    }


def tune_on_validation(X_train, y_train, X_val, y_val):
    """
    Hyperparameter tuning strictly on the Validation set.
    The Holdout Test set is NEVER used here.
    """
    candidates = {
        PRIMARY_MODEL_NAME: [
            {"lr": 0.08, "n_iters": 450, "l2_reg": 0.001},
            {"lr": 0.12, "n_iters": 500, "l2_reg": 0.002},
            {"lr": 0.15, "n_iters": 500, "l2_reg": 0.005},
        ],
        "Decision Tree": [
            {"max_depth": 4, "min_samples_split": 8},
            {"max_depth": 5, "min_samples_split": 6},
            {"max_depth": 6, "min_samples_split": 6},
        ],
        "Random Forest": [
            {"n_estimators": 15, "max_depth": 5, "min_samples_split": 6, "random_state": 42},
            {"n_estimators": 20, "max_depth": 6, "min_samples_split": 5, "random_state": 42},
        ],
    }

    constructors = {
        PRIMARY_MODEL_NAME: SMLLogisticRegression,
        "Decision Tree": SMLDecisionTreeClassifier,
        "Random Forest": SMLRandomForestClassifier,
    }

    tuning_log = {}
    selected_models = {}
    selected_configs = {}

    for model_name, configs in candidates.items():
        cls = constructors[model_name]
        trials = []
        best_val_f1 = -1.0
        best_model = None
        best_cfg = None

        for cfg in configs:
            model = cls(**cfg)
            model.fit(X_train, y_train)
            val_pred = model.predict(X_val)
            val_rep = classification_report(y_val, val_pred, labels=MASTERY_CLASSES)
            val_f1 = val_rep["macro avg"]["f1-score"]
            val_acc = val_rep["accuracy"]

            trials.append(
                {
                    "params": cfg,
                    "val_accuracy": val_acc,
                    "val_macro_f1": val_f1,
                }
            )
            if val_f1 > best_val_f1:
                best_val_f1 = val_f1
                best_model = model
                best_cfg = cfg

        tuning_log[model_name] = {
            "selection_criterion": "Highest Validation Macro-F1 (Test set untouched)",
            "selected_params": best_cfg,
            "best_val_macro_f1": best_val_f1,
            "trials": trials,
        }
        selected_models[model_name] = best_model
        selected_configs[model_name] = best_cfg

    return selected_models, selected_configs, tuning_log


def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_path = os.path.join(base_dir, "data", "student_performance.csv")
    models_dir = os.path.join(base_dir, "models")
    notebooks_dir = os.path.join(base_dir, "notebooks")
    os.makedirs(models_dir, exist_ok=True)
    os.makedirs(notebooks_dir, exist_ok=True)

    print("=" * 72)
    print("LINGO SML PIPELINE - HANDWRITTEN TRAINING, VALIDATION & EVALUATION")
    print("=" * 72)

    # 1. Load Synthetic Bootstrap Dataset
    raw_data = load_data(data_path)
    dataset_summary = compute_dataset_summary(raw_data)
    print(f"[1/6] Loaded synthetic bootstrap dataset: {len(raw_data)} records")

    # 2. Stratified Train / Validation / Test Split (60 / 20 / 20)
    train_rows, val_rows, test_rows = stratified_train_val_test_split(
        raw_data, target_col=TARGET_COL, train_ratio=0.60, val_ratio=0.20, test_ratio=0.20, seed=42
    )
    print(
        f"[2/6] Stratified Split -> Train: {len(train_rows)} | Val: {len(val_rows)} | Holdout Test: {len(test_rows)}"
    )

    # 3. Fit Preprocessing Pipeline strictly on Train set
    pipeline = SMLPipeline(num_cols=NUM_COLS, cat_cols=CAT_COLS)
    X_train = pipeline.fit_transform(train_rows)
    y_train = [r[TARGET_COL] for r in train_rows]

    X_val = pipeline.transform(val_rows)
    y_val = [r[TARGET_COL] for r in val_rows]

    X_test = pipeline.transform(test_rows)
    y_test = [r[TARGET_COL] for r in test_rows]
    print(f"[3/6] Preprocessing fitted on Train only -> {len(pipeline.feature_names)} features")

    # 4. Tune on Validation & Evaluate on Untouched Holdout Test
    print("[4/6] Tuning hyperparameters on Validation set (Test set held out)...")
    fitted_models, selected_configs, tuning_log = tune_on_validation(
        X_train, y_train, X_val, y_val
    )

    comparison_results = {}
    for name, model in fitted_models.items():
        val_eval = evaluate_predictions(y_val, model.predict(X_val))
        test_eval = evaluate_predictions(y_test, model.predict(X_test))

        entry = {
            "role": (
                "Primary Supervised Mastery Classifier"
                if name == PRIMARY_MODEL_NAME
                else "Supervised Comparison & Explainability"
                if name == "Decision Tree"
                else "Supervised Ensemble Comparison"
            ),
            "hyperparameters": selected_configs[name],
            "validation_metrics": val_eval,
            "test_metrics": test_eval,
            # Top-level aliases for holdout test metrics (convenience & backward compat)
            "accuracy": test_eval["accuracy"],
            "macro_f1": test_eval["macro_f1"],
            "weighted_f1": test_eval["weighted_f1"],
            "macro_precision": test_eval["macro_precision"],
            "macro_recall": test_eval["macro_recall"],
            "confusion_matrix": test_eval["confusion_matrix"],
            "classification_report": test_eval["classification_report"],
        }

        if isinstance(model, SMLLogisticRegression):
            entry["feature_weights"] = model.get_feature_weights(pipeline.feature_names)
            entry["loss_history"] = model.loss_history_
        elif isinstance(model, SMLDecisionTreeClassifier):
            entry["feature_importances"] = {
                fname: round(imp, 4)
                for fname, imp in zip(pipeline.feature_names, model.feature_importances_)
            }
            entry["decision_rules"] = model.export_rules(pipeline.feature_names, max_rules=10)
        elif isinstance(model, SMLRandomForestClassifier):
            entry["feature_importances"] = {
                fname: round(imp, 4)
                for fname, imp in zip(pipeline.feature_names, model.feature_importances_)
            }

        comparison_results[name] = entry
        print(
            f"      -> {name:32s} | Val Macro-F1: {val_eval['macro_f1']:.4f} | "
            f"Test Acc: {test_eval['accuracy']:.2%} | Test Macro-F1: {test_eval['macro_f1']:.4f}"
        )

    # 5. Unsupervised K-Means Behavioral Clustering (with dynamic semantic naming)
    print("[5/6] Training Handwritten K-Means Clustering + Elbow & Silhouette Analysis...")
    n_num = len(NUM_COLS)
    X_train_cluster = [row[:n_num] for row in X_train]
    X_test_cluster = [row[:n_num] for row in X_test]

    kmeans = SMLKMeans(k=3, max_iter=100, random_state=42)
    kmeans.fit(X_train_cluster)
    cluster_profiles = kmeans.assign_semantic_profiles(pipeline.scaler, NUM_COLS, X_train_cluster)

    train_cluster_labels = kmeans.predict(X_train_cluster)
    test_cluster_labels = kmeans.predict(X_test_cluster)
    train_sil = kmeans.silhouette_score(X_train_cluster, train_cluster_labels)
    test_sil = kmeans.silhouette_score(X_test_cluster, test_cluster_labels)
    elbow_curve = compute_kmeans_elbow(X_train_cluster, k_values=(2, 3, 4, 5), max_iter=80, random_state=42)

    print(f"      K-Means (K=3) Inertia: {kmeans.inertia_:.2f} | Train Sil: {train_sil:.4f} | Test Sil: {test_sil:.4f}")
    for c_id, prof in sorted(cluster_profiles.items()):
        print(
            f"      Cluster {c_id} -> {prof['name']} ({prof['train_share_pct']}% | "
            f"avg topic_acc={prof['centroid_original_scale']['topic_accuracy']:.2f}, "
            f"resp_time={prof['centroid_original_scale']['avg_response_time']:.1f}s)"
        )

    # 6. Serialize All Models & Evaluation Report
    print("[6/6] Serializing models and exporting evaluation report...")
    primary_model = fitted_models[PRIMARY_MODEL_NAME]
    dt_model = fitted_models["Decision Tree"]
    rf_model = fitted_models["Random Forest"]

    artifacts = {
        "best_model.pkl": primary_model,
        "logistic_regression_model.pkl": primary_model,
        "decision_tree_model.pkl": dt_model,
        "random_forest_model.pkl": rf_model,
        "preprocessor.pkl": pipeline,
        "kmeans_model.pkl": kmeans,
    }
    for filename, obj in artifacts.items():
        with open(os.path.join(models_dir, filename), "wb") as f:
            pickle.dump(obj, f)

    full_report = {
        "metadata": {
            "generated_at_utc": datetime.now(timezone.utc).isoformat(),
            "data_source": "synthetic_bootstrap",
            "synthetic_data_disclaimer": (
                "All training, validation, and holdout test metrics below are computed on "
                "the synthetic bootstrap dataset (1,800 simulated records) for academic SML "
                "algorithm demonstration. They do NOT represent real-world classroom accuracy."
            ),
            "total_samples": len(raw_data),
            "train_samples": len(train_rows),
            "validation_samples": len(val_rows),
            "test_samples": len(test_rows),
            "split_strategy": "Stratified 60% Train / 20% Validation / 20% Holdout Test (seed=42)",
            "primary_algorithm": PRIMARY_MODEL_NAME,
            "best_algorithm": PRIMARY_MODEL_NAME,
            "classes": MASTERY_CLASSES,
            "feature_names": pipeline.feature_names,
            "numeric_features": NUM_COLS,
            "categorical_features": CAT_COLS,
        },
        "dataset_summary": dataset_summary,
        "hyperparameter_tuning": tuning_log,
        "supervised_comparison": comparison_results,
        "kmeans_clustering": {
            "k": kmeans.k,
            "inertia": kmeans.inertia_,
            "n_iterations": kmeans.n_iter_,
            "silhouette_score": train_sil,
            "test_silhouette_score": test_sil,
            "clustering_features": NUM_COLS,
            "clusters": {str(k): v for k, v in kmeans.cluster_names_.items()},
            "cluster_profiles": list(cluster_profiles.values()),
            "elbow_analysis": elbow_curve,
        },
        "recommendation_engine_note": (
            "The personalized recommendation engine is deterministic rule-based application logic "
            "that consumes live ML mastery predictions, K-Means behavioral clusters, and learner "
            "history. It is NOT an additional trained machine learning model."
        ),
    }

    report_json_path = os.path.join(notebooks_dir, "model_comparison_report.json")
    with open(report_json_path, "w", encoding="utf-8") as f:
        json.dump(full_report, f, indent=2)

    # Generate SVGs for primary model and comparison
    cm_svg = generate_confusion_matrix_svg(
        comparison_results[PRIMARY_MODEL_NAME]["confusion_matrix"],
        MASTERY_CLASSES,
        title=f"Confusion Matrix: {PRIMARY_MODEL_NAME} (Holdout Test)",
    )
    with open(os.path.join(notebooks_dir, "confusion_matrix.svg"), "w", encoding="utf-8") as f:
        f.write(cm_svg)

    comp_svg = generate_model_comparison_svg(comparison_results)
    with open(os.path.join(notebooks_dir, "model_comparison.svg"), "w", encoding="utf-8") as f:
        f.write(comp_svg)

    print(f"[OK] Saved 6 model artifacts in {models_dir}")
    print(f"[OK] Exported evaluation report to {report_json_path}")
    print("Training & validation pipeline completed successfully.")


if __name__ == "__main__":
    main()
