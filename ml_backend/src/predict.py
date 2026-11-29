"""
INFERENCE & PERFORMANCE PREDICTION ENGINE
-----------------------------------------
Subject : BTech CSE 2nd Year - Statistical Machine Learning Lab
Project : Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Loads the serialized handwritten SML models, fitted preprocessing pipeline,
and `model_metadata.json`:
- Primary Supervised Classifier : Multinomial Logistic Regression
- Comparison Classifiers        : Decision Tree & Random Forest
- Reference Baseline            : Majority-Class Baseline
- Unsupervised Clustering       : K-Means + verified centroid profiles

Key guarantees:
1. Validates input features against the saved training `feature_schema`.
2. Never silently fabricates historical defaults for missing learner fields;
   legitimate missing values flow into `SMLPipeline.transform_with_report()` for
   training-statistic imputation and are reported in `imputed_features`.
3. Separates cold-start predictions (missing learner history or `is_cold_start`)
   into an explicit cold-start pathway with transparent reporting.
"""

import json
import os
import pickle
import sys
from datetime import datetime, timezone

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

import sml_models  # noqa: F401 - required for pickle deserialization
from sml_models import euclidean_distance, is_missing

ML_BACKEND_DIR = os.path.dirname(SRC_DIR)
ACTIVE_MODEL_CONFIG_PATH = os.path.join(ML_BACKEND_DIR, "active_model.json")
MODELS_DIR = os.path.join(ML_BACKEND_DIR, "models", "v1.2.0")
LR_MODEL_PATH = os.path.join(MODELS_DIR, "logistic_regression_model.pkl")
BEST_MODEL_PATH = os.path.join(MODELS_DIR, "best_model.pkl")
DT_MODEL_PATH = os.path.join(MODELS_DIR, "decision_tree_model.pkl")
RF_MODEL_PATH = os.path.join(MODELS_DIR, "random_forest_model.pkl")
BASELINE_MODEL_PATH = os.path.join(MODELS_DIR, "majority_baseline_model.pkl")
PREPROCESSOR_PATH = os.path.join(MODELS_DIR, "preprocessor.pkl")
KMEANS_PATH = os.path.join(MODELS_DIR, "kmeans_model.pkl")
METADATA_PATH = os.path.join(MODELS_DIR, "model_metadata.json")

HISTORICAL_FIELDS = (
    "previous_accuracy",
    "learning_consistency",
    "recent_improvement",
    "previous_mastery",
)

# Cached model instances in memory
_models_cache = None


def get_active_model_config(version_override: str = None) -> dict:
    """
    Resolves all artifact, report, and dataset paths from a single active version
    setting (`ml_backend/active_model.json` or `LINGO_ACTIVE_MODEL_VERSION` env)
    so artifacts from different versions are never mixed and rollback to v1.1.0
    takes a single configuration change.
    """
    if os.path.exists(ACTIVE_MODEL_CONFIG_PATH):
        with open(ACTIVE_MODEL_CONFIG_PATH, "r", encoding="utf-8") as f:
            cfg = json.load(f)
    else:
        cfg = {
            "active_version": "1.2.0",
            "available_versions": {
                "1.2.0": {
                    "models_dir": "models/v1.2.0",
                    "notebooks_dir": "notebooks/v1.2.0",
                    "dataset_file": "data/student_performance_longitudinal_v1.2.csv",
                    "data_source": "synthetic_longitudinal",
                }
            },
        }

    chosen_version = (
        version_override
        or os.environ.get("LINGO_ACTIVE_MODEL_VERSION")
        or cfg.get("active_version", "1.2.0")
    )
    versions = cfg.get("available_versions", {})
    if chosen_version not in versions:
        raise ValueError(
            f"Configured active_version {chosen_version!r} not found in {ACTIVE_MODEL_CONFIG_PATH}."
        )

    entry = versions[chosen_version]
    models_dir = os.path.abspath(os.path.join(ML_BACKEND_DIR, entry["models_dir"]))
    notebooks_dir = os.path.abspath(os.path.join(ML_BACKEND_DIR, entry["notebooks_dir"]))
    dataset_path = os.path.abspath(os.path.join(ML_BACKEND_DIR, entry["dataset_file"]))

    return {
        "active_version": chosen_version,
        "models_dir": models_dir,
        "models_dir_rel": entry["models_dir"],
        "notebooks_dir": notebooks_dir,
        "report_path": os.path.join(notebooks_dir, "model_comparison_report.json"),
        "dataset_path": dataset_path,
        "data_source": entry.get("data_source", "synthetic"),
        "description": entry.get("description", ""),
    }


