"""
MODEL TRAINING, VALIDATION & ALGORITHM COMPARISON PIPELINE
----------------------------------------------------------
Subject : BTech CSE 2nd Year - Statistical Machine Learning Lab
Project : Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Leak-free methodology:
1. Stratified 70% Train / 15% Validation / 15% Final Test split (seed=42).
   For 1,800 synthetic records: 1,260 Train / 270 Validation / 270 Final Test.
2. Fit SMLPipeline (missing-value imputation + Z-score scaling + One-Hot encoding)
   strictly on Training data only.
3. Tune hyperparameters and compare models on Validation data ONLY using Macro-F1.
   The Final Test dataset is NEVER touched until model selection is complete.
4. Evaluate all models once on the held-out Final Test set, alongside a simple
   Majority-Class Baseline:
   - Majority-Class Baseline (reference floor)
   - Multinomial Logistic Regression (primary supervised classifier)
   - Decision Tree Classifier (comparison & interpretable rules)
   - Random Forest Classifier (ensemble comparison & feature importance)
5. Fit K-Means clustering on standardized behavioral features (Train only),
   inspect centroids in original units via `profile_kmeans_clusters`, and ONLY
   THEN derive descriptive cluster names via `name_clusters_from_profiles`.
6. Serialize all trained models, baseline, preprocessor, and `model_metadata.json`
   plus `notebooks/model_comparison_report.json` and SVG charts.

Supports configurable `--data-path` and `--target-col` so future datasets with
independently collected real assessment outcomes can be trained seamlessly.
"""

