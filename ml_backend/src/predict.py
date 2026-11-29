"""
INFERENCE & PERFORMANCE PREDICTION ENGINE
-----------------------------------------
Subject: BTech CSE 2nd Year - Statistical Machine Learning Lab
Project: Lingo - Adaptive Foreign Language Learning Platform (Spanish)

Loads the serialized handwritten SML models and preprocessing pipeline:
- Primary Supervised Classifier: Multinomial Logistic Regression
- Comparison Supervised Classifiers: Decision Tree & Random Forest
- Unsupervised Clustering: K-Means (with dynamic centroid profiles)

Produces real-time mastery classification, probability distributions,
per-feature linear explanations, side-by-side model comparisons, and
behavioral cluster assignments.
"""

import os
import sys
import pickle

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

import sml_models  # noqa: F401 - required for pickle deserialization

MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models")
LR_MODEL_PATH = os.path.join(MODELS_DIR, "logistic_regression_model.pkl")
BEST_MODEL_PATH = os.path.join(MODELS_DIR, "best_model.pkl")
DT_MODEL_PATH = os.path.join(MODELS_DIR, "decision_tree_model.pkl")
RF_MODEL_PATH = os.path.join(MODELS_DIR, "random_forest_model.pkl")
PREPROCESSOR_PATH = os.path.join(MODELS_DIR, "preprocessor.pkl")
KMEANS_PATH = os.path.join(MODELS_DIR, "kmeans_model.pkl")

# Cached model instances in memory
_models_cache = None


def get_models():
    """Returns (primary_lr_model, preprocessor, kmeans_model) for backward compatibility."""
    bundle = get_all_models()
    return bundle["logistic_regression"], bundle["preprocessor"], bundle["kmeans"]


def get_all_models():
    """Loads and caches all four handwritten SML models + preprocessing pipeline."""
    global _models_cache
    if _models_cache is None:
        primary_path = LR_MODEL_PATH if os.path.exists(LR_MODEL_PATH) else BEST_MODEL_PATH
        with open(primary_path, "rb") as f:
            lr_model = pickle.load(f)
        with open(PREPROCESSOR_PATH, "rb") as f:
            preprocessor = pickle.load(f)
        with open(KMEANS_PATH, "rb") as f:
            kmeans_model = pickle.load(f)

        dt_model = None
        if os.path.exists(DT_MODEL_PATH):
            with open(DT_MODEL_PATH, "rb") as f:
                dt_model = pickle.load(f)

        rf_model = None
        if os.path.exists(RF_MODEL_PATH):
            with open(RF_MODEL_PATH, "rb") as f:
                rf_model = pickle.load(f)

        _models_cache = {
            "logistic_regression": lr_model,
            "decision_tree": dt_model,
            "random_forest": rf_model,
            "preprocessor": preprocessor,
            "kmeans": kmeans_model,
        }
    return _models_cache


def _normalize_input_record(performance_record: dict) -> dict:
    """
    Normalizes incoming telemetry payloads, supporting canonical keys
    (`topic_accuracy`, `num_attempts`) as well as legacy aliases
    (`topic_wise_accuracy`, `number_of_attempts`).
    """
    topic_acc = performance_record.get(
        "topic_accuracy",
        performance_record.get("topic_wise_accuracy", performance_record.get("previous_accuracy", 0.5)),
    )
    prev_acc = performance_record.get("previous_accuracy", topic_acc)
    attempts = performance_record.get(
        "num_attempts", performance_record.get("number_of_attempts", 1)
    )

    return {
        "previous_accuracy": max(0.0, min(1.0, float(prev_acc))),
        "topic_accuracy": max(0.0, min(1.0, float(topic_acc))),
        "num_attempts": max(1, int(attempts)),
        "avg_response_time": max(1.0, float(performance_record.get("avg_response_time", 15.0))),
        "completion_rate": max(0.0, min(1.0, float(performance_record.get("completion_rate", 1.0)))),
        "learning_consistency": max(0.0, min(1.0, float(performance_record.get("learning_consistency", 0.5)))),
        "recent_improvement": max(-1.0, min(1.0, float(performance_record.get("recent_improvement", 0.0)))),
        "topic": str(performance_record.get("topic", "Spanish Basics")),
        "previous_mastery": str(performance_record.get("previous_mastery", "Beginner")),
    }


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


def predict_student_mastery(performance_record: dict, include_comparison: bool = True) -> dict:
    """
    Runs live inference across the handwritten SML models:
    - Primary prediction from Multinomial Logistic Regression
    - Optional side-by-side predictions from Decision Tree & Random Forest
    - Behavioral cluster assignment from K-Means
    - Top per-feature linear contributions for explainability
    """
    bundle = get_all_models()
    lr_model = bundle["logistic_regression"]
    dt_model = bundle["decision_tree"]
    rf_model = bundle["random_forest"]
    preprocessor = bundle["preprocessor"]
    kmeans = bundle["kmeans"]

    row = _normalize_input_record(performance_record)
    X_transformed = preprocessor.transform([row])

    # Primary supervised mastery prediction (Multinomial Logistic Regression)
    primary_pred = _format_model_prediction(lr_model, X_transformed)

    # Feature contribution explanation
    feature_contributions = []
    if hasattr(lr_model, "explain_prediction"):
        feature_contributions = lr_model.explain_prediction(
            X_transformed[0], preprocessor.feature_names, top_k=5
        )

    # Unsupervised K-Means behavioral clustering (uses 7 standardized numerical features)
    n_num = len(preprocessor.num_cols)
    X_cluster = [[X_transformed[0][i] for i in range(n_num)]]
    cluster_id = int(kmeans.predict(X_cluster)[0])
    cluster_name = kmeans.cluster_names_.get(cluster_id, f"Cluster {cluster_id}")
    cluster_description = getattr(kmeans, "cluster_descriptions_", {}).get(
        cluster_id, "Behavioral learner segment derived from K-Means centroid distance."
    )

    result = {
        "model_used": "Multinomial Logistic Regression",
        "predicted_mastery": primary_pred["predicted_mastery"],
        "confidence": primary_pred["confidence"],
        "probabilities": primary_pred["probabilities"],
        "cluster_id": cluster_id,
        "cluster_name": cluster_name,
        "cluster_description": cluster_description,
        "feature_contributions": feature_contributions,
        "is_cold_start": bool(performance_record.get("is_cold_start", False)),
        "normalized_features": row,
    }

    if include_comparison:
        comparison = {
            "Multinomial Logistic Regression": primary_pred,
        }
        if dt_model is not None:
            comparison["Decision Tree"] = _format_model_prediction(dt_model, X_transformed)
        if rf_model is not None:
            comparison["Random Forest"] = _format_model_prediction(rf_model, X_transformed)
        result["model_comparison"] = comparison

    return result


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