def clear_model_cache():
    """Clears the in-memory model cache (used when active version changes or models retrain)."""
    global _models_cache
    _models_cache = None


def get_models():
    """Returns (validation_selected_best_model, preprocessor, kmeans_model)."""
    bundle = get_all_models()
    return bundle["best_model"], bundle["preprocessor"], bundle["kmeans"]


def load_model_bundle(models_dir: str = None, version_override: str = None) -> dict:
    """Loads a self-contained model bundle from an explicit or active version directory."""
    if models_dir is None:
        resolved_dir = get_active_model_config(version_override=version_override)["models_dir"]
    else:
        resolved_dir = os.path.abspath(models_dir)

    lr_path = os.path.join(resolved_dir, "logistic_regression_model.pkl")
    best_path = os.path.join(resolved_dir, "best_model.pkl")
    dt_path = os.path.join(resolved_dir, "decision_tree_model.pkl")
    rf_path = os.path.join(resolved_dir, "random_forest_model.pkl")
    baseline_path = os.path.join(resolved_dir, "majority_baseline_model.pkl")
    prep_path = os.path.join(resolved_dir, "preprocessor.pkl")
    km_path = os.path.join(resolved_dir, "kmeans_model.pkl")
    meta_path = os.path.join(resolved_dir, "model_metadata.json")

    resolved_lr = lr_path if os.path.exists(lr_path) else best_path
    with open(resolved_lr, "rb") as f:
        lr_model = pickle.load(f)
    with open(prep_path, "rb") as f:
        preprocessor = pickle.load(f)
    with open(km_path, "rb") as f:
        kmeans_model = pickle.load(f)

    best_model = lr_model
    if os.path.exists(best_path):
        with open(best_path, "rb") as f:
            best_model = pickle.load(f)

    dt_model = None
    if os.path.exists(dt_path):
        with open(dt_path, "rb") as f:
            dt_model = pickle.load(f)

    rf_model = None
    if os.path.exists(rf_path):
        with open(rf_path, "rb") as f:
            rf_model = pickle.load(f)

    baseline_model = None
    if os.path.exists(baseline_path):
        with open(baseline_path, "rb") as f:
            baseline_model = pickle.load(f)

    metadata = None
    if os.path.exists(meta_path):
        with open(meta_path, "r", encoding="utf-8") as f:
            metadata = json.load(f)

    _validate_schema_alignment(preprocessor, metadata)

    return {
        "active_version": (metadata or {}).get("model_version", "unknown"),
        "models_dir": resolved_dir,
        "best_model": best_model,
        "logistic_regression": lr_model,
        "decision_tree": dt_model,
        "random_forest": rf_model,
        "majority_baseline": baseline_model,
        "preprocessor": preprocessor,
        "kmeans": kmeans_model,
        "metadata": metadata,
    }


def get_all_models(version_override: str = None):
    """Loads and caches the active serialized SML models, preprocessor, and model_metadata.json."""
    global _models_cache
    cfg = get_active_model_config(version_override=version_override)
    if (
        _models_cache is None
        or _models_cache.get("models_dir") != cfg["models_dir"]
    ):
        _models_cache = load_model_bundle(models_dir=cfg["models_dir"])
    return _models_cache


