"""
INDEPENDENT SCIKIT-LEARN BENCHMARK VALIDATION SCRIPT
----------------------------------------------------
Rule 4: Scikit-learn is NEVER used in the production ML backend.
This optional standalone script validates our handwritten SML algorithms
against scikit-learn reference implementations on the exact same stratified
60/20/20 synthetic split to verify mathematical correctness.
"""

import os
import sys

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from train import load_data, NUM_COLS, CAT_COLS, TARGET_COL, MASTERY_CLASSES
from sml_models import (
    SMLPipeline,
    SMLLogisticRegression,
    SMLDecisionTreeClassifier,
    SMLRandomForestClassifier,
    SMLKMeans,
    stratified_train_val_test_split,
    accuracy_score,
    classification_report,
)


def run_benchmark():
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.tree import DecisionTreeClassifier
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.cluster import KMeans
        from sklearn.metrics import silhouette_score as sk_silhouette_score
    except ImportError:
        print(
            "[INFO] scikit-learn is not installed in this Python environment.\n"
            "       Production Lingo SML models run in 100% pure handwritten Python.\n"
            "       Install scikit-learn in a virtual env only if you want to run this benchmark."
        )
        return

    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_path = os.path.join(base_dir, "data", "student_performance.csv")
    rows = load_data(data_path)
    train_rows, _, test_rows = stratified_train_val_test_split(
        rows, target_col=TARGET_COL, train_ratio=0.60, val_ratio=0.20, test_ratio=0.20, seed=42
    )

    pipe = SMLPipeline(NUM_COLS, CAT_COLS)
    X_train = pipe.fit_transform(train_rows)
    y_train = [r[TARGET_COL] for r in train_rows]
    X_test = pipe.transform(test_rows)
    y_test = [r[TARGET_COL] for r in test_rows]

    pairs = [
        (
            "Multinomial Logistic Regression",
            SMLLogisticRegression(lr=0.12, n_iters=500, l2_reg=0.002),
            LogisticRegression(max_iter=500, C=1.0),
        ),
        (
            "Decision Tree",
            SMLDecisionTreeClassifier(max_depth=5, min_samples_split=6),
            DecisionTreeClassifier(max_depth=5, min_samples_split=6, random_state=42),
        ),
        (
            "Random Forest",
            SMLRandomForestClassifier(n_estimators=20, max_depth=6, min_samples_split=5, random_state=42),
            RandomForestClassifier(n_estimators=20, max_depth=6, min_samples_split=5, random_state=42),
        ),
    ]

    print("=" * 72)
    print("INDEPENDENT BENCHMARK: HANDWRITTEN SML vs SCIKIT-LEARN (HOLDOUT TEST)")
    print("=" * 72)
    for name, custom_model, sk_model in pairs:
        custom_model.fit(X_train, y_train)
        sk_model.fit(X_train, y_train)

        c_pred = custom_model.predict(X_test)
        s_pred = list(sk_model.predict(X_test))

        c_acc = accuracy_score(y_test, c_pred)
        s_acc = accuracy_score(y_test, s_pred)
        c_f1 = classification_report(y_test, c_pred, MASTERY_CLASSES)["macro avg"]["f1-score"]
        s_f1 = classification_report(y_test, s_pred, MASTERY_CLASSES)["macro avg"]["f1-score"]

        print(f"{name}:")
        print(f"  Handwritten SML -> Accuracy: {c_acc:.4f} | Macro-F1: {c_f1:.4f}")
        print(f"  Scikit-learn    -> Accuracy: {s_acc:.4f} | Macro-F1: {s_f1:.4f}")

    # K-Means comparison
    X_c = [row[: len(NUM_COLS)] for row in X_train]
    c_km = SMLKMeans(k=3, max_iter=100, random_state=42).fit(X_c)
    s_km = KMeans(n_clusters=3, max_iter=100, random_state=42, n_init=10).fit(X_c)
    c_sil = c_km.silhouette_score(X_c, c_km.predict(X_c))
    s_sil = round(float(sk_silhouette_score(X_c, s_km.labels_)), 4)
    print("K-Means (K=3):")
    print(f"  Handwritten SML -> Inertia: {c_km.inertia_:.2f} | Silhouette: {c_sil:.4f}")
    print(f"  Scikit-learn    -> Inertia: {s_km.inertia_:.2f} | Silhouette: {s_sil:.4f}")


if __name__ == "__main__":
    run_benchmark()
