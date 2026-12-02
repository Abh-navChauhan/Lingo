# Lingo — Statistical Machine Learning for Adaptive Language Learning

![Python](https://img.shields.io/badge/Python-3.11%2B-163829?style=flat-square)
![ML Core](https://img.shields.io/badge/ML%20Runtime-Zero%20scikit--learn%20(From%20Scratch)-163829?style=flat-square)
![Active Model](https://img.shields.io/badge/Active%20Model-Random%20Forest%20v1.2.0-163829?style=flat-square)
![Holdout Test](https://img.shields.io/badge/Holdout%20Accuracy-94.81%25%20%7C%20Macro--F1%200.9325-163829?style=flat-square)
![Frontend](https://img.shields.io/badge/Next.js-14%20%2B%20PostgreSQL-163829?style=flat-square)
![Tests](https://img.shields.io/badge/Automated%20Tests-59%20Passing-163829?style=flat-square)

> **Academic Project:** BTech CSE (2nd Year) — Statistical Machine Learning (SML)  
> **Core Engineering Contribution:** Four complete Statistical Machine Learning algorithms — **Random Forest**, **Multinomial Logistic Regression**, **CART Decision Tree**, and **K-Means++ Clustering** — plus preprocessing, stratified splitting, and evaluation metrics implemented **from scratch in pure Python** ([`ml_backend/src/sml_models.py`](ml_backend/src/sml_models.py)) with **zero `scikit-learn` runtime dependency**, serving live inference (`v1.2.0`) to a full-stack Next.js 14 + PostgreSQL (Neon) Spanish learning platform.

---

## Table of Contents

1. [Project Overview & SML Objectives](#1-project-overview--sml-objectives)
2. [End-to-End Architecture (ML vs. Deterministic Policy)](#2-end-to-end-architecture-ml-vs-deterministic-policy)
3. [Handwritten Statistical Machine Learning Algorithms](#3-handwritten-statistical-machine-learning-algorithms)
4. [Dataset Engineering, Longitudinal Alignment & Preprocessing](#4-dataset-engineering-longitudinal-alignment--preprocessing)
5. [Hyperparameter Tuning & Validation-Only Selection (`v1.2.0`)](#5-hyperparameter-tuning--validation-only-selection-v120)
6. [Supervised Model Evaluation & Visual Diagnostics](#6-supervised-model-evaluation--visual-diagnostics)
7. [Model Explainability (Gini Importance, LR Weights & DT Rules)](#7-model-explainability-gini-importance-lr-weights--dt-rules)
8. [Unsupervised Learning: K-Means++ Behavioral Segmentation](#8-unsupervised-learning-k-means-behavioral-segmentation)
9. [Cross-Version Benchmark (`v1.1.0` vs. `v1.2.0`) & Atomic Rollback](#9-cross-version-benchmark-v110-vs-v120--atomic-rollback)
10. [Live ML Inference Microservice & API Contract](#10-live-ml-inference-microservice--api-contract)
11. [Deterministic Adaptive Teaching Layer & Curriculum](#11-deterministic-adaptive-teaching-layer--curriculum)
12. [Repository Structure](#12-repository-structure)
13. [Automated Verification & `scikit-learn` Mathematical Cross-Check](#13-automated-verification--scikit-learn-mathematical-cross-check)
14. [Local Setup & Reproducibility](#14-local-setup--reproducibility)
15. [Scientific Integrity & Known Limitations](#15-scientific-integrity--known-limitations)

---

## 1. Project Overview & SML Objectives

Lingo demonstrates how classical **Statistical Machine Learning** integrates cleanly into a real interactive language-learning application without hiding behind black-box libraries or conflating statistical inference with deterministic product heuristics.

| Modeling Layer | Learning Paradigm | Target / Output | Active Implementation |
| :--- | :--- | :--- | :--- |
| **Mastery Classification** | Supervised (3-class) | `Beginner` (`0`), `Intermediate` (`1`), `Advanced` (`2`) | **Random Forest** (`v1.2.0`, promoted via Validation Macro-F1 `0.9163`) |
| **Interpretable Baselines** | Supervised (3-class) | Linear log-odds weights & `IF-THEN` rules | **Multinomial Logistic Regression** & **CART Decision Tree** |
| **Non-Learned Floor** | Reference Baseline | Majority class prediction (`Intermediate`) | **Majority-Class Baseline** (`53.33%` Acc / `0.2319` Macro-F1) |
| **Behavioral Segmentation** | Unsupervised (`K = 3`) | Original-scale study-habit centroids | **K-Means++** *(exploratory only; hidden on student UI until `>= 3` observed sessions)* |
| **Adaptive Pacing & Revision** | Deterministic Rules (`is_ml_model: false`) | Next question tier, spaced review schedule, learning path | Pure rule engine in [`ml_backend/src/recommendations.py`](ml_backend/src/recommendations.py) & [`lib/adaptive-engine.ts`](lib/adaptive-engine.ts) |

---

## 2. End-to-End Architecture (ML vs. Deterministic Policy)

Every learner attempt is persisted in PostgreSQL with exact response latency and strict timestamp cutoffs so training semantics and production inference remain aligned:

```mermaid
flowchart LR
    UI["Next.js 14 Spanish App\n5 Units · 25 Lessons · 200 Exercises"] --> DB["PostgreSQL (Neon)\nuser_question_attempts\nuser_learning_sessions"]
    DB --> FE["Longitudinal Feature Builder\n9 Raw Features · Strict Timestamp Cutoff\nTS/Python Parity Verified"]
    FE --> PIPE["SMLPipeline (Train-Fitted Only)\nMedian/Mode Imputation · Z-Score · One-Hot (15 Dims)"]
    PIPE --> RF["Random Forest (v1.2.0 Primary)\nB=25 Trees · Soft Voting"]
    PIPE --> EX["Explainability Baselines\nMultinomial LR Weights · CART DT Rules"]
    PIPE --> KM["K-Means++ (K=3)\nExploratory Study-Pattern Cluster"]
    RF --> POL["Deterministic Policy Layer\nAdaptive Difficulty · Spaced Revision\nMerit Premium Eligibility"]
    KM --> POL
    RF --> STUDIO["Admin ML Studio (/admin/analytics)\nBenchmarks · Matrices · Sandbox"]
    EX --> STUDIO
    KM --> STUDIO
```

---

## 3. Handwritten Statistical Machine Learning Algorithms

All models, preprocessors (`StandardScaler`, `OneHotEncoder`, `SMLPipeline`), stratified splitters, and evaluation metrics (`Accuracy`, `Balanced Accuracy`, `Macro/Weighted F1`, `Confusion Matrix`, `Silhouette Score`) are written from scratch in [`ml_backend/src/sml_models.py`](ml_backend/src/sml_models.py).

### 3.1 Random Forest Classifier *(Active Primary Model — `best_model.pkl`)*
- **Bootstrap Aggregating (Bagging):** Trains $B = 25$ CART decision trees on bootstrap resamples of the training set (`random_state=42`).
- **Feature Subspace Decorrelation:** Each internal split evaluates a random subset of $m = \lfloor\sqrt{p}\rfloor$ candidate features (`max_features="sqrt"`).
- **Soft-Voting Inference:** Predicted class probabilities are averaged across all $B$ trees before taking $\arg\max$:
  $$\hat{P}(y = c \mid x) = \frac{1}{B}\sum_{b=1}^{B} \hat{P}_b(y = c \mid x)$$
- **Global Feature Importance:** Weighted Gini impurity reduction accumulated per feature across all trees and normalized to sum to `1.0`.

### 3.2 Multinomial Logistic Regression *(Interpretable Linear Comparison)*
- **Numerically Stable Softmax:** Maps linear logits $z = XW + b$ to class probabilities using row-wise max subtraction:
  $$\hat{P}(y = c \mid x) = \frac{\exp(z_c - \max_k z_k)}{\sum_{j=1}^{K}\exp(z_j - \max_k z_k)}$$
- **$L_2$-Regularized Cross-Entropy Objective** (bias term $b$ intentionally unregularized):
  $$\mathcal{L}(W, b) = -\frac{1}{N}\sum_{i=1}^{N}\sum_{c=1}^{K} y_{ic}\log\hat{P}_{ic} + \frac{\lambda}{2}\|W\|_F^2$$
- **Optimization & Verified Convergence:** Analytical batch gradient descent (`lr=0.1, n_iters=300, l2_reg=0.001`) verified against finite-difference numerical gradients in unit tests; training cross-entropy converges smoothly from **`1.098612`** (exact $\ln 3$ uniform 3-class initialization) to **`0.250791`** in `2.807s`.

### 3.3 CART Decision Tree Classifier *(Rule-Based Explainability)*
- **Gini Impurity Splitting:** Recursively partitions data to maximize weighted Gini impurity reduction:
  $$G(S) = 1 - \sum_{c=1}^{K} p_c^2, \qquad \Delta G = G(S) - \left(\frac{|S_L|}{|S|}G(S_L) + \frac{|S_R|}{|S|}G(S_R)\right)$$
- **Depth Regularization:** `max_depth=6`, `min_samples_split=4`, `min_samples_leaf=1`; safely handles constant columns and tied thresholds.
- **Human-Readable Rule Extraction:** Exports leaf paths as `IF-THEN` rules with sample counts and empirical leaf confidence directly to `/admin/analytics`.

### 3.4 K-Means++ Clustering *(Unsupervised Exploratory Segmentation)*
- **Distance-Weighted Seeding (`K-Means++`):** Selects initial centroids with probability proportional to squared distance $D(x)^2$ from the nearest chosen centroid, followed by Lloyd's assignment/update iterations on the 7 standardized numeric behavioral features.
- **Empty-Cluster Protection:** Reseeds any empty cluster to the highest-SSE sample so degenerate clusters cannot collapse.
- **Post-Hoc Semantic Naming:** Cluster names are inferred **after** fitting from original-scale centroid statistics (never hardcoded to arbitrary cluster IDs).
- **Cluster Diagnostics:** Evaluates Inertia (WCSS) and Silhouette coefficient across $K \in \{2, 3, 4, 5\}$:
  $$s(i) = \frac{b(i) - a(i)}{\max(a(i), b(i))}$$

---

## 4. Dataset Engineering, Longitudinal Alignment & Preprocessing

Full dataset documentation is maintained in [`ml_backend/DATASET_CARD.md`](ml_backend/DATASET_CARD.md).

### 4.1 Why `v1.2.0` Replaced `v1.1.0`
- **Legacy `v1.1.0`** ([`ml_backend/data/student_performance.csv`](ml_backend/data/student_performance.csv)) sampled `learning_consistency` and `recent_improvement` from synthetic Beta/Gaussian distributions that did not match actual calendar/session math in the Next.js app.
- **Active `v1.2.0`** ([`ml_backend/data/student_performance_longitudinal_v1.2.csv`](ml_backend/data/student_performance_longitudinal_v1.2.csv)) simulates multi-session learner timelines so `learning_consistency` (`distinct_active_utc_days / 7`) and `recent_improvement` match exact production PostgreSQL telemetry.
- **Size, Noise & Class Balance:** **1,800 records** (`1,800` unique learner IDs) with `2%` random label noise:
  - `Beginner`: **602** (`33.4%`) · `Intermediate`: **957** (`53.2%`) · `Advanced`: **241** (`13.4%`)
- **Strict Stratified Split (`seed = 42`, disjoint):**
  - **Train:** `1,260` (`70%`) — fits `SMLPipeline` & all models
  - **Validation:** `270` (`15%`) — hyperparameter tuning & model selection (`Macro-F1`)
  - **Holdout Test:** `270` (`15%`) — untouched until final reporting (`Beginner`: 90, `Intermediate`: 144, `Advanced`: 36)

### 4.2 Canonical 9 Raw Features → 15 Encoded Model Inputs

All medians, modes, means, and standard deviations are fitted **strictly on the 1,260-row training split** to prevent data leakage:

| # | Raw Feature | Type | Train Median / Mode | Train Mean ± Std | Production Computation |
| :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `previous_accuracy` | Numeric | `0.6983` | `0.6839 ± 0.1466` | Mean accuracy over prior completed sessions strictly before `prediction_timestamp` |
| 2 | `topic_accuracy` | Numeric | `0.7143` | `0.6940 ± 0.1687` | First-attempt accuracy on the active Spanish unit (`0.0–1.0`) |
| 3 | `num_attempts` | Numeric | `1.0` | `1.6151 ± 0.7522` | Question attempts count (`>= 1`) |
| 4 | `avg_response_time` | Numeric | `15.77s` | `16.44 ± 6.98s` | Mean valid question response latency in seconds |
| 5 | `completion_rate` | Numeric | `0.875` | `0.8667 ± 0.1486` | Persisted lesson completion ratio (`completed / total`) |
| 6 | `learning_consistency` | Numeric | `0.4286` | `0.4553 ± 0.1790` | Distinct active UTC calendar days in trailing 7-day window `/ 7` |
| 7 | `recent_improvement` | Numeric | `0.0133` | `0.0100 ± 0.0934` | Rolling recent vs. earlier session accuracy delta |
| 8 | `topic` | Categorical (5) | `"Spanish Basics"` | One-hot (5 cols) | `Food & Dining`, `Grammar & Verbs`, `Numbers & Time`, `Spanish Basics`, `Travel & Places` |
| 9 | `previous_mastery` | Categorical (3) | `"Intermediate"` | One-hot (3 cols) | `Beginner`, `Intermediate`, `Advanced` |

- **Cold-Start Transparency:** First-time learners submit `null` for history-dependent fields (`previous_accuracy`, `learning_consistency`, `recent_improvement`, `previous_mastery`). `SMLPipeline` imputes them from saved training medians/modes, marks `prediction_pathway: "cold_start"`, and returns an explicit `imputed_features` audit list so downstream merit rewards and cluster labels never trigger on imputed values.
- **Unknown Category Guard:** Unseen categorical strings encode to an all-zero one-hot block and are logged in `unknown_categories` without crashing.
- **Cross-Language Parity:** TypeScript ([`lib/ml-features.ts`](lib/ml-features.ts), [`lib/telemetry-window.mjs`](lib/telemetry-window.mjs)) and Python ([`ml_backend/src/longitudinal_features.py`](ml_backend/src/longitudinal_features.py)) are verified to produce bit-for-bit equivalent longitudinal features.

---

## 5. Hyperparameter Tuning & Validation-Only Selection (`v1.2.0`)

Every model was tuned strictly on the **270-row Validation split** (`selection_criterion = Highest Validation Macro-F1`) before touching the 270-row Holdout Test set:

| Algorithm | Trial Hyperparameters | Train Time | Val Accuracy | Val Balanced Acc | **Val Macro-F1** | Selected |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Random Forest** | `n_estimators=15, max_depth=6, min_samples_split=5, max_features="sqrt"` | `0.1465s` | 92.22% | 90.42% | 0.9080 | — |
| **Random Forest** | **`n_estimators=25, max_depth=7, min_samples_split=4, max_features="sqrt"`** | **`0.2641s`** | **92.96%** | **90.88%** | **0.9163** | **Primary (`best_model.pkl`)** |
| **Decision Tree** | `max_depth=4, min_samples_split=6, min_samples_leaf=2` | `0.0417s` | 89.63% | 84.21% | 0.8732 | — |
| **Decision Tree** | `max_depth=5, min_samples_split=6, min_samples_leaf=2` | `0.0435s` | 90.74% | 88.66% | 0.8884 | — |
| **Decision Tree** | **`max_depth=6, min_samples_split=4, min_samples_leaf=1`** | **`0.0508s`** | **91.85%** | **88.52%** | **0.9024** | Best DT |
| **Multinomial LR** | **`lr=0.10, n_iters=300, l2_reg=0.001`** | **`2.8070s`** | **90.74%** | **86.99%** | **0.8796** | Best LR |
| **Multinomial LR** | `lr=0.12, n_iters=350, l2_reg=0.002` | `3.2561s` | 90.74% | 86.99% | 0.8796 | — |
| **Multinomial LR** | `lr=0.15, n_iters=350, l2_reg=0.005` | `3.2478s` | 90.74% | 86.99% | 0.8796 | — |

---

## 6. Supervised Model Evaluation & Visual Diagnostics

### 6.1 Generated Evaluation Plots (`v1.2.0`)

![Supervised Model Comparison v1.2.0](ml_backend/notebooks/v1.2.0/model_comparison.svg)

![Random Forest Holdout Confusion Matrix v1.2.0](ml_backend/notebooks/v1.2.0/confusion_matrix.svg)

### 6.2 Overall Holdout Test Comparison (`n = 270`, Untouched Split)

| Algorithm | Role | Val Acc | Val Macro-F1 | **Test Acc** | **Test Macro-F1** | Test Weighted-F1 | Train Time |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Random Forest** | **Primary (`best_model.pkl`)** | 92.96% | **0.9163** | **94.81%** | **0.9325** | **0.9475** | `0.264s` |
| **Multinomial Logistic Regression** | Interpretable Linear Comparison | 90.74% | 0.8796 | 92.59% | 0.8978 | 0.9244 | `2.807s` |
| **Decision Tree (CART)** | Rule-Based Comparison | 91.85% | 0.9024 | 91.11% | 0.8869 | 0.9101 | `0.051s` |
| **Majority-Class Baseline** | Non-Learned Floor (`Intermediate`) | 53.33% | 0.2319 | 53.33% | 0.2319 | 0.3710 | `<0.001s` |

### 6.3 Per-Class Holdout Performance (`n = 270`)

| Model | Class | Precision | Recall | F1-Score | Support |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Random Forest (Primary)** | `Beginner` | **1.0000** | 0.9333 | **0.9655** | 90 |
| **Random Forest (Primary)** | `Intermediate` | 0.9167 | **0.9931** | **0.9533** | 144 |
| **Random Forest (Primary)** | `Advanced` | **0.9667** | **0.8056** | **0.8788** | 36 |
| Multinomial Logistic Regression | `Beginner` | 0.9882 | 0.9333 | 0.9600 | 90 |
| Multinomial Logistic Regression | `Intermediate` | 0.8974 | 0.9722 | 0.9333 | 144 |
| Multinomial Logistic Regression | `Advanced` | 0.8966 | 0.7222 | 0.8000 | 36 |
| Decision Tree | `Beginner` | 0.9432 | 0.9222 | 0.9326 | 90 |
| Decision Tree | `Intermediate` | 0.9007 | 0.9444 | 0.9220 | 144 |
| Decision Tree | `Advanced` | 0.8710 | 0.7500 | 0.8060 | 36 |

### 6.4 Holdout Test Confusion Matrices (`True \ Predicted`)

**Random Forest (`best_model.pkl` — 256 / 270 correct, 94.81%, zero extreme `Beginner <-> Advanced` errors)**

| True \ Predicted | Beginner | Intermediate | Advanced |
| :--- | :---: | :---: | :---: |
| **Beginner** (`n=90`) | **84** | 6 | 0 |
| **Intermediate** (`n=144`) | 0 | **143** | 1 |
| **Advanced** (`n=36`) | 0 | 7 | **29** |

**Multinomial Logistic Regression (250 / 270 correct, 92.59%)**

| True \ Predicted | Beginner | Intermediate | Advanced |
| :--- | :---: | :---: | :---: |
| **Beginner** (`n=90`) | **84** | 6 | 0 |
| **Intermediate** (`n=144`) | 1 | **140** | 3 |
| **Advanced** (`n=36`) | 0 | 10 | **26** |

**Decision Tree (246 / 270 correct, 91.11%)**

| True \ Predicted | Beginner | Intermediate | Advanced |
| :--- | :---: | :---: | :---: |
| **Beginner** (`n=90`) | **83** | 6 | 1 |
| **Intermediate** (`n=144`) | 5 | **136** | 3 |
| **Advanced** (`n=36`) | 0 | 9 | **27** |

---

## 7. Model Explainability (Gini Importance, LR Weights & DT Rules)

### 7.1 Random Forest Feature Importances (Normalized Gini Reduction)

| Rank | Encoded Feature | Gini Importance |
| :---: | :--- | :---: |
| 1 | `previous_accuracy` | **25.74%** |
| 2 | `topic_accuracy` | **19.05%** |
| 3 | `previous_mastery_Beginner` | **13.01%** |
| 4 | `previous_mastery_Intermediate` | **12.41%** |
| 5 | `previous_mastery_Advanced` | **10.95%** |
| 6 | `learning_consistency` | **5.29%** |
| 7 | `avg_response_time` | **4.88%** |
| 8 | `recent_improvement` | **2.75%** |

### 7.2 Multinomial Logistic Regression Learned Directional Weights (Numeric Features)

| Standardized Feature | `Beginner` Weight | `Intermediate` Weight | `Advanced` Weight | Behavioral Interpretation |
| :--- | :---: | :---: | :---: | :--- |
| `previous_accuracy` | `-0.907` | `+0.135` | **`+0.772`** | Strongest monotonic progression signal |
| `topic_accuracy` | `-0.925` | `+0.170` | **`+0.756`** | High session accuracy shifts odds sharply upward |
| `learning_consistency` | `-0.760` | `-0.007` | **`+0.767`** | Regular weekly practice strongly separates `Advanced` |
| `avg_response_time` | **`+0.671`** | `-0.202` | `-0.469` | Slower recall increases `Beginner` log-odds |
| `num_attempts` | **`+0.340`** | `-0.144` | `-0.196` | Repeated retries signal early mastery stage |
| `completion_rate` | `-0.303` | `+0.088` | **`+0.215`** | Completing lessons reliably supports mastery |
| `recent_improvement` | `-0.354` | `+0.162` | **`+0.192`** | Positive accuracy trend lifts out of `Beginner` |

### 7.3 Sample Extracted CART Decision Tree `IF-THEN` Rules (Z-Score Space)
- **Intermediate (`94.4%` leaf conf, `n = 535`):** `IF previous_accuracy > -0.386 AND previous_mastery_Advanced <= 0.5 AND -0.753 < topic_accuracy <= 1.166 AND avg_response_time <= 1.445 AND previous_accuracy <= 0.954 THEN Intermediate`
- **Beginner (`100.0%` leaf conf, `n = 265`):** `IF previous_accuracy <= -0.566 AND topic_accuracy <= -0.034 AND learning_consistency <= 0.249 AND completion_rate <= 0.477 THEN Beginner`
- **Advanced (`98.1%` leaf conf, `n = 107`):** `IF previous_accuracy > -0.386 AND previous_mastery_Advanced > 0.5 AND topic_accuracy > 0.996 AND avg_response_time <= -0.440 AND learning_consistency > -0.548 AND recent_improvement > -0.875 THEN Advanced`

---

## 8. Unsupervised Learning: K-Means++ Behavioral Segmentation

### 8.1 Elbow & Silhouette Sweep (`K = 2..5`, Standardized Training Split)

| $K$ | Inertia (WCSS) | Silhouette Score | Converged | Iterations |
| :---: | :---: | :---: | :---: | :---: |
| `2` | `5476.67` | `0.3228` | Yes | 15 |
| **`3` *(Active)*** | **`4589.15`** | **`0.2098`** *(Train `0.2109`, Holdout Test `0.2262`)* | **Yes** | **17** |
| `4` | `4195.44` | `0.1939` | Yes | 27 |
| `5` | `3854.42` | `0.1898` | Yes | 21 |

### 8.2 Discovered `K = 3` Original-Scale Centroid Profiles

| Cluster | Post-Hoc Profile Name | Train Share | Prev Acc | Topic Acc | Attempts | Avg Latency | Completion | 7d Consistency | Improvement |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `0` | **Steady Methodical Learners** | 44.7% (`n=563`) | 0.697 | 0.706 | 1.49 | 15.80s | 87.5% | 0.454 | +0.009 |
| `1` | **Rapid Fluent Achievers** | 27.1% (`n=341`) | 0.853 | 0.878 | 1.03 | 9.28s | 98.0% | 0.598 | +0.036 |
| `2` | **Foundation-Building Learners** | 28.3% (`n=356`) | 0.500 | 0.498 | 2.38 | 24.32s | 74.5% | 0.321 | -0.013 |

> **Exploratory Caveat:** Moderate Silhouette scores (`0.2109` train / `0.2262` test) reflect that learner habits lie on a continuous spectrum rather than isolated islands. Cluster labels are strictly exploratory and remain suppressed on student screens until a learner completes `>= 3` sessions with zero imputed numeric features.

---

## 9. Cross-Version Benchmark (`v1.1.0` vs. `v1.2.0`) & Atomic Rollback

Both model versions were cross-evaluated on identical held-out test splits ([`ml_backend/notebooks/v1.2.0/version_comparison_report.json`](ml_backend/notebooks/v1.2.0/version_comparison_report.json)):

| Holdout Benchmark | Model Version | Random Forest Test Accuracy | Random Forest Test Macro-F1 |
| :--- | :---: | :---: | :---: |
| **Longitudinal `v1.2` Test (Production-Aligned)** | `v1.1.0` (Legacy Bootstrap) | 91.85% | 0.8976 |
| **Longitudinal `v1.2` Test (Production-Aligned)** | **`v1.2.0` (Active Promoted)** | **94.81%** | **0.9325** |
| Bootstrap `v1.1` Test (Legacy Synthetic) | `v1.1.0` (Legacy Bootstrap) | 89.22% | 0.8943 |
| Bootstrap `v1.1` Test (Legacy Synthetic) | `v1.2.0` (Active Promoted) | 82.90% | 0.8296 |

- **Atomic Version Pointer ([`ml_backend/active_model.json`](ml_backend/active_model.json)):** Loads `best_model.pkl`, `preprocessor.pkl`, `kmeans_model.pkl`, comparison models, and `model_metadata.json` together from `ml_backend/models/v1.2.0/`.
- **Instant Rollback:** Legacy `v1.1.0` artifacts remain untouched under `ml_backend/models/`. Switching `"active_version"` back to `"1.1.0"` and restarting `ml_backend/main.py` restores `v1.1.0` with zero cross-version artifact mixing.

---

## 10. Live ML Inference Microservice & API Contract

The pure-Python HTTP microservice ([`ml_backend/main.py`](ml_backend/main.py)) listens on `http://127.0.0.1:8000` with strict schema validation and zero external web frameworks:

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/health` | Returns `active_version` (`1.2.0`), `primary_model` (`Random Forest`), `data_source`, and loaded artifact flags |
| `POST` | `/predict` | Executes `SMLPipeline` + Random Forest primary inference + 3-model comparison + K-Means cluster + imputed feature & linear contribution audit |
| `POST` | `/evaluate-session` | Post-quiz endpoint returning prediction, cluster, deterministic recommendation, and merit premium eligibility |
| `POST` | `/recommend` | Deterministic rule-based study recommendation (`engine_type: "rule_based_application_logic"`) |
| `GET` | `/analytics/summary` | Serves complete `v1.2.0` training, tuning, test, confusion matrix, and K-Means diagnostics to `/admin/analytics` |
| `GET` | `/analytics/dataset` | Paginated & filterable dataset explorer (`limit`, `offset`, `topic`, `mastery`) |

**Example `POST /predict` Payload:**
```json
{
  "previous_accuracy": 0.78,
  "topic_accuracy": 0.85,
  "num_attempts": 1,
  "avg_response_time": 11.4,
  "completion_rate": 1.0,
  "learning_consistency": 0.5714,
  "recent_improvement": 0.06,
  "topic": "Food & Dining",
  "previous_mastery": "Intermediate"
}
```

---

## 11. Deterministic Adaptive Teaching Layer & Curriculum

To maintain clean engineering boundaries, pedagogical pacing and curriculum rules are kept completely separate from ML inference:

- **Adaptive Learning Engine ([`lib/adaptive-engine.ts`](lib/adaptive-engine.ts), [`lib/adaptive-server.ts`](lib/adaptive-server.ts)):**
  - *Real-Time Difficulty Pacing:* Classifies exercises (`Easy`, `Medium`, `Hard`), cold-starts safely at `Easy`, and steps difficulty up/down during live lessons based on first-attempt accuracy and latency.
  - *Smart Spaced Revision:* Computes due intervals (`0h` on mistakes → `12h` → `24h` → `48h` → `72h` → up to `21 days`) directly from `user_question_attempts` and skips mastered items (`cleanStreak >= 3`).
  - *Personalized Path:* Surfaces due review and weak-topic drills while keeping all Spanish units non-blocking.
- **Spanish Curriculum ([`lib/curriculum-seed.ts`](lib/curriculum-seed.ts)):** **5 Units · 25 Unique Lessons · 200 Unique Exercises** (`Spanish Basics`, `Grammar & Verbs`, `Food & Dining`, `Travel & Places`, `Numbers & Time`), illustrated SVG cues on Easy/Medium questions, pure text recall on Hard questions, zero heart lockouts, and honest wrong-answer submission.
- **Merit-Based Earned Premium ([`config/merit-premium-policy.json`](config/merit-premium-policy.json)):** Unlocks a free `3-Day Practice Boost` strictly from observed learner records (`>= 3` lessons, `>= 70%` first-attempt accuracy, `>= 5/7` active UTC days; blocks cold-start/imputed history).
- **UI Separation:**
  - **Admin ML Studio (`/admin/analytics`):** Full ML workbench (split metrics, model benchmarks, confusion matrices, feature importances, LR weights, DT rules, K-Means diagnostics, dataset browser, live prediction sandbox).
  - **Student Platform (`/`, `/learn`, `/courses`, `/lesson`, `/intelligence`, `/quests`, `/leaderboard`, `/shop`):** Editorial Forest Green (`#163829`) & Warm Beige (`#E6D5B8`) experience that suppresses raw uncalibrated probabilities and premature cluster labels.

---

## 12. Repository Structure

```text
Lingo/
├── ml_backend/
│   ├── main.py                                  # Pure-Python HTTP inference & analytics server (port 8000)
│   ├── active_model.json                        # Atomic model version pointer ("1.2.0")
│   ├── DATASET_CARD.md                          # Dataset provenance, schema & limitations card
│   ├── data/
│   │   ├── student_performance.csv              # Legacy v1.1.0 bootstrap dataset
│   │   └── student_performance_longitudinal_v1.2.csv  # Active v1.2.0 longitudinal dataset (1,800 rows)
│   ├── models/
│   │   ├── v1.2.0/                              # Active serialized Random Forest, LR, DT, K-Means, preprocessor.pkl
│   │   └── *.pkl                                # Preserved v1.1.0 rollback bundle
│   ├── notebooks/v1.2.0/
│   │   ├── model_comparison_report.json         # Full tuning, test metrics, matrices, weights, rules & clusters
│   │   ├── version_comparison_report.json       # Cross-version v1.1.0 vs v1.2.0 holdout comparison
│   │   ├── model_comparison.svg                 # Generated supervised benchmark chart
│   │   └── confusion_matrix.svg                 # Generated Random Forest holdout confusion matrix
│   ├── src/
│   │   ├── sml_models.py                        # Handwritten RF, Multinomial LR, CART DT, K-Means++, SMLPipeline
│   │   ├── dataset_generator.py                 # Longitudinal synthetic dataset generator
│   │   ├── longitudinal_features.py             # Strict timestamp-cutoff longitudinal feature extraction
│   │   ├── train.py                             # Stratified split, validation tuning & artifact serialization
│   │   ├── predict.py                           # Version-pinned inference engine & cold-start handling
│   │   ├── compare_versions.py                  # Cross-version v1.1.0 vs v1.2.0 evaluator
│   │   ├── benchmark_sklearn.py                 # Optional scikit-learn mathematical parity verification
│   │   ├── recommendations.py                   # Deterministic rule-based study recommendation engine
│   │   └── premium.py                           # Deterministic merit-premium eligibility evaluator
│   └── tests/                                   # 35 Python unittest suites (ML math, API, v1.2.0, rollback)
├── app/
│   ├── (marketing)/                             # Editorial landing page + 3D floating Spanish cards + live specimen
│   ├── (main)/                                  # Authenticated inner app (/learn, /intelligence, /courses, /quests, /leaderboard, /shop)
│   ├── lesson/                                  # Interactive adaptive Spanish quiz engine
│   └── admin/analytics/                         # Admin ML Studio dashboard
├── lib/
│   ├── adaptive-engine.ts                       # Deterministic difficulty pacing & spaced repetition engine
│   ├── ml-features.ts                           # TypeScript longitudinal feature builder (parity-tested with Python)
│   └── curriculum-seed.ts                       # Idempotent 5-unit / 25-lesson Spanish curriculum spec
└── tests/                                       # 24 Node.js verification tests (feature parity, DB, metadata, adaptive engine)
```

---

## 13. Automated Verification & `scikit-learn` Mathematical Cross-Check

All core ML math, gradient checks, serialization parity, API contracts, cross-language feature parity, cold-start safeguards, and deterministic adaptive rules are verified by **59 automated tests**:

```bash
cd Lingo

# 1. Python SML algorithms, preprocessing, v1.2.0 bundle, rollback & HTTP API (35 tests)
python -m unittest discover -s ml_backend/tests -v

# 2. TypeScript/Python feature parity, curriculum seed, metadata & adaptive engine (24 tests)
node --test tests/curriculum-seed.test.mjs tests/ml-features.test.mjs tests/phase2-e2e-and-db.test.mjs tests/phase2-2-repair.test.mjs tests/phase2-3-v1_2-readiness.test.mjs tests/phase2-5-metadata-repair.test.mjs tests/phase3-adaptive-engine.test.mjs

# 3. Optional mathematical cross-check against scikit-learn reference implementations
python ml_backend/src/benchmark_sklearn.py
```

---

## 14. Local Setup & Reproducibility

### 1. Environment Variables (`Lingo/.env`)
```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
ML_API_URL="http://127.0.0.1:8000"
ADMIN_USER_IDS="user_your_clerk_id"
```

### 2. Start the Python SML Microservice (Terminal 1)
```bash
cd Lingo
python ml_backend/main.py
```
*(To regenerate the `v1.2.0` dataset and retrain all models from scratch: `python ml_backend/src/dataset_generator.py && python ml_backend/src/train.py`)*

### 3. Start the Next.js Platform (Terminal 2)
```bash
cd Lingo
npm install
npm run db:push
npm run db:prod   # Non-destructive, idempotent 5-unit Spanish curriculum seeder
npm run dev
```

- **Landing & Student App:** `http://localhost:3000`
- **Admin ML Studio:** `http://localhost:3000/admin/analytics`
- **Python SML Health Endpoint:** `http://127.0.0.1:8000/health`

---

## 15. Scientific Integrity & Known Limitations

1. **Synthetic Benchmark Ceiling:** All `v1.2.0` supervised metrics (`94.81%` Test Accuracy, `0.9325` Test Macro-F1) are measured on `student_performance_longitudinal_v1.2.csv`, where target classes come from a latent formula plus `2%` random noise. These scores verify algorithm implementation, leakage prevention, and pipeline soundness—they **do not** represent validated clinical/classroom accuracy on human learners.
2. **Strict Data Isolation:** Live student sessions persisted in PostgreSQL (`user_learning_sessions`, `data_source="real_student"`) and independent educator check-ins (`independent_assessments`) are never mixed into synthetic training splits or benchmark reports.
3. **Uncalibrated Probabilities:** Because tree soft-voting probabilities trained on synthetic data are not calibrated against external human exams, raw class probabilities are confined to `/admin/analytics` and omitted from student views.