def _validate_schema_alignment(preprocessor, metadata):
    """Ensures the loaded preprocessor exactly matches the saved training feature schema."""
    if not metadata or "feature_schema" not in metadata:
        return
    saved_names = metadata["feature_schema"].get("feature_names")
    if saved_names and list(preprocessor.feature_names) != list(saved_names):
        raise RuntimeError(
            "Loaded preprocessor feature_names do not match saved model_metadata.json feature_schema."
        )


def _extract_raw_features(performance_record: dict, preprocessor, metadata=None) -> dict:
    """
    Extracts canonical input features for SMLPipeline without inventing silent
    historical defaults. Missing fields remain None so SMLPipeline imputes them
    strictly from saved training medians/modes.
    """
    schema = (metadata or {}).get("feature_schema", {})
    num_cols = schema.get("numeric_features", preprocessor.num_cols)
    cat_cols = schema.get("categorical_features", preprocessor.cat_cols)

    # Map canonical keys and supported legacy aliases
    raw_lookup = dict(performance_record)
    if "topic_accuracy" not in raw_lookup and "topic_wise_accuracy" in raw_lookup:
        raw_lookup["topic_accuracy"] = raw_lookup["topic_wise_accuracy"]
    if "num_attempts" not in raw_lookup and "number_of_attempts" in raw_lookup:
        raw_lookup["num_attempts"] = raw_lookup["number_of_attempts"]

    extracted = {}
    for col in num_cols:
        val = raw_lookup.get(col, None)
        if is_missing(val):
            extracted[col] = None
            continue
        try:
            num_val = float(val)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"Feature '{col}' must be numeric, got {val!r}.") from exc

        if col in ("previous_accuracy", "topic_accuracy", "completion_rate", "learning_consistency"):
            num_val = max(0.0, min(1.0, num_val))
        elif col == "recent_improvement":
            num_val = max(-1.0, min(1.0, num_val))
        elif col == "num_attempts":
            num_val = max(1.0, float(int(round(num_val))))
        elif col == "avg_response_time":
            num_val = max(1.0, num_val)
        extracted[col] = num_val

    for col in cat_cols:
        val = raw_lookup.get(col, None)
        extracted[col] = None if is_missing(val) else str(val).strip()

    return extracted


def _is_cold_start_request(raw_row: dict, performance_record: dict) -> bool:
    """
    True when the caller explicitly flags cold-start OR when all longitudinal
    historical learner features are genuinely missing.
    """
    if bool(performance_record.get("is_cold_start", False)):
        return True
    return all(is_missing(raw_row.get(field)) for field in HISTORICAL_FIELDS)


def _format_model_prediction(model, X_transformed):
    probas = model.predict_proba(X_transformed)[0]
    classes = model.classes
    prob_dict = {cls_name: round(float(prob), 4) for cls_name, prob in zip(classes, probas)}
    best_idx = probas.index(max(probas))
    return {
        "predicted_mastery": classes[best_idx],
        "confidence": round(float(probas[best_idx]), 4),
        "probabilities": prob_dict,
    }


def _lookup_cluster_profile(cluster_id: int, kmeans, metadata=None):
    if metadata and "kmeans_profiles" in metadata:
        for prof in metadata["kmeans_profiles"]:
            if int(prof.get("cluster_id", -1)) == cluster_id:
                return prof
    return {
        "cluster_id": cluster_id,
        "name": kmeans.cluster_names_.get(cluster_id, f"Cluster {cluster_id}"),
        "description": getattr(kmeans, "cluster_descriptions_", {}).get(cluster_id, ""),
    }


def _infer_model_name(model, metadata=None) -> str:
    if metadata and metadata.get("best_validation_model"):
        return metadata["best_validation_model"]
    class_map = {
        "SMLLogisticRegression": "Multinomial Logistic Regression",
        "SMLDecisionTreeClassifier": "Decision Tree",
        "SMLRandomForestClassifier": "Random Forest",
    }
    return class_map.get(type(model).__name__, type(model).__name__)


