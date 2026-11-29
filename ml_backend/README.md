# Lingo — Statistical Machine Learning (SML) Backend

**Academic Context:** BTech CSE 2nd Year — Statistical Machine Learning Lab  
**Primary Language Module:** Spanish  
**Runtime Policy:** 100% pure Python standard library (`sml_models.py`). `scikit-learn` is never imported in production.

---

## 1. System Architecture

```text
Next.js Frontend / Server Actions
        |
        v  (POST /predict, /evaluate-session)
Python SML Microservice (ml_backend/main.py, Port 8000)
  ├── predict.py         -> Schema validation, cold-start pathway, live inference
  ├── sml_models.py      -> Handwritten LR, Decision Tree, Random Forest, K-Means, SMLPipeline
  ├── recommendations.py -> Deterministic rule-based logic (NOT an ML model)
  └── premium.py         -> Merit-based eligibility rules
```

---

## 2. Implemented Handwritten SML Algorithms (Active Version: `v1.2.0`)

1. **Random Forest Classifier** (`SMLRandomForestClassifier`) — *Selected Active Model (`models/v1.2.0/best_model.pkl` via highest Validation Macro-F1 = 0.9163 on synthetic longitudinal data)*
   - Bootstrap aggregating (with replacement) + per-split random feature subspace (`sqrt(d)`) + soft voting probability averaging + aggregate MDI feature importance
2. **Multinomial Logistic Regression** (`SMLLogisticRegression`) — *Interpretable Linear Comparison Model*
   - Max-logit numerically stable Softmax
   - Log-sum-exp categorical Cross-Entropy + L2 regularization on non-bias weights only (`W[k][0]` bias unregularized)
   - Full training `loss_history_` and per-feature linear contribution explainability
3. **Decision Tree Classifier** (`SMLDecisionTreeClassifier`) — *Rule-Based Explainability Comparison Model*
   - CART recursive binary splitting via exact `gini_impurity` & `weighted_child_impurity`
   - Exhaustive sorted midpoint scan skipping constant features and never separating duplicate values
   - Normalized Mean Decrease in Impurity (MDI) `feature_importances_` + IF-THEN rule export
4. **K-Means Clustering** (`SMLKMeans`)
   - K-Means++ initialization + multi-start (`n_init=5`) + Lloyd's algorithm + convergence check (`tol=1e-6`)
   - Empty-cluster farthest-point reseeding that preserves singleton clusters
   - Silhouette evaluation + post-hoc centroid inspection (`profile_kmeans_clusters` -> `name_clusters_from_profiles`)
5. **Majority-Class Baseline** (`SMLMajorityClassBaseline`)
   - Reference floor predicting the most frequent training class (`Intermediate`).

---

## 3. Synthetic Longitudinal Evaluation Summary (`v1.2.0` Active — Seed 42)

> **Important Disclosure:** Metrics below are **synthetic longitudinal benchmark results** measured on `ml_backend/data/student_performance_longitudinal_v1.2.csv` (`1,800` unique simulated learners; `Split: 1,260 Train / 270 Validation / 270 Final Test`, `model_version=1.2.0`). Although `learning_consistency` and `recent_improvement` now use the exact same calendar/window formulas as production, target labels are still derived from a deterministic synthetic formula (+ 2% noise) rather than independent real-student assessments. These scores do **not** establish real-world learner proficiency. See [DATASET_CARD.md](DATASET_CARD.md).

### Model Selection Criterion (Validation-Only Selection)

- Winning model selection uses **highest Validation Macro-F1** strictly on the `270`-sample Validation set (`Random Forest`: `0.9163` vs. `Decision Tree`: `0.9024`, `Multinomial Logistic Regression`: `0.8796`).
- `models/v1.2.0/best_model.pkl` therefore stores **Random Forest** (`SMLRandomForestClassifier`).
- Multinomial Logistic Regression is retained as the simpler, interpretable linear comparison model and continues to provide linear per-feature contributions (`/predict`, `/evaluate-session`).

### Supervised Comparison (`v1.2.0` Synthetic Longitudinal Final Test Set, `n = 270`, held out once)

| Algorithm | Role | Selected Hyperparameters | Val Macro-F1 | Test Accuracy | Test Balanced Acc. | Test Macro-F1 | Test Weighted-F1 | Train Time (s) |
|---|---|---|---:|---:|---:|---:|---:|---:|
| **Majority-Class Baseline** | Reference Floor | `majority_class="Intermediate"` | 0.2319 | 53.33% | 33.33% | 0.2319 | 0.3710 | 0.0001 |
| **Random Forest** | **Selected (`best_model.pkl`)** | `n_estimators=25, max_depth=7, max_features="sqrt"` | **0.9163** | 94.81% | 91.06% | 0.9325 | 0.9475 | 0.3009 |
| **Multinomial Logistic Regression** | Interpretable Linear Comparison | `lr=0.1, n_iters=300, l2_reg=0.001` | 0.8796 | 92.59% | 87.59% | 0.8978 | 0.9244 | 2.8158 |
| **Decision Tree** | Rule-Based Explainability | `max_depth=6, min_samples_split=4, min_samples_leaf=1` | 0.9024 | 91.11% | 87.22% | 0.8869 | 0.9101 | 0.0528 |

### K-Means Exploratory Behavioral Clustering (`v1.2.0`, `K=3`, `n_init=5`, `17` iters, `0` reseeds)

- **Inertia (Train):** `4589.15` | **Train Silhouette:** `0.2109` | **Test Silhouette:** `0.2262` (`train_time = 0.5125s`)
- **Separation & Display Caveat:** A Silhouette score near `~0.21–0.23` indicates **weak, overlapping cluster separation** along a continuous performance spectrum rather than discrete natural learner categories. Student-facing UI hides K-Means assignments until at least `3` completed sessions exist with all `7` numeric features observed:
  - **Cluster 0 — Steady Methodical Learners (44.7%):** exploratory centroid mean `topic_accuracy = 0.71`, `avg_response_time = 15.8s`
  - **Cluster 1 — Rapid Fluent Achievers (27.1%):** exploratory centroid mean `topic_accuracy = 0.88`, `avg_response_time = 9.3s`
  - **Cluster 2 — Foundation-Building Learners (28.3%):** exploratory centroid mean `topic_accuracy = 0.50`, `avg_response_time = 24.3s`

---

## 4. Saved Versioned Artifacts & Instant Rollback

- **Active Version Config:** [ml_backend/active_model.json](active_model.json) (`"active_version": "1.2.0"`, or override via `LINGO_ACTIVE_MODEL_VERSION=1.1.0` to revert atomically without overwriting files).
- **Active `v1.2.0` Bundle:** `ml_backend/models/v1.2.0/` + `ml_backend/notebooks/v1.2.0/`
- **Preserved `v1.1.0` Bundle (Rollback Target):** `ml_backend/models/` (`best_model.pkl`, etc., Val Macro-F1 `0.9303` on synthetic bootstrap data) + `ml_backend/notebooks/model_comparison_report.json`

---

## 5. Commands

```bash
cd ml_backend
python src/dataset_generator.py
python src/train.py
python -m unittest discover -s tests -v
python main.py
```