import argparse
import csv
import json
import math
import os
import pickle
import sys
import time
from collections import Counter
from datetime import datetime, timezone

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from sml_models import (
    SMLPipeline,
    SMLMajorityClassBaseline,
    SMLLogisticRegression,
    SMLDecisionTreeClassifier,
    SMLRandomForestClassifier,
    SMLKMeans,
    stratified_train_val_test_split,
    compute_kmeans_elbow,
    profile_kmeans_clusters,
    name_clusters_from_profiles,
    evaluate_classifier,
    is_missing,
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
BASELINE_MODEL_NAME = "Majority-Class Baseline"
MODEL_VERSION = "1.1.0"
DEFAULT_SEED = 42


def load_data(filepath: str):
    with open(filepath, mode="r", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def compute_dataset_summary(rows, target_col=TARGET_COL, classes=MASTERY_CLASSES):
    """Computes descriptive statistics and provenance summary for the dataset."""
    class_counts = dict(Counter(r[target_col] for r in rows))
    topic_counts = dict(Counter(r.get("topic", "Unknown") for r in rows))
    data_sources = sorted({r.get("data_source", "unknown") for r in rows})
    label_sources = sorted({r.get("label_source", "unknown") for r in rows})

    feature_stats = {}
    for col in NUM_COLS:
        vals = [float(r[col]) for r in rows if not is_missing(r.get(col))]
        n = len(vals)
        if n == 0:
            continue
        mean = sum(vals) / n
        var = sum((v - mean) ** 2 for v in vals) / max(1, n - 1)
        feature_stats[col] = {
            "count": n,
            "min": round(min(vals), 4),
            "max": round(max(vals), 4),
            "mean": round(mean, 4),
            "std": round(math.sqrt(var), 4),
        }

    return {
        "data_source": data_sources[0] if len(data_sources) == 1 else data_sources,
        "label_source": label_sources[0] if len(label_sources) == 1 else label_sources,
        "target_col": target_col,
        "total_records": len(rows),
        "unique_student_ids": len({r.get("student_id", i) for i, r in enumerate(rows)}),
        "class_distribution": {cls: class_counts.get(cls, 0) for cls in classes},
        "topic_distribution": topic_counts,
        "numerical_feature_stats": feature_stats,
        "categorical_features": list(CAT_COLS),
    }


def _summarize_loss_history(loss_history, step=25):
    """Keep first, every `step`-th iteration, and final loss for compact reporting."""
    if not loss_history:
        return []
    pts = []
    last_idx = len(loss_history) - 1
    for i, val in enumerate(loss_history):
        if i == 0 or i == last_idx or i % step == 0:
            pts.append({"iteration": i, "loss": round(float(val), 6)})
    return pts


def tune_on_validation(X_train, y_train, X_val, y_val, classes, random_seed=DEFAULT_SEED):
    """
    Tune hyperparameters and compare candidate models on the Validation set ONLY.
    Primary selection metric: Macro-F1. Final Test set is never seen here.
    """
    candidates = {
        PRIMARY_MODEL_NAME: [
            {"lr": 0.10, "n_iters": 300, "l2_reg": 0.001, "random_state": random_seed},
            {"lr": 0.12, "n_iters": 350, "l2_reg": 0.002, "random_state": random_seed},
            {"lr": 0.15, "n_iters": 350, "l2_reg": 0.005, "random_state": random_seed},
        ],
        "Decision Tree": [
            {"max_depth": 4, "min_samples_split": 6, "min_samples_leaf": 2, "random_state": random_seed},
            {"max_depth": 5, "min_samples_split": 6, "min_samples_leaf": 2, "random_state": random_seed},
            {"max_depth": 6, "min_samples_split": 4, "min_samples_leaf": 1, "random_state": random_seed},
        ],
        "Random Forest": [
            {
                "n_estimators": 15,
                "max_depth": 6,
                "min_samples_split": 5,
                "min_samples_leaf": 1,
                "max_features": "sqrt",
                "random_state": random_seed,
            },
            {
                "n_estimators": 25,
                "max_depth": 7,
                "min_samples_split": 4,
                "min_samples_leaf": 1,
                "max_features": "sqrt",
                "random_state": random_seed,
            },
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
        best_fit_time = 0.0

        for cfg in configs:
            model = cls(**cfg)
            t0 = time.perf_counter()
            model.fit(X_train, y_train)
            fit_time = round(time.perf_counter() - t0, 4)
            val_pred = model.predict(X_val)
            val_eval = evaluate_classifier(y_val, val_pred, classes)

            trials.append(
                {
                    "params": cfg,
                    "training_time_sec": fit_time,
                    "val_accuracy": val_eval["accuracy"],
                    "val_balanced_accuracy": val_eval["balanced_accuracy"],
                    "val_macro_f1": val_eval["macro_f1"],
                    "val_weighted_f1": val_eval["weighted_f1"],
                }
            )
            if val_eval["macro_f1"] > best_val_f1:
                best_val_f1 = val_eval["macro_f1"]
                best_model = model
                best_cfg = cfg
                best_fit_time = fit_time

        tuning_log[model_name] = {
            "selection_criterion": "Highest Validation Macro-F1 (Final Test set untouched)",
            "selected_params": best_cfg,
            "selected_training_time_sec": best_fit_time,
            "best_val_macro_f1": best_val_f1,
            "trials": trials,
        }
        selected_models[model_name] = best_model
        selected_configs[model_name] = best_cfg

    return selected_models, selected_configs, tuning_log


def run_training(
    data_path: str = None,
    target_col: str = TARGET_COL,
    random_seed: int = DEFAULT_SEED,
    model_version: str = MODEL_VERSION,
    models_dir: str = None,
    notebooks_dir: str = None,
):
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if data_path is None:
        data_path = os.path.join(base_dir, "data", "student_performance.csv")
    if models_dir is None:
        models_dir = os.path.join(base_dir, "models")
    if notebooks_dir is None:
        notebooks_dir = os.path.join(base_dir, "notebooks")
    os.makedirs(models_dir, exist_ok=True)
    os.makedirs(notebooks_dir, exist_ok=True)

    print("=" * 76)
    print("LINGO SML PIPELINE - 70/15/15 TRAIN / VALIDATION / FINAL TEST EVALUATION")
    print("=" * 76)

    # 1. Load dataset & verify provenance
    raw_data = load_data(data_path)
    present_classes = sorted({r[target_col] for r in raw_data})
    classes = [c for c in MASTERY_CLASSES if c in present_classes] or present_classes
    dataset_summary = compute_dataset_summary(raw_data, target_col=target_col, classes=classes)
    is_synthetic = str(dataset_summary["data_source"]).startswith("synthetic")
    print(
        f"[1/6] Loaded dataset ({len(raw_data)} records | data_source={dataset_summary['data_source']} | "
        f"label_source={dataset_summary['label_source']})"
    )

    # 2. Stratified 70% Train / 15% Validation / 15% Final Test split
    train_rows, val_rows, test_rows = stratified_train_val_test_split(
        raw_data,
        target_col=target_col,
        train_ratio=0.70,
        val_ratio=0.15,
        test_ratio=0.15,
        seed=random_seed,
    )
    print(
        f"[2/6] Stratified 70/15/15 Split -> Train: {len(train_rows)} | "
        f"Validation: {len(val_rows)} | Final Test: {len(test_rows)}"
    )

    # 3. Fit preprocessing strictly on Training set
    pipeline = SMLPipeline(num_cols=NUM_COLS, cat_cols=CAT_COLS)
    X_train = pipeline.fit_transform(train_rows)
    y_train = [r[target_col] for r in train_rows]

    X_val = pipeline.transform(val_rows)
    y_val = [r[target_col] for r in val_rows]

    X_test = pipeline.transform(test_rows)
    y_test = [r[target_col] for r in test_rows]
    feature_schema = pipeline.get_feature_schema()
    print(f"[3/6] Preprocessing fitted on Train ONLY -> {feature_schema['n_features']} features")

    # 4. Fit Majority-Class Baseline + Tune Supervised Models on Validation ONLY
    print("[4/6] Fitting Majority-Class Baseline & tuning models on Validation set (Test held out)...")
    t_base = time.perf_counter()
    baseline_model = SMLMajorityClassBaseline().fit(X_train, y_train)
    baseline_time = round(time.perf_counter() - t_base, 4)
    fitted_models, selected_configs, tuning_log = tune_on_validation(
        X_train, y_train, X_val, y_val, classes=classes, random_seed=random_seed
    )

    training_times_sec = {
        BASELINE_MODEL_NAME: baseline_time,
        **{name: tuning_log[name]["selected_training_time_sec"] for name in fitted_models},
    }

    all_supervised = {
        BASELINE_MODEL_NAME: (baseline_model, {"strategy": "majority_class", "majority_class": baseline_model.majority_class_}),
        **{name: (model, selected_configs[name]) for name, model in fitted_models.items()},
    }

    # Evaluate on Validation first; decide best validation model by Macro-F1
    val_results = {}
    for name, (model, _) in all_supervised.items():
        val_results[name] = evaluate_classifier(y_val, model.predict(X_val), classes)
        val_results[name]["training_time_sec"] = training_times_sec[name]

    best_val_model_name = max(fitted_models.keys(), key=lambda m: val_results[m]["macro_f1"])

    # Touch Final Test set ONCE after model selection is complete
    print("[5/6] Evaluating selected models ONCE on untouched Final Test set...")
    final_test_results = {}
    comparison_results = {}

    roles = {
        BASELINE_MODEL_NAME: "Reference Majority-Class Baseline",
        PRIMARY_MODEL_NAME: (
            "Selected Model (Highest Validation Macro-F1)"
            if best_val_model_name == PRIMARY_MODEL_NAME
            else "Interpretable Linear Comparison Model"
        ),
        "Decision Tree": (
            "Selected Model (Highest Validation Macro-F1)"
            if best_val_model_name == "Decision Tree"
            else "Rule-Based Explainability Comparison Model"
        ),
        "Random Forest": (
            "Selected Model (Highest Validation Macro-F1)"
            if best_val_model_name == "Random Forest"
            else "Ensemble Comparison Model"
        ),
    }

    for name, (model, cfg) in all_supervised.items():
        val_eval = val_results[name]
        test_eval = evaluate_classifier(y_test, model.predict(X_test), classes)
        test_eval["training_time_sec"] = training_times_sec[name]
        final_test_results[name] = test_eval

        entry = {
            "role": roles[name],
            "hyperparameters": cfg,
            "training_time_sec": training_times_sec[name],
            "validation_metrics": val_eval,
            "test_metrics": test_eval,
            # Top-level final test metric aliases
            "accuracy": test_eval["accuracy"],
            "balanced_accuracy": test_eval["balanced_accuracy"],
            "macro_f1": test_eval["macro_f1"],
            "weighted_f1": test_eval["weighted_f1"],
            "macro_precision": test_eval["macro_precision"],
            "macro_recall": test_eval["macro_recall"],
            "per_class": test_eval["per_class"],
            "confusion_matrix": test_eval["confusion_matrix"],
            "classification_report": test_eval["classification_report"],
        }

        if isinstance(model, SMLLogisticRegression):
            entry["feature_weights"] = model.get_feature_weights(pipeline.feature_names)
            entry["loss_history"] = _summarize_loss_history(model.loss_history_, step=25)
            entry["initial_loss"] = round(float(model.loss_history_[0]), 6)
            entry["final_loss"] = round(float(model.loss_history_[-1]), 6)
        elif isinstance(model, SMLDecisionTreeClassifier):
            entry["feature_importances"] = {
                fname: round(imp, 4)
                for fname, imp in zip(pipeline.feature_names, model.feature_importances_)
            }
            entry["decision_rules"] = model.export_rules(pipeline.feature_names, max_rules=10)
            entry["tree_depth"] = model.depth_
            entry["n_nodes"] = model.n_nodes_
        elif isinstance(model, SMLRandomForestClassifier):
            entry["feature_importances"] = {
                fname: round(imp, 4)
                for fname, imp in zip(pipeline.feature_names, model.feature_importances_)
            }

        comparison_results[name] = entry
        print(
            f"      -> {name:32s} | Val Macro-F1: {val_eval['macro_f1']:.4f} | "
            f"Test Acc: {test_eval['accuracy']:.2%} | Test BalAcc: {test_eval['balanced_accuracy']:.2%} | "
            f"Test Macro-F1: {test_eval['macro_f1']:.4f}"
        )

    # 5. Unsupervised K-Means Clustering (fit on Train numerical standardized features)
    print("[6/6] Fitting K-Means Clustering, inspecting centroids, and saving artifacts...")
    n_num = len(NUM_COLS)
    X_train_cluster = [row[:n_num] for row in X_train]
    X_val_cluster = [row[:n_num] for row in X_val]
    X_test_cluster = [row[:n_num] for row in X_test]

    kmeans_cfg = {"k": 3, "max_iter": 300, "tol": 1e-6, "n_init": 5, "init": "k-means++", "random_state": random_seed}
    t_km = time.perf_counter()
    kmeans = SMLKMeans(**kmeans_cfg).fit(X_train_cluster)
    kmeans_time = round(time.perf_counter() - t_km, 4)
    training_times_sec["K-Means"] = kmeans_time

    # Inspect centroids in original units BEFORE assigning descriptive names
    profiles = profile_kmeans_clusters(kmeans, pipeline.scaler, NUM_COLS, X_train_cluster)
    names, descriptions, naming_rule = name_clusters_from_profiles(profiles)
    kmeans.cluster_names_ = names
    kmeans.cluster_descriptions_ = descriptions
    for prof in profiles:
        cid = prof["cluster_id"]
        prof["name"] = names[cid]
        prof["description"] = descriptions[cid]

    train_sil = round(kmeans.silhouette_score(X_train_cluster, kmeans.labels_, sample_size=400, random_state=random_seed), 4)
    val_sil = round(kmeans.silhouette_score(X_val_cluster, kmeans.predict(X_val_cluster), sample_size=400, random_state=random_seed), 4)
    test_sil = round(kmeans.silhouette_score(X_test_cluster, kmeans.predict(X_test_cluster), sample_size=400, random_state=random_seed), 4)
    elbow_curve = compute_kmeans_elbow(
        X_train_cluster,
        k_values=(2, 3, 4, 5),
        n_init=5,
        max_iter=200,
        random_state=random_seed,
        silhouette_sample_size=300,
    )

    print(
        f"      K-Means (K=3, n_init=5, converged={kmeans.converged_}, iters={kmeans.n_iter_}, "
        f"reseeds={kmeans.empty_cluster_reseeds_}) | Inertia: {kmeans.inertia_:.2f} | "
        f"Train Sil: {train_sil:.4f} | Test Sil: {test_sil:.4f}"
    )
    for prof in sorted(profiles, key=lambda p: p["cluster_id"]):
        orig = prof["centroid_original_scale"]
        print(
            f"      Cluster {prof['cluster_id']} -> {prof['name']} ({prof['train_share_pct']}% | "
            f"topic_acc={orig['topic_accuracy']:.2f}, resp_time={orig['avg_response_time']:.1f}s)"
        )

    # 6. Serialize models + metadata (best_model.pkl is strictly the Validation Macro-F1 winner)
    best_model = fitted_models[best_val_model_name]
    lr_model = fitted_models[PRIMARY_MODEL_NAME]
    dt_model = fitted_models["Decision Tree"]
    rf_model = fitted_models["Random Forest"]

    artifacts = {
        "best_model.pkl": best_model,
        "logistic_regression_model.pkl": lr_model,
        "decision_tree_model.pkl": dt_model,
        "random_forest_model.pkl": rf_model,
        "majority_baseline_model.pkl": baseline_model,
        "preprocessor.pkl": pipeline,
        "kmeans_model.pkl": kmeans,
    }
    for filename, obj in artifacts.items():
        with open(os.path.join(models_dir, filename), "wb") as f:
            pickle.dump(obj, f)

    kmeans_separation_assessment = (
        f"Silhouette score is {train_sil:.4f} (train) / {test_sil:.4f} (final test). "
        "Values near ~0.21 indicate weak/overlapping cluster separation along a continuous "
        "performance spectrum rather than sharply separated discrete categories. "
        "Cluster names are exploratory heuristic summaries of centroid ordering only."
    )

    class_mapping = {
        "classes": list(classes),
        "class_to_index": {c: i for i, c in enumerate(classes)},
        "index_to_class": {str(i): c for i, c in enumerate(classes)},
    }

    synthetic_disclaimer = (
        f"All training, validation, and final test metrics are computed on the {dataset_summary['data_source']} "
        "dataset whose target labels are derived from a formula of the input features "
        "(plus 2% random label noise). These scores are artificially optimistic and do NOT "
        "represent real-world learner accuracy."
        if is_synthetic
        else "Evaluated on user-supplied dataset."
    )

    training_data_metadata = {
        "data_file": os.path.basename(data_path),
        "data_source": dataset_summary["data_source"],
        "label_source": dataset_summary["label_source"],
        "target_col": target_col,
        "total_samples": len(raw_data),
        "train_samples": len(train_rows),
        "validation_samples": len(val_rows),
        "test_samples": len(test_rows),
        "split_strategy": f"Stratified 70% Train / 15% Validation / 15% Final Test (seed={random_seed})",
        "synthetic_data_disclaimer": synthetic_disclaimer,
        "future_real_data_note": (
            "Pass --data-path and --target-col (e.g. independent_assessment_mastery) when "
            "sufficient real student records with independent post-practice assessments exist."
        ),
    }

    model_metadata = {
        "model_version": model_version,
        "random_seed": random_seed,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "selected_model": best_val_model_name,
        "primary_model": best_val_model_name,
        "best_validation_model": best_val_model_name,
        "selection_criterion": "Highest Validation Macro-F1 (Final Test set strictly excluded from selection)",
        "interpretable_comparison_model": PRIMARY_MODEL_NAME,
        "class_mapping": class_mapping,
        "feature_schema": feature_schema,
        "hyperparameters": {
            **{name: cfg for name, (_, cfg) in all_supervised.items()},
            "K-Means": kmeans_cfg,
        },
        "training_data_metadata": training_data_metadata,
        "training_times_sec": training_times_sec,
        "validation_results": val_results,
        "final_test_results": final_test_results,
        "kmeans_profiles": profiles,
        "kmeans_naming_rule": naming_rule,
        "kmeans_separation_assessment": kmeans_separation_assessment,
    }

    metadata_path = os.path.join(models_dir, "model_metadata.json")
    with open(metadata_path, "w", encoding="utf-8") as f:
        json.dump(model_metadata, f, indent=2)

    full_report = {
        "metadata": {
            "model_version": model_version,
            "random_seed": random_seed,
            "generated_at_utc": model_metadata["generated_at_utc"],
            "data_source": (
                "synthetic_bootstrap"
                if dataset_summary["data_source"] == "synthetic"
                else dataset_summary["data_source"]
            ),
            "label_source": dataset_summary["label_source"],
            "synthetic_data_disclaimer": synthetic_disclaimer,
            "total_samples": len(raw_data),
            "train_samples": len(train_rows),
            "validation_samples": len(val_rows),
            "test_samples": len(test_rows),
            "split_strategy": training_data_metadata["split_strategy"],
            "primary_algorithm": best_val_model_name,
            "best_algorithm": best_val_model_name,
            "interpretable_comparison_model": PRIMARY_MODEL_NAME,
            "selection_metric": "Macro-F1 on Validation Set (Final Test set untouched)",
            "classes": classes,
            "class_mapping": class_mapping,
            "feature_names": pipeline.feature_names,
            "numeric_features": NUM_COLS,
            "categorical_features": CAT_COLS,
        },
        "dataset_summary": dataset_summary,
        "hyperparameter_tuning": tuning_log,
        "supervised_comparison": comparison_results,
        "kmeans_clustering": {
            "k": kmeans.k,
            "inertia": round(kmeans.inertia_, 4),
            "n_iterations": kmeans.n_iter_,
            "converged": kmeans.converged_,
            "empty_cluster_reseeds": kmeans.empty_cluster_reseeds_,
            "silhouette_score": train_sil,
            "validation_silhouette_score": val_sil,
            "test_silhouette_score": test_sil,
            "separation_assessment": kmeans_separation_assessment,
            "clustering_features": NUM_COLS,
            "naming_rule": naming_rule,
            "clusters": {str(k): v for k, v in kmeans.cluster_names_.items()},
            "cluster_profiles": profiles,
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

    cm_svg = generate_confusion_matrix_svg(
        comparison_results[best_val_model_name]["confusion_matrix"],
        classes,
        title=f"Confusion Matrix: {best_val_model_name} (Final Test, SYNTHETIC)",
    )
    with open(os.path.join(notebooks_dir, "confusion_matrix.svg"), "w", encoding="utf-8") as f:
        f.write(cm_svg)

    comp_svg = generate_model_comparison_svg(comparison_results)
    with open(os.path.join(notebooks_dir, "model_comparison.svg"), "w", encoding="utf-8") as f:
        f.write(comp_svg)

    print(f"[OK] Saved 7 pickled artifacts + model_metadata.json in {models_dir}")
    print(f"[OK] Exported comparison report & SVGs in {notebooks_dir}")
    return model_metadata, full_report


def main():
    parser = argparse.ArgumentParser(description="Train and evaluate Lingo handwritten SML models.")
    parser.add_argument("--data-path", default=None, help="Optional CSV path (defaults to synthetic bootstrap CSV).")
    parser.add_argument("--target-col", default=TARGET_COL, help="Target column name (e.g. target_mastery or independent_assessment_mastery).")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED, help="Random seed for split and models.")
    parser.add_argument("--version", default=MODEL_VERSION, help="Model version string.")
    parser.add_argument("--models-dir", default=None, help="Optional target directory for serialized model artifacts.")
    parser.add_argument("--notebooks-dir", default=None, help="Optional target directory for comparison reports & SVGs.")
    args = parser.parse_args()
    run_training(
        data_path=args.data_path,
        target_col=args.target_col,
        random_seed=args.seed,
        model_version=args.version,
        models_dir=args.models_dir,
        notebooks_dir=args.notebooks_dir,
    )


if __name__ == "__main__":
    main()