def _run_inference_core(
    bundle,
    raw_row: dict,
    is_cold_start: bool,
    include_comparison: bool,
    prediction_timestamp: str = None,
    completed_sessions_count: int = None,
) -> dict:
    best_model = bundle["best_model"]
    lr_model = bundle["logistic_regression"]
    dt_model = bundle["decision_tree"]
    rf_model = bundle["random_forest"]
    preprocessor = bundle["preprocessor"]
    kmeans = bundle["kmeans"]
    metadata = bundle["metadata"]

    X_transformed, reports = preprocessor.transform_with_report([raw_row])
    report = reports[0]
    filled_row = dict(report["filled_row"])
    if "num_attempts" in filled_row:
        filled_row["num_attempts"] = int(round(filled_row["num_attempts"]))

    selected_model_name = _infer_model_name(best_model, metadata)
    primary_pred = _format_model_prediction(best_model, X_transformed)

    # Linear per-feature attributions come explicitly from the interpretable LR comparison model
    feature_contributions = []
    if lr_model is not None and hasattr(lr_model, "explain_prediction"):
        feature_contributions = lr_model.explain_prediction(
            X_transformed[0], preprocessor.feature_names, top_k=5
        )

    n_num = len(preprocessor.num_cols)
    x_cluster_vec = [X_transformed[0][i] for i in range(n_num)]
    X_cluster = [x_cluster_vec]
    cluster_id = int(kmeans.predict(X_cluster)[0])
    cluster_distances = {
        str(cid): round(float(euclidean_distance(x_cluster_vec, centroid)), 4)
        for cid, centroid in enumerate(kmeans.centroids)
    }
    cluster_profile = _lookup_cluster_profile(cluster_id, kmeans, metadata)
    cluster_name = cluster_profile.get("name") or kmeans.cluster_names_.get(cluster_id, f"Cluster {cluster_id}")
    cluster_description = (
        cluster_profile.get("description")
        or getattr(kmeans, "cluster_descriptions_", {}).get(cluster_id, "")
    )
    cluster_separation_note = (metadata or {}).get(
        "kmeans_separation_assessment",
        "Exploratory K-Means cluster summary; inspect silhouette score before treating clusters as discrete natural categories.",
    )

    model_version = (metadata or {}).get("model_version", "unknown")
    imputed = list(report["imputed_features"])
    imputed_clustering_features = [c for c in preprocessor.num_cols if c in imputed]
    sessions_ok_for_cluster = completed_sessions_count is None or completed_sessions_count >= 3
    student_cluster_visible = (
        (not is_cold_start)
        and (len(imputed_clustering_features) == 0)
        and sessions_ok_for_cluster
    )
    cluster_display_note = (
        "Exploratory pattern summary only (weak synthetic separation; Silhouette ~0.21). Not an established behavioral or psychological identity."
        if student_cluster_visible
        else "Hidden from student display until at least 3 completed sessions exist and all 7 numeric clustering features are genuinely observed."
    )
    cold_start_note = None
    if is_cold_start:
        imputed_str = ", ".join(imputed) if imputed else "none (single-session metrics supplied)"
        cold_start_note = (
            "Cold-start pathway active: missing longitudinal history was NOT fabricated; "
            f"absent features imputed from training statistics ({imputed_str})."
        )

    ts_iso = prediction_timestamp or datetime.now(timezone.utc).isoformat()

    result = {
        "model_version": model_version,
        "model_used": selected_model_name,
        "selection_criterion": (metadata or {}).get(
            "selection_criterion", "Highest Validation Macro-F1"
        ),
        "prediction_pathway": "cold_start" if is_cold_start else "trained_model",
        "is_cold_start": is_cold_start,
        "cold_start_note": cold_start_note,
        "predicted_mastery": primary_pred["predicted_mastery"],
        "confidence": primary_pred["confidence"],
        "probability_calibration_status": "uncalibrated_synthetic_experimental",
        "class_probabilities": primary_pred["probabilities"],
        "probabilities": primary_pred["probabilities"],
        "cluster_id": cluster_id,
        "cluster_name": cluster_name,
        "cluster_description": cluster_description,
        "cluster_separation_note": cluster_separation_note,
        "cluster_distances": cluster_distances,
        "student_cluster_visible": student_cluster_visible,
        "cluster_display_note": cluster_display_note,
        "cluster_profile": cluster_profile,
        "feature_contributions": feature_contributions,
        "feature_contributions_model": "Multinomial Logistic Regression (interpretable linear comparison model)",
        "imputed_features": imputed,
        "unknown_categories": list(report["unknown_categories"]),
        "normalized_features": filled_row,
        "prediction_timestamp": ts_iso,
    }

    if include_comparison:
        comparison = {}
        if lr_model is not None:
            comparison["Multinomial Logistic Regression"] = _format_model_prediction(lr_model, X_transformed)
        if dt_model is not None:
            comparison["Decision Tree"] = _format_model_prediction(dt_model, X_transformed)
        if rf_model is not None:
            comparison["Random Forest"] = _format_model_prediction(rf_model, X_transformed)
        result["model_comparison"] = comparison

    return result


