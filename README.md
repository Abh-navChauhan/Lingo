# Lingo — Statistical Machine Learning Adaptive Spanish Learning Platform

**Academic Context:** BTech CSE 2nd Year — Statistical Machine Learning Lab  
**Primary Language Module:** Spanish  
**Architecture:** Next.js 14 (React + TypeScript + Tailwind CSS + Clerk + Drizzle ORM + Neon PostgreSQL) + Handwritten Python SML Microservice

---

## Handwritten Statistical Machine Learning Algorithms

All four core ML algorithms are implemented from scratch in pure Python ([ml_backend/src/sml_models.py](ml_backend/src/sml_models.py)) with zero `scikit-learn` runtime dependency:

1. **Multinomial Logistic Regression** *(Primary Supervised Mastery Classifier)* — Softmax + Cross-Entropy loss + L2 regularization + batch gradient descent + per-feature linear contribution explainability.
2. **Decision Tree Classifier** *(Supervised Comparison & Explainability)* — Recursive binary splitting using Gini impurity reduction + human-readable IF-THEN rule export.
3. **Random Forest Classifier** *(Supervised Ensemble Comparison)* — Bootstrap aggregating (bagging) + per-split random feature subspace (`sqrt(p)`) + soft-voting probability averaging + normalized feature importances.
4. **K-Means Clustering** *(Unsupervised Learner-Behaviour Segmentation)* — K-Means++ initialization + Lloyd's algorithm + dynamic semantic centroid profiling + Silhouette & Elbow analysis (`K = 2..5`).

**Personalized Recommendation Engine** ([ml_backend/src/recommendations.py](ml_backend/src/recommendations.py)):  
Explicitly implemented as **deterministic rule-based application logic** (`engine_type: "rule_based_application_logic"`, `is_ml_model: false`) that consumes live ML mastery predictions, K-Means behavioral clusters, and real student history. It is not an additional trained ML model.

---

## Methodology & Data Integrity

- **Strict Train / Validation / Test Separation:** Stratified **60% Train (1,080) / 20% Validation (360) / 20% Holdout Test (360)** split (`seed=42`). Preprocessing (`SMLStandardScaler` + `SMLOneHotEncoder`) is fitted strictly on Train. Hyperparameters are tuned exclusively on Validation; Holdout Test is untouched until final reporting.
- **Synthetic vs. Real Data Separation:** The 1,800-record synthetic bootstrap dataset (`ml_backend/data/student_performance.csv`, tagged `data_source="synthetic"`) is strictly separated from real student sessions stored in PostgreSQL (`user_learning_sessions`, tagged `data_source="real_student"`). Synthetic evaluation metrics are explicitly disclosed and never presented as real-world classroom accuracy.
- **Honest Cold-Start Handling:** Brand-new students with 0 completed sessions never receive fabricated accuracy scores or fake topic histories.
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
