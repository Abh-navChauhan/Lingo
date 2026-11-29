# Lingo Synthetic Dataset Card (`ml_backend/data/student_performance.csv`)

## 1. Overview & Provenance

- **Generator Script:** `ml_backend/src/dataset_generator.py`
- **Default Size:** 1,800 simulated records (`random_state=42`)
- **Primary Language Domain:** Spanish (`Spanish Basics`, `Grammar & Verbs`, `Food & Dining`, `Travel & Places`, `Numbers & Time`)
- **`data_source` tag:** `"synthetic"` on every row
- **`label_source` tag:** `"synthetic_formula_of_input_features"` on every row
- **Identifiers:** Unique sequential synthetic IDs (`SYN_00001` through `SYN_01800`). Rows are independent simulations and do **not** represent longitudinal records of repeated real students.

---

## 2. How the 1,800 Synthetic Records Are Generated

1. Each record draws a Spanish topic using weights `[0.25, 0.25, 0.20, 0.15, 0.15]`.
2. A latent student ability group (`"low"`, `"medium"`, `"high"`) is sampled with weights `[0.30, 0.45, 0.25]`.
3. Observable input features are sampled from group-conditioned Gaussian (`random.gauss`) and Beta (`random.betavariate`) distributions and clipped to valid bounds.
4. `target_mastery` is assigned deterministically from a weighted linear formula of those input features plus group-specific thresholds, followed by **2% uniform random label noise** (`label_noise=0.02`, sampling uniformly from `["Beginner", "Intermediate", "Advanced"]`).

---

## 3. Feature & Target Dictionary

| Column | Type | Range / Values | Meaning |
|---|---|---|---|
| `student_id` | String | `SYN_00001` .. `SYN_01800` | Unique synthetic row identifier |
| `data_source` | String | `"synthetic"` | Explicit provenance marker separating synthetic data from real PostgreSQL sessions |
| `label_source` | String | `"synthetic_formula_of_input_features"` | Explicit indicator of how `target_mastery` was assigned |
| `topic` | Categorical | 5 Spanish topics | Curriculum unit topic |
| `previous_accuracy` | Numeric | `[0.15, 1.00]` | Simulated prior accuracy across Spanish topics |
| `topic_accuracy` | Numeric | `[0.10, 1.00]` | Simulated accuracy in the current Spanish topic |
| `num_attempts` | Integer | `1` .. `5` | Number of attempts taken on the lesson/quiz |
| `avg_response_time` | Numeric | `3.5` .. `45.0` (seconds) | Average response latency per challenge |
| `completion_rate` | Numeric | `[0.35, 1.00]` | Fraction of lesson completed |
| `learning_consistency` | Numeric | `[0.15, 1.00]` | Regularity/consistency index |
| `recent_improvement` | Numeric | `[-0.25, 0.30]` | Simulated change in recent accuracy |
| `previous_mastery` | Categorical | `Beginner`, `Intermediate`, `Advanced` | Simulated prior mastery state |
| `target_mastery` | Target | `Beginner`, `Intermediate`, `Advanced` | Supervised target class |

---

## 4. Target Mastery Formula & Label Noise

For each simulated record, `composite_score` is computed directly from five input features:

```text
composite = 0.35 * previous_accuracy
          + 0.25 * topic_accuracy
          + 0.15 * (1 - avg_response_time / 45.0)
          + 0.15 * learning_consistency
          + 0.10 * (recent_improvement + 0.25)
```

Group-conditioned threshold rules then assign `target_mastery`:
- **`low` ability:** `Intermediate` if `composite > 0.62`, else `Beginner`
- **`medium` ability:** `Advanced` if `composite > 0.76`, `Beginner` if `composite < 0.52`, else `Intermediate`
- **`high` ability:** `Intermediate` if `composite < 0.68`, else `Advanced`
- **Random noise:** With probability `0.02` (2%), `target_mastery` is replaced by a uniformly random draw from `["Beginner", "Intermediate", "Advanced"]`.

