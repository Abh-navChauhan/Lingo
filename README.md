# Lingo — Statistical Machine Learning for Adaptive Language Learning

> **Academic Context:** BTech CSE 2nd Year — Statistical Machine Learning Project  
> **ML Core:** Four handwritten Statistical Machine Learning algorithms in pure Python (`ml_backend/src/sml_models.py`, zero `scikit-learn` runtime dependency) serving live Spanish learner inference (`v1.2.0`) to a Next.js 14 + PostgreSQL (Neon) web platform.

---

## Table of Contents

1. [Problem Formulation & ML Objectives](#1-problem-formulation--ml-objectives)
2. [Handwritten Statistical Machine Learning Algorithms](#2-handwritten-statistical-machine-learning-algorithms)
3. [Feature Engineering, Preprocessing & Cold-Start Handling](#3-feature-engineering-preprocessing--cold-start-handling)
4. [Dataset Design, Longitudinal Alignment & Split Protocol](#4-dataset-design-longitudinal-alignment--split-protocol)
5. [Supervised Model Evaluation (`v1.2.0`)](#5-supervised-model-evaluation-v120)
6. [Feature Importance & Model Explainability](#6-feature-importance--model-explainability)
7. [Unsupervised Learning: K-Means Behavioral Segmentation](#7-unsupervised-learning-k-means-behavioral-segmentation)
8. [Cross-Version Benchmark (`v1.1.0` vs. `v1.2.0`) & Atomic Rollback](#8-cross-version-benchmark-v110-vs-v120--atomic-rollback)
9. [ML Serving Pipeline & Microservice API](#9-ml-serving-pipeline--microservice-api)
10. [Deterministic Application Layer (Non-ML)](#10-deterministic-application-layer-non-ml)
11. [Automated Verification & Test Suites](#11-automated-verification--test-suites)
12. [Local Setup & Running](#12-local-setup--running)
13. [Scientific Integrity & Known Limitations](#13-scientific-integrity--known-limitations)

---

## 1. Problem Formulation & ML Objectives

Lingo models learner mastery and study behavior from longitudinal Spanish quiz telemetry using two distinct Statistical Machine Learning tasks plus an explicitly separated deterministic policy layer:

| Task | Type | Target / Output | Active Implementation |
| :--- | :--- | :--- | :--- |
| **Mastery Classification** | Supervised (3-class) | `Beginner` (0), `Intermediate` (1), `Advanced` (2) | **Random Forest** (`v1.2.0`, selected by Validation Macro-F1) |
| **Interpretable Baselines** | Supervised (3-class) | Linear weights & IF-THEN decision rules | **Multinomial Logistic Regression** & **CART Decision Tree** |
| **Study-Pattern Segmentation** | Unsupervised (`K = 3`) | Behavioral centroids & cluster assignment | **K-Means++** (exploratory only; hidden on student UI until `>= 3` observed sessions) |
| **Adaptive Pacing & Recommendations** | Deterministic Rules (`is_ml_model: false`) | Next question difficulty, spaced revision, learning path | Pure deterministic logic in [`ml_backend/src/recommendations.py`](ml_backend/src/recommendations.py) & [`lib/adaptive-engine.ts`](lib/adaptive-engine.ts) |

```mermaid
flowchart LR
    RAW["Real Quiz Telemetry\n(PostgreSQL Attempts & Sessions)"] --> FE["Longitudinal Feature Builder\n9 Raw Features · Strict Timestamp Cutoff"]
    FE --> PIPE["SMLPipeline (Train-Fitted)\nMedian/Mode Imputation · Z-Score · One-Hot (15 Dims)"]
    PIPE --> RF["Random Forest (v1.2.0 Primary)\nSoft-Voting Mastery Prediction"]
    PIPE --> CMP["Comparison & Explainability\nMultinomial LR Weights · Decision Tree Rules"]
    PIPE --> KM["K-Means (K=3)\nExploratory Behavioral Cluster"]
    RF --> REC["Deterministic Policy Layer\nRule-Based Recommendations & Adaptive Path"]
    KM --> REC
```

---

## 2. Handwritten Statistical Machine Learning Algorithms

All four algorithms and preprocessing primitives (`StandardScaler`, `OneHotEncoder`, `SMLPipeline`, stratified splitting, confusion matrices, Macro/Weighted F1, and Silhouette scoring) are implemented from scratch in [`ml_backend/src/sml_models.py`](ml_backend/src/sml_models.py) without `scikit-learn` at training or inference time.

### 2.1 Random Forest Classifier *(Active Production Model — `best_model.pkl`)*
- **Ensemble Strategy:** Bootstrap Aggregating (Bagging) over $B = 25$ CART trees trained on resampled subsets of the training split (`random_state=42`).
- **Feature Decorrelation:** At each internal split, a random feature subspace of size $m = \lfloor\sqrt{p}\rfloor$ (`max_features="sqrt"`) is evaluated to reduce tree correlation.
- **Inference (Soft Voting):** Class probabilities are averaged across all trees before taking $\arg\max$:
  $$\hat{P}(y = c \mid x) = \frac{1}{B} \sum_{b=1}^{B} \hat{P}_b(y = c \mid x)$$
- **Feature Importance:** Mean weighted Gini impurity reduction accumulated per feature across all trees, normalized to sum to `1.0`.

### 2.2 Multinomial Logistic Regression *(Interpretable Linear Comparison Model)*
- **Model:** Linear logits $z = XW + b$ mapped via numerically stable Softmax (row-wise max subtraction):
  $$\hat{P}(y = c \mid x) = \frac{\exp(z_c - \max_k z_k)}{\sum_{j=1}^{K} \exp(z_j - \max_k z_k)}$$
- **Objective:** Cross-entropy loss with $L_2$ weight regularization (bias $b$ intentionally unregularized):
  $$\mathcal{L}(W, b) = -\frac{1}{N}\sum_{i=1}^{N}\sum_{c=1}^{K} y_{ic}\log \hat{P}_{ic} + \frac{\lambda}{2}\|W\|_F^2$$
- **Optimization:** Analytical batch gradient descent verified against numerical finite-difference gradients in unit tests (`lr=0.1, n_iters=300, l2_reg=0.001`).
- **Explainability:** Exports learned per-class feature weights and per-prediction linear log-odds contributions (`feature_contributions`) as auxiliary interpretability alongside Random Forest.

### 2.3 Decision Tree Classifier *(CART — Rule-Based Explainability)*
- **Split Criterion:** Recursive binary partitioning minimizing weighted child Gini impurity:
  $$G(S) = 1 - \sum_{c=1}^{K} p_c^2, \qquad \Delta G = G(S) - \left(\frac{|S_L|}{|S|}G(S_L) + \frac{|S_R|}{|S|}G(S_R)\right)$$
- **Regularization & Edge Cases:** Controlled via `max_depth=6`, `min_samples_split=4`, `min_samples_leaf=1`; safely handles duplicate feature values and constant columns.
- **Explainability:** Extracts human-readable `IF-THEN` decision rules in standardized Z-score space for inspection in `/admin/analytics`.

### 2.4 K-Means Clustering *(Exploratory Segmentation)*
- **Initialization & Convergence:** **K-Means++** distance-weighted centroid seeding followed by Lloyd's assignment/update iterations on the 7 standardized numeric behavioral features (`K = 3` active).
- **Degenerate-Cluster Protection:** Includes empty-cluster reseeding (reassigning the highest-SSE sample) so singleton clusters are preserved without collapse.
- **Post-Hoc Profiling:** Cluster labels are assigned **after** fitting by inspecting original-scale centroid statistics (never hardcoded to arbitrary cluster IDs).
- **Cluster Quality Diagnostics:** Evaluates Within-Cluster Sum of Squares (Inertia) and Silhouette coefficient across $K \in \{2, 3, 4, 5\}$:
  $$s(i) = \frac{b(i) - a(i)}{\max(a(i), b(i))}$$

---

## 3. Feature Engineering, Preprocessing & Cold-Start Handling

### 3.1 Canonical 9 Raw Features → 15 Encoded Model Inputs

All preprocessing statistics are fitted **strictly on the Training split (1,260 rows)** inside `SMLPipeline` to guarantee zero validation/test leakage:

| # | Raw Feature | Type | Train Median / Mode | Train Mean ± Std | Operational Production Definition |
| :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `previous_accuracy` | Numeric | `0.6983` | `0.6839 ± 0.1466` | Mean accuracy across prior completed sessions strictly before `prediction_timestamp` |
| 2 | `topic_accuracy` | Numeric | `0.7143` | `0.6940 ± 0.1687` | First-attempt accuracy on the current topic (`0.0–1.0`) |
| 3 | `num_attempts` | Numeric | `1.0` | `1.6151 ± 0.7522` | Question attempts count (`>= 1`) |
| 4 | `avg_response_time` | Numeric | `15.77s` | `16.44 ± 6.98s` | Mean valid question response latency in seconds |
| 5 | `completion_rate` | Numeric | `0.875` | `0.8667 ± 0.1486` | Persisted lesson completion ratio (`completed / total`) |
| 6 | `learning_consistency` | Numeric | `0.4286` | `0.4553 ± 0.1790` | Distinct active UTC calendar days in trailing 7-day window divided by 7 |
| 7 | `recent_improvement` | Numeric | `0.0133` | `0.0100 ± 0.0934` | Rolling recent vs. earlier session accuracy delta |
| 8 | `topic` | Categorical (5) | `"Spanish Basics"` | One-hot (5 cols) | `Food & Dining`, `Grammar & Verbs`, `Numbers & Time`, `Spanish Basics`, `Travel & Places` |
| 9 | `previous_mastery` | Categorical (3) | `"Intermediate"` | One-hot (3 cols) | `Beginner`, `Intermediate`, `Advanced` |

- **Unknown Category Policy:** Any unseen categorical value encodes as an **all-zero one-hot block** and is logged in `unknown_categories` rather than crashing or silently remapping.
- **Cross-Language Feature Parity:** TypeScript ([`lib/ml-features.ts`](lib/ml-features.ts), [`lib/telemetry-window.mjs`](lib/telemetry-window.mjs)) and Python ([`ml_backend/src/longitudinal_features.py`](ml_backend/src/longitudinal_features.py)) are regression-tested for exact numerical parity.

### 3.2 Honest Cold-Start Inference Pathway
- Brand-new students lack prior session history (`previous_accuracy`, `learning_consistency`, `recent_improvement`, `previous_mastery` are `null`).
- Rather than inventing fake defaults in the frontend, `null` values are passed to `SMLPipeline`, imputed cleanly from **saved training medians/modes**, tagged as `prediction_pathway: "cold_start"`, and returned with an explicit `imputed_features` audit list.
- Downstream merit eligibility and student cluster visibility explicitly inspect `imputed_features` and **block** imputed history from unlocking rewards or showing premature learner cluster labels.

---

## 4. Dataset Design, Longitudinal Alignment & Split Protocol

Documented in full in [`ml_backend/DATASET_CARD.md`](ml_backend/DATASET_CARD.md).

- **Active Dataset (`v1.2.0`):** [`ml_backend/data/student_performance_longitudinal_v1.2.csv`](ml_backend/data/student_performance_longitudinal_v1.2.csv) (`data_source="synthetic_longitudinal"`, `label_source="synthetic_longitudinal_formula_of_input_features"`).
- **Why `v1.2.0` Replaced `v1.1.0`:** Legacy `v1.1.0` (`student_performance.csv`) generated `learning_consistency` and `recent_improvement` from synthetic latent Beta/Gaussian distributions that drifted from production calendar math. `v1.2.0` simulates multi-session learner timelines so `learning_consistency` (`distinct_active_utc_days / 7`) and `recent_improvement` match actual Next.js production telemetry semantics.
- **Sample Size & Class Balance:** **1,800 records** (1,800 unique learner IDs) with `2%` random label noise:
  - `Beginner`: **602** (`33.4%`)
  - `Intermediate`: **957** (`53.2%`)
  - `Advanced`: **241** (`13.4%`)
- **Stratified Split (`seed=42`, strictly disjoint):**
  - **Train:** 1,260 samples (`70%`) — model fitting & preprocessing estimation
  - **Validation:** 270 samples (`15%`) — hyperparameter tuning & model selection (`Macro-F1`)
  - **Holdout Test:** 270 samples (`15%`) — untouched until final reporting (`Beginner`: 90, `Intermediate`: 144, `Advanced`: 36)

---

## 5. Supervised Model Evaluation (`v1.2.0`)

### 5.1 Model Comparison (Validation Selection vs. Untouched Holdout Test)

| Algorithm | Role | Tuned Hyperparameters | Val Acc | **Val Macro-F1** *(Selection)* | Test Acc | Test Macro-F1 | Test Weighted-F1 |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Random Forest** | **Primary (`best_model.pkl`)** | `n_estimators=25, max_depth=7, min_samples_split=4, max_features="sqrt"` | 92.96% | **0.9163** | **94.81%** | **0.9325** | **0.9475** |
| **Multinomial Logistic Regression** | Interpretable Linear Comparison | `lr=0.1, n_iters=300, l2_reg=0.001` | 90.74% | 0.8796 | 92.59% | 0.8978 | 0.9244 |
| **Decision Tree** | Rule-Based Comparison | `max_depth=6, min_samples_split=4, min_samples_leaf=1` | 91.85% | 0.9024 | 91.11% | 0.8869 | 0.9101 |
| **Majority-Class Baseline** | Non-Learned Floor | `majority_class="Intermediate"` | 53.33% | 0.2319 | 53.33% | 0.2319 | 0.3710 |

### 5.2 Per-Class Holdout Test Performance (`n = 270`)

| Model | Class | Precision | Recall | F1-Score | Support |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Random Forest (Primary)** | `Beginner` | 1.0000 | 0.9333 | **0.9655** | 90 |
| **Random Forest (Primary)** | `Intermediate` | 0.9167 | 0.9931 | **0.9533** | 144 |
| **Random Forest (Primary)** | `Advanced` | 0.9667 | 0.8056 | **0.8788** | 36 |
| Multinomial Logistic Regression | `Beginner` | 0.9882 | 0.9333 | 0.9600 | 90 |
| Multinomial Logistic Regression | `Intermediate` | 0.8974 | 0.9722 | 0.9333 | 144 |
| Multinomial Logistic Regression | `Advanced` | 0.8966 | 0.7222 | 0.8000 | 36 |
| Decision Tree | `Beginner` | 0.9432 | 0.9222 | 0.9326 | 90 |
| Decision Tree | `Intermediate` | 0.9007 | 0.9444 | 0.9220 | 144 |
| Decision Tree | `Advanced` | 0.8710 | 0.7500 | 0.8060 | 36 |

### 5.3 Holdout Test Confusion Matrices (`True \ Predicted`)

**Random Forest (`best_model.pkl` — 256 / 270 correct, 94.81%)**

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

> Notice that the minority `Advanced` class (`n=36`) is where Random Forest delivers the strongest lift over linear/single-tree baselines (`0.8788` F1 vs. `0.8000` LR and `0.8060` DT), with zero extreme `Beginner <-> Advanced` misclassifications.

---

## 6. Feature Importance & Model Explainability

### Random Forest Top Feature Importances (Normalized Gini Reduction)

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

### Multi-Model Explainability in `/admin/analytics`
- **Global Importance:** Random Forest & Decision Tree Gini impurity reduction rankings.
- **Linear Directionality:** Multinomial Logistic Regression per-class weights & bias terms, plus auxiliary per-prediction linear breakdown (`Auxiliary Explanatory Contributions`).
- **Rule Extraction:** Human-readable Decision Tree `IF-THEN` paths exported directly from the trained tree nodes.

---

## 7. Unsupervised Learning: K-Means Behavioral Segmentation

### 7.1 Elbow & Silhouette Sweep (`K = 2..5` on Standardized Training Split)

| $K$ | Inertia (WCSS) | Silhouette Score | Converged | Iterations |
| :---: | :---: | :---: | :---: | :---: |
| `2` | `5476.67` | `0.3228` | Yes | 15 |
| **`3` *(Active)*** | **`4589.15`** | **`0.2098`** *(Train `0.2109`, Holdout Test `0.2262`)* | **Yes** | **17** |
| `4` | `4195.44` | `0.1939` | Yes | 27 |
| `5` | `3854.42` | `0.1898` | Yes | 21 |

### 7.2 Discovered `K = 3` Centroid Profiles (Original Feature Scale)

| Cluster | Post-Hoc Profile Name | Train Share | Prev Acc | Topic Acc | Attempts | Avg Latency | Completion | 7d Consistency | Improvement |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `0` | **Steady Methodical Learners** | 44.7% (`n=563`) | 0.697 | 0.706 | 1.49 | 15.80s | 87.5% | 0.454 | +0.009 |
| `1` | **Rapid Fluent Achievers** | 27.1% (`n=341`) | 0.853 | 0.878 | 1.03 | 9.28s | 98.0% | 0.598 | +0.036 |
| `2` | **Foundation-Building Learners** | 28.3% (`n=356`) | 0.500 | 0.498 | 2.38 | 24.32s | 74.5% | 0.321 | -0.013 |

> **Exploratory Caveat:** Because learner behavior spans a continuous spectrum (`Silhouette ≈ 0.21–0.23`), K-Means clusters represent soft exploratory summaries rather than discrete psychological archetypes. Cluster names are suppressed on student screens until `>= 3` sessions are completed with zero imputed numeric features.

---

## 8. Cross-Version Benchmark (`v1.1.0` vs. `v1.2.0`) & Atomic Rollback

Both model bundles were evaluated on identical held-out test splits ([`ml_backend/notebooks/v1.2.0/version_comparison_report.json`](ml_backend/notebooks/v1.2.0/version_comparison_report.json)):

| Holdout Benchmark | Model Version | Random Forest Test Accuracy | Random Forest Test Macro-F1 |
| :--- | :---: | :---: | :---: |
| **Longitudinal `v1.2` Test (Production-Aligned)** | `v1.1.0` (Legacy Bootstrap) | 91.85% | 0.8976 |
| **Longitudinal `v1.2` Test (Production-Aligned)** | **`v1.2.0` (Active Promoted)** | **94.81%** | **0.9325** |
| Bootstrap `v1.1` Test (Legacy Synthetic) | `v1.1.0` (Legacy Bootstrap) | 89.22% | 0.8943 |
| Bootstrap `v1.1` Test (Legacy Synthetic) | `v1.2.0` (Active Promoted) | 82.90% | 0.8296 |

### Versioned Artifact Isolation & Rollback
Active inference is controlled by a single JSON pointer in [`ml_backend/active_model.json`](ml_backend/active_model.json):
- **`v1.2.0` (Active):** Loads `best_model.pkl`, `preprocessing_pipeline.pkl`, `kmeans_model.pkl`, comparison models, and `model_metadata.json` atomically from `ml_backend/models/v1.2.0/`.
- **`v1.1.0` (Preserved):** Remains intact under `ml_backend/models/` — changing `"active_version": "1.1.0"` and restarting `ml_backend/main.py` rolls back cleanly with zero cross-version artifact mixing.

---

## 9. ML Serving Pipeline & Microservice API

The pure-Python HTTP microservice ([`ml_backend/main.py`](ml_backend/main.py)) serves on `http://127.0.0.1:8000` with strict schema validation and zero external web-framework dependencies:

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/health` | Reports `active_version` (`1.2.0`), `primary_model` (`Random Forest`), `data_source`, and loaded artifact flags |
| `POST` | `/predict` | Runs `SMLPipeline` + Random Forest primary inference + 3-model comparison + K-Means cluster + imputed feature & auxiliary linear contribution metadata |
| `POST` | `/evaluate-session` | End-to-end post-quiz endpoint returning prediction, cluster, deterministic recommendation, and merit premium eligibility |
| `POST` | `/recommend` | Deterministic rule-based study recommendation (`engine_type: "rule_based_application_logic"`) |
| `GET` | `/analytics/summary` | Serves full `v1.2.0` training/validation/test report for `/admin/analytics` |
| `GET` | `/analytics/dataset` | Paginated & filterable synthetic dataset inspector (`limit`, `offset`, `topic`, `mastery`) |

---

## 10. Deterministic Application Layer (Non-ML)

To avoid conflating application heuristics with statistical learning, all pedagogical controls are explicitly deterministic and separately tested:

- **Adaptive Learning Engine ([`lib/adaptive-engine.ts`](lib/adaptive-engine.ts)):**
  - *Adaptive Difficulty:* Classifies challenges (`Easy`/`Medium`/`Hard`), cold-starts safely at `Easy`, and steps difficulty up/down in real time inside [`app/lesson/quiz.tsx`](app/lesson/quiz.tsx) based on first-attempt accuracy and response latency.
  - *Smart Vocabulary Revision:* Spaced repetition intervals (`0h` on mistakes → `12h` → `24h` → `48h` → `72h` → up to `21 days`) computed directly from `user_question_attempts`; skips mastered items (`cleanStreak >= 3`).
  - *Personalized Path:* Recommends weak-topic or spaced-review lessons while always preserving non-blocking progression through the Spanish curriculum.
- **Merit-Based Earned Premium ([`config/merit-premium-policy.json`](config/merit-premium-policy.json)):** Unlocks a `3-Day Practice Boost` strictly from observed records (`>= 3` completed lessons, `>= 70%` first-attempt accuracy, `>= 5/7` active UTC days; blocks cold-start and imputed metrics).
- **UI Separation:**
  - **Admin ML Studio (`/admin/analytics`):** Full technical workbench (split charts, model benchmarks, confusion matrices, feature importances, LR weights, DT rules, K-Means diagnostics, dataset browser, live prediction sandbox).
  - **Student Platform (`/`, `/learn`, `/courses`, `/lesson`, `/intelligence`):** Clean, distraction-free consumer UI that hides uncalibrated raw probabilities and premature cluster labels.

---

## 11. Automated Verification & Test Suites

All ML math, serialization parity, API contracts, cross-language longitudinal feature parity, cold-start safeguards, metadata alignment, and adaptive rules are covered by **59 automated tests** plus optional `scikit-learn` mathematical cross-checking:

```bash
cd Lingo

# 1. Python ML algorithms, preprocessing, v1.2.0 bundle, rollback, Phase 2.2 guards & HTTP API (35 tests)
python -m unittest discover -s ml_backend/tests -v

# 2. TypeScript/Python feature parity, v1.2.0 payload readiness, curriculum seed, metadata & adaptive engine (24 tests)
node --test tests/curriculum-seed.test.mjs tests/ml-features.test.mjs tests/phase2-e2e-and-db.test.mjs tests/phase2-2-repair.test.mjs tests/phase2-3-v1_2-readiness.test.mjs tests/phase2-5-metadata-repair.test.mjs tests/phase3-adaptive-engine.test.mjs

# 3. Optional mathematical benchmark against scikit-learn reference implementations
python ml_backend/src/benchmark_sklearn.py
```

---

## 12. Local Setup & Running

### 1. Environment Variables (`Lingo/.env`)
```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
ML_API_URL="http://127.0.0.1:8000"
ADMIN_USER_IDS="user_your_clerk_id"
```

### 2. Run the Python SML Microservice (Terminal 1)
```bash
cd Lingo
python ml_backend/main.py
```
*(Optional retraining from scratch: `python ml_backend/src/dataset_generator.py && python ml_backend/src/train.py`)*

### 3. Run the Next.js Application (Terminal 2)
```bash
cd Lingo
npm install
npm run db:push
npm run db:prod   # Non-destructive, idempotent Spanish curriculum seeder
npm run dev
```
- Student App: `http://localhost:3000`
- Admin ML Studio: `http://localhost:3000/admin/analytics`
- Python SML API: `http://127.0.0.1:8000/health`

---

## 13. Scientific Integrity & Known Limitations

1. **Synthetic Benchmark Ceiling:** All `v1.2.0` supervised metrics (`94.81%` Test Accuracy, `0.9325` Test Macro-F1) are measured on `student_performance_longitudinal_v1.2.csv`, where target mastery classes are generated from a latent formula plus `2%` random noise. These numbers validate algorithm implementation and pipeline behavior—they **do not** constitute validated accuracy on real human students.
2. **Strict Data Separation:** Real student sessions persisted in PostgreSQL (`user_learning_sessions`, `data_source="real_student"`) and independent educator assessments (`independent_assessments`) are never blended into synthetic training splits or evaluation reports.
3. **Uncalibrated Probabilities:** Because tree soft-voting probabilities trained on synthetic data are not calibrated against external human exams, raw class probabilities are intentionally restricted to `/admin/analytics` and omitted from student-facing views.
