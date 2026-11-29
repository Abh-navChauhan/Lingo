# Lingo — Statistical Machine Learning Adaptive Spanish Learning Platform

**Academic Context:** BTech CSE 2nd Year — Statistical Machine Learning Lab  
**Primary Language Module:** Spanish  
**Architecture:** Next.js 14 (React + TypeScript + Tailwind CSS + Clerk + Drizzle ORM + Neon PostgreSQL) + Handwritten Python SML Microservice

---

## Handwritten Statistical Machine Learning Algorithms

All four core ML algorithms are implemented from scratch in pure Python ([ml_backend/src/sml_models.py](ml_backend/src/sml_models.py)) with zero `scikit-learn` runtime dependency:

1. **Random Forest Classifier** *(Active `v1.2.0` `best_model.pkl`, Synthetic Longitudinal Val Macro-F1 = 0.9163, Test Macro-F1 = 0.9325)* — Bootstrap aggregating (bagging) + per-split random feature subspace (`sqrt(p)`) + soft-voting probability averaging + normalized feature importances.
2. **Multinomial Logistic Regression** *(Interpretable Linear Comparison Model)* — Softmax + Cross-Entropy loss + L2 regularization + batch gradient descent + per-feature linear contribution explainability.
3. **Decision Tree Classifier** *(Rule-Based Comparison & Explainability)* — Recursive binary splitting using Gini impurity reduction + human-readable IF-THEN rule export.
4. **K-Means Clustering** *(Exploratory Learner-Behaviour Segmentation)* — K-Means++ initialization + Lloyd's algorithm + post-hoc centroid profiling + Silhouette & Elbow analysis (`K = 2..5`). (Note: synthetic Silhouette ≈ `0.21–0.23` reflects overlapping structure along a continuous spectrum; labels remain hidden from students until `>= 3` completed sessions with observed features.)

**Personalized Recommendation Engine** ([ml_backend/src/recommendations.py](ml_backend/src/recommendations.py)):  
Explicitly implemented as **deterministic rule-based application logic** (`engine_type: "rule_based_application_logic"`, `is_ml_model: false`) that consumes live ML mastery predictions, K-Means behavioral clusters, and real student history. It is not an additional trained ML model.

---

## Methodology & Data Integrity

- **Strict Train / Validation / Test Separation:** Stratified **70% Train (1,260) / 15% Validation (270) / 15% Final Test (270)** split on `ml_backend/data/student_performance_longitudinal_v1.2.csv` (`seed=42`, unique learner IDs). Preprocessing (`SMLPipeline` with missing-value imputation + Z-score scaling + One-Hot encoding) is fitted strictly on Train. Hyperparameters and the winning model (`models/v1.2.0/best_model.pkl` = **Random Forest**, highest Validation Macro-F1 = `0.9163`) are selected exclusively on Validation; Final Test is untouched until final reporting. Multinomial Logistic Regression is retained as the simpler, interpretable linear comparison model.
- **Synthetic vs. Real Data Separation:** The 1,800-record synthetic longitudinal dataset ([ml_backend/data/student_performance_longitudinal_v1.2.csv](ml_backend/data/student_performance_longitudinal_v1.2.csv), tagged `data_source="synthetic_longitudinal"`, `label_source="synthetic_longitudinal_formula_of_input_features"`, documented in [ml_backend/DATASET_CARD.md](ml_backend/DATASET_CARD.md)) and legacy bootstrap dataset ([ml_backend/data/student_performance.csv](ml_backend/data/student_performance.csv)) are strictly separated from real student sessions stored in PostgreSQL (`user_learning_sessions`, tagged `data_source="real_student"`). All reported metrics reflect synthetic benchmark performance only and do **not** claim real-world validation.
- **Versioned Artifacts & Safe Rollback:** Active inference version is configured in [ml_backend/active_model.json](ml_backend/active_model.json) (`"active_version": "1.2.0"`), keeping `v1.1.0` preserved intact under `ml_backend/models/` for single-setting rollback.
- **Honest Cold-Start Handling:** Brand-new students with 0 completed sessions or absent longitudinal history route through a dedicated cold-start inference pathway (`prediction_pathway: "cold_start"`) using training-statistic imputation rather than fabricated history.
- **Optional Independent Benchmark:** `ml_backend/src/benchmark_sklearn.py` optionally compares handwritten SML models against scikit-learn reference implementations for mathematical verification only.

---

## Key Application Views

- **Student Learning & Quizzes (`/learn`, `/lesson`)** — Interactive Spanish lessons capturing real accuracy, attempts, and response latency, triggering live SML classification on completion.
- **Student Learning Intelligence (`/intelligence`)** — Displays live Multinomial Logistic Regression mastery prediction, Softmax probability breakdown, K-Means behavioral cluster, rule-based personalized recommendations, practiced topic breakdown, and real session telemetry.
- **Professor / Admin SML Analytics (`/admin/analytics`)** — Inspect synthetic vs. real datasets, model hyperparameters, validation vs. holdout test metrics, confusion matrices for all 3 supervised models, Logistic Regression weights, Decision Tree rules, K-Means centroid profiles & elbow curve, and a live interactive prediction sandbox.
- **Content Admin CRUD (`/admin`)** — React Admin interface for managing Spanish courses, units, lessons, and challenges.

---

## Local Setup & Running

### 1. Environment Variables (`.env`)
```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=""
CLERK_SECRET_KEY=""
DATABASE_URL="postgresql://..."
NEXT_PUBLIC_APP_URL="http://localhost:3000"
ML_API_URL="http://127.0.0.1:8000"
ADMIN_USER_IDS="user_your_clerk_id"
```

### 2. Start the Handwritten Python SML Backend
```bash
cd ml_backend
python src/dataset_generator.py
python src/train.py
python main.py
```
The ML microservice runs at `http://127.0.0.1:8000`.

### 3. Install & Start the Next.js Frontend
```bash
npm install
npm run db:push
npm run db:prod
npm run dev
```

### 4. Run Automated Tests
```bash
# Python SML algorithm & API integration tests (14 tests)
cd ml_backend
python -m unittest discover -s tests -v

# Next.js telemetry & cold-start feature engineering tests (3 tests)
cd ..
node --test tests/ml-features.test.mjs
```