---

## 5. Scientific Limitations & Interpretation

1. **Synthetic Label-Generation Dependence (Target Circularity) vs. Conventional Train-Test Leakage:**
   - **Synthetic label-generation dependence (present here):** `target_mastery` is deterministically computed from a weighted formula of the row's own input features (plus group-conditioned sampling and 2% label noise). Classifiers trained on this CSV therefore learn to recover a synthetic rule rather than predicting independent future outcomes, which makes synthetic accuracy/F1 artificially optimistic.
   - **Conventional train-test data leakage (strictly prevented):** Separate from synthetic target dependence, the training pipeline prevents train-test leakage via disjoint stratified 70/15/15 splitting, train-only preprocessing (`SMLPipeline`), validation-only hyperparameter & model selection, and single-use untouched Final Test evaluation.
2. **Not Real-World Accuracy:** Evaluation metrics reported on this dataset (e.g., ~83–93% accuracy/Macro-F1) demonstrate that the handwritten SML algorithms optimize and generalize cleanly on the benchmark split, **not** that they achieve that accuracy on real classroom Spanish learners.
3. **K-Means Cluster Separation Caveat:** On the 7 standardized behavioral features of this dataset, K-Means (`K=3`) achieves a Silhouette score of `~0.21` (`0.2139` train / `0.2116` final test). This indicates **weak, overlapping cluster structure** along a continuous learner distribution rather than sharply distinct natural categories; descriptive labels (`Rapid Fluent Achievers`, `Steady Methodical Learners`, `Foundation-Building Learners`) are exploratory centroid summaries only.
4. **No Longitudinal Sequence Structure (v1.1.0 Bootstrap Artifact Mismatch):** Rows in `student_performance.csv` are i.i.d. synthetic snapshots rather than real time-series trajectories of individual students. Specifically, `learning_consistency` was drawn from latent Beta distributions and `recent_improvement` from Gaussian noise, whereas production (`lib/ml-features.ts`) computes them from chronological 7-day UTC active day counts and recent-vs-earlier session accuracy deltas.
   - **Mitigation Added (Phase 2.2):** `ml_backend/src/longitudinal_features.py` mirrors `lib/ml-features.ts` operationally, and `generate_longitudinal_student_dataset(...)` in `ml_backend/src/dataset_generator.py` generates chronologically consistent multi-session trajectories using those exact functions (verified by cross-language TypeScript/Python parity tests).
   - **Retraining Status & v1.2.0 Staged Candidate Artifacts:** Existing production inference still uses `ml_backend/models/` (`v1.1.0`) unchanged while `v1.2.0` staged artifacts were trained separately under `ml_backend/models/v1.2.0/` using `ml_backend/data/student_performance_longitudinal_v1.2.csv` (`1,800` unique simulated learners, `seed=42`, `data_source="synthetic_longitudinal"`, `label_source="synthetic_longitudinal_formula_of_input_features"`). Both `v1.1.0` and `v1.2.0` still predict synthetic-formula targets (NOT real independent student assessments), so live predictions remain experimental and never auto-scale quiz difficulty or grant unearned entitlements.

---

## 6. Expected Schema for Future Real Learner Outcomes

When sufficient real student performance data and **independent assessment outcomes** (e.g., a later unit exam, placement quiz, or instructor-graded rubric collected *after* the logged practice sessions) are exported from PostgreSQL:

- Pass `--data-path <path_to_real_export.csv>` and `--target-col independent_assessment_mastery` to `ml_backend/src/train.py`.
- Real learner records must carry:
  - `data_source = "real_student"`
  - `label_source = "independent_assessment"`
  - Input telemetry features (`NUM_COLS` + `CAT_COLS`) computed strictly *prior* to the independent assessment to prevent target leakage.
  - Missing values left empty/null (never fabricated) so `SMLPipeline` handles imputation from real training statistics.