def _predict_cold_start(
    bundle,
    raw_row: dict,
    include_comparison: bool,
    prediction_timestamp: str = None,
    completed_sessions_count: int = None,
) -> dict:
    """Dedicated cold-start pathway when learner historical telemetry is absent."""
    return _run_inference_core(
        bundle,
        raw_row,
        is_cold_start=True,
        include_comparison=include_comparison,
        prediction_timestamp=prediction_timestamp,
        completed_sessions_count=completed_sessions_count,
    )


def predict_with_bundle(
    bundle: dict,
    performance_record: dict,
    include_comparison: bool = True,
) -> dict:
    """Runs schema-validated inference using an explicitly loaded model bundle."""
    if not isinstance(performance_record, dict):
        raise ValueError("Input performance_record must be a JSON object.")

    preprocessor = bundle["preprocessor"]
    metadata = bundle["metadata"]

    _validate_schema_alignment(preprocessor, metadata)
    raw_row = _extract_raw_features(performance_record, preprocessor, metadata)
    pred_ts = performance_record.get("prediction_timestamp")
    pred_ts = str(pred_ts) if pred_ts else None

    obs_metrics = performance_record.get("observed_metrics")
    raw_sessions_count = None
    if isinstance(obs_metrics, dict) and obs_metrics.get("completed_sessions_count") is not None:
        raw_sessions_count = int(obs_metrics["completed_sessions_count"])
    elif performance_record.get("completed_sessions_count") is not None:
        raw_sessions_count = int(performance_record["completed_sessions_count"])

    if _is_cold_start_request(raw_row, performance_record):
        return _predict_cold_start(
            bundle,
            raw_row,
            include_comparison=include_comparison,
            prediction_timestamp=pred_ts,
            completed_sessions_count=raw_sessions_count if raw_sessions_count is not None else 1,
        )

    return _run_inference_core(
        bundle,
        raw_row,
        is_cold_start=False,
        include_comparison=include_comparison,
        prediction_timestamp=pred_ts,
        completed_sessions_count=raw_sessions_count,
    )


def predict_student_mastery(performance_record: dict, include_comparison: bool = True) -> dict:
    """
    Validates inputs against the saved feature schema, routes cold-start requests
    through `_predict_cold_start`, and returns live predictions, class_probabilities,
    imputation metadata, unknown-category flags, and K-Means cluster profile.
    """
    return predict_with_bundle(
        get_all_models(),
        performance_record,
        include_comparison=include_comparison,
    )


if __name__ == "__main__":
    test_sample = {
        "previous_accuracy": 0.88,
        "topic_accuracy": 0.92,
        "num_attempts": 1,
        "avg_response_time": 9.2,
        "completion_rate": 1.0,
        "learning_consistency": 0.85,
        "recent_improvement": 0.08,
        "topic": "Spanish Basics",
        "previous_mastery": "Intermediate",
    }
    print("Test Prediction Output:", predict_student_mastery(test_sample))
