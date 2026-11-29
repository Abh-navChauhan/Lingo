"""
SYNTHETIC STUDENT PERFORMANCE DATASET GENERATOR
-----------------------------------------------
Subject : BTech CSE 2nd Year - Statistical Machine Learning Lab
Project : Lingo - Adaptive Foreign Language Learning Platform (Spanish)

!!! EVERY ROW PRODUCED HERE IS SYNTHETIC (SIMULATED) DATA !!!

How a row is simulated
  1. A hidden "ability" group (low / medium / high) is drawn at random.
  2. Observable features (accuracy, attempts, response time, consistency, ...)
     are sampled from distributions that depend on that hidden group.
  3. The label `target_mastery` is computed from a FORMULA of the same features:
        composite = 0.35*previous_accuracy + 0.25*topic_accuracy
                  + 0.15*(1 - avg_response_time/45) + 0.15*learning_consistency
                  + 0.10*(recent_improvement + 0.25)
     followed by group-specific thresholds, plus ~2% random label noise.

Scientific limitation (important for the viva)
  Because the label is a deterministic function of the model's own input features
  (plus a hidden group strongly correlated with them), any classifier trained on this
  data is learning to reproduce the generator's formula. Scores on this dataset are
  therefore ARTIFICIALLY OPTIMISTIC and must never be reported as real-world learner
  performance. Real mastery labels should come from an independent, later assessment
  (see ml_backend/DATASET_CARD.md).

Each row is an independent simulation, so every row receives a unique synthetic ID
(SYN_00001, ...). IDs do not represent repeated students.
"""

import os
import csv
import random
from datetime import datetime, timedelta, timezone

from longitudinal_features import build_session_ml_features

TOPICS = [
    "Spanish Basics",
    "Grammar & Verbs",
    "Food & Dining",
    "Travel & Places",
    "Numbers & Time",
]

MASTERY_LEVELS = ["Beginner", "Intermediate", "Advanced"]
LABEL_SOURCE = "synthetic_formula_of_input_features"

FIELDNAMES = [
    "student_id",
    "data_source",
    "label_source",
    "topic",
    "previous_accuracy",
    "topic_accuracy",
    "num_attempts",
    "avg_response_time",
    "completion_rate",
    "learning_consistency",
    "recent_improvement",
    "previous_mastery",
    "target_mastery",
]


def clip(val, low, high):
    return max(low, min(high, val))


def composite_score(p_acc, t_acc, resp, cons, imp):
    """The generator's own label formula (documented so the leakage is visible)."""
    return 0.35 * p_acc + 0.25 * t_acc + 0.15 * (1 - resp / 45.0) + 0.15 * cons + 0.10 * (imp + 0.25)


def generate_student_dataset(n_samples: int = 1800, random_state: int = 42, label_noise: float = 0.02):
    rng = random.Random(random_state)
    rows = []

    for i in range(n_samples):
        topic = rng.choices(TOPICS, weights=[0.25, 0.25, 0.20, 0.15, 0.15])[0]
        ability = rng.choices(["low", "medium", "high"], weights=[0.30, 0.45, 0.25])[0]

        if ability == "low":
            p_acc = clip(rng.gauss(0.52, 0.12), 0.15, 0.75)
            t_acc = clip(p_acc + rng.gauss(0.0, 0.08), 0.10, 0.80)
            att = int(clip(rng.gauss(2.8, 0.8), 1, 5))
            resp = clip(rng.gauss(24.0, 5.5), 10.0, 45.0)
            comp = clip(rng.betavariate(4, 2), 0.35, 1.0)
            cons = clip(rng.betavariate(3, 3), 0.15, 0.85)
            imp = clip(rng.gauss(-0.02, 0.08), -0.25, 0.20)
            p_mast = rng.choices(["Beginner", "Intermediate"], weights=[0.85, 0.15])[0]
            score = composite_score(p_acc, t_acc, resp, cons, imp)
            t_mast = "Intermediate" if score > 0.62 else "Beginner"

        elif ability == "medium":
            p_acc = clip(rng.gauss(0.72, 0.10), 0.45, 0.90)
            t_acc = clip(p_acc + rng.gauss(0.0, 0.07), 0.35, 0.95)
            att = int(clip(rng.gauss(1.9, 0.6), 1, 4))
            resp = clip(rng.gauss(15.5, 4.0), 7.0, 32.0)
            comp = clip(rng.betavariate(6, 2), 0.50, 1.0)
            cons = clip(rng.betavariate(5, 3), 0.30, 0.95)
            imp = clip(rng.gauss(0.05, 0.07), -0.15, 0.25)
            p_mast = rng.choices(["Beginner", "Intermediate", "Advanced"], weights=[0.20, 0.70, 0.10])[0]
            score = composite_score(p_acc, t_acc, resp, cons, imp)
            t_mast = "Advanced" if score > 0.76 else ("Beginner" if score < 0.52 else "Intermediate")

        else:
            p_acc = clip(rng.gauss(0.88, 0.07), 0.70, 1.0)
            t_acc = clip(p_acc + rng.gauss(0.0, 0.05), 0.65, 1.0)
            att = int(clip(rng.gauss(1.2, 0.4), 1, 2))
            resp = clip(rng.gauss(8.5, 2.5), 3.5, 20.0)
            comp = clip(rng.betavariate(8, 1.5), 0.75, 1.0)
            cons = clip(rng.betavariate(8, 2), 0.60, 1.0)
            imp = clip(rng.gauss(0.09, 0.06), -0.05, 0.30)
            p_mast = rng.choices(["Intermediate", "Advanced"], weights=[0.20, 0.80])[0]
            score = composite_score(p_acc, t_acc, resp, cons, imp)
            t_mast = "Intermediate" if score < 0.68 else "Advanced"

        if rng.random() < label_noise:
            t_mast = rng.choice(MASTERY_LEVELS)

        rows.append({
            "student_id": f"SYN_{i + 1:05d}",
            "data_source": "synthetic",
            "label_source": LABEL_SOURCE,
            "topic": topic,
            "previous_accuracy": round(p_acc, 4),
            "topic_accuracy": round(t_acc, 4),
            "num_attempts": att,
            "avg_response_time": round(resp, 2),
            "completion_rate": round(comp, 4),
            "learning_consistency": round(cons, 4),
            "recent_improvement": round(imp, 4),
            "previous_mastery": p_mast,
            "target_mastery": t_mast,
        })

    return rows


def generate_longitudinal_student_dataset(
    n_students: int = 200,
    sessions_per_student: int = 9,
    random_state: int = 42,
    label_noise: float = 0.02,
    latest_only: bool = False,
):
    """
    Generates chronologically ordered synthetic learner trajectories where
    `previous_accuracy`, `topic_accuracy`, `learning_consistency` (7-day UTC
    calendar days / 7), and `recent_improvement` (chronological window diff) are
    computed using `longitudinal_features.build_session_ml_features` — matching
    production TypeScript `lib/ml-features.ts` operational definitions.

    When `latest_only=True`, each simulated student runs between 3 and
    `sessions_per_student` chronological sessions and emits 1 post-cold-start
    snapshot per unique student ID (zero student overlap across train/val/test).
    """
    rng = random.Random(random_state)
    rows = []
    base_time = datetime(2026, 11, 1, 10, 0, tzinfo=timezone.utc)

    for stu_idx in range(n_students):
        ability = rng.choices(["low", "medium", "high"], weights=[0.30, 0.45, 0.25])[0]
        student_id = f"SYN_LONG_{stu_idx + 1:05d}"
        past_sessions = []
        cursor = base_time + timedelta(hours=rng.randint(0, 12))
        n_steps = rng.randint(3, max(3, sessions_per_student)) if latest_only else sessions_per_student
        # Gradual per-student learning drift so chronological improvement reflects trajectory
        slope = (
            rng.gauss(0.012, 0.008)
            if ability == "high"
            else (rng.gauss(0.006, 0.010) if ability == "medium" else rng.gauss(-0.003, 0.010))
        )
        student_rows = []

        for step in range(n_steps):
            # Advance calendar spacing by ability-conditioned day gaps
            if ability == "high":
                day_gap = rng.choices([0, 1, 2], weights=[0.18, 0.72, 0.10])[0]
                base_p = clip(rng.gauss(0.84 + step * slope, 0.06), 0.65, 1.0)
                resp = clip(rng.gauss(8.5, 2.5), 3.5, 20.0)
                num_attempts = int(clip(rng.gauss(1.2, 0.4), 1, 2))
                total_challenges = 8
                completed_challenges = rng.choices([7, 8], weights=[0.15, 0.85])[0]
            elif ability == "medium":
                day_gap = rng.choices([0, 1, 2, 3], weights=[0.12, 0.48, 0.28, 0.12])[0]
                base_p = clip(rng.gauss(0.69 + step * slope, 0.10), 0.42, 0.92)
                resp = clip(rng.gauss(15.5, 4.0), 7.0, 32.0)
                num_attempts = int(clip(rng.gauss(1.9, 0.6), 1, 4))
                total_challenges = 8
                completed_challenges = rng.choices([5, 6, 7, 8], weights=[0.10, 0.20, 0.30, 0.40])[0]
            else:
                day_gap = rng.choices([1, 2, 3, 4], weights=[0.25, 0.30, 0.25, 0.20])[0]
                base_p = clip(rng.gauss(0.50 + step * slope, 0.12), 0.15, 0.78)
                resp = clip(rng.gauss(24.0, 5.5), 10.0, 45.0)
                num_attempts = int(clip(rng.gauss(2.8, 0.8), 1, 5))
                total_challenges = 8
                completed_challenges = rng.choices([4, 5, 6, 7, 8], weights=[0.15, 0.25, 0.25, 0.20, 0.15])[0]

            cursor = cursor + timedelta(days=day_gap, hours=rng.randint(1, 6))
            topic = rng.choices(TOPICS, weights=[0.25, 0.25, 0.20, 0.15, 0.15])[0]
            attempted_challenges = completed_challenges
            first_try_correct = int(clip(round(base_p * attempted_challenges), 0, attempted_challenges))

            engineered = build_session_ml_features(
                {
                    "userId": student_id,
                    "rawTopicName": topic,
                    "totalChallenges": total_challenges,
                    "attemptedChallenges": attempted_challenges,
                    "lessonCompletedChallenges": completed_challenges,
                    "correctChallenges": first_try_correct,
                    "attempts": num_attempts,
                    "avgResponseTime": resp,
                    "predictionTimestamp": cursor.isoformat().replace("+00:00", "Z"),
                },
                past_sessions,
            )
            payload = engineered["payload"]

            if not payload["is_cold_start"]:
                score = composite_score(
                    payload["previous_accuracy"],
                    payload["topic_accuracy"],
                    payload["avg_response_time"],
                    payload["learning_consistency"],
                    payload["recent_improvement"],
                )
                target_mastery = (
                    "Advanced" if score >= 0.76 else ("Beginner" if score < 0.56 else "Intermediate")
                )
                if rng.random() < label_noise:
                    target_mastery = rng.choice(MASTERY_LEVELS)

                student_rows.append({
                    "student_id": student_id,
                    "data_source": "synthetic_longitudinal",
                    "label_source": "synthetic_longitudinal_formula_of_input_features",
                    "topic": topic,
                    "previous_accuracy": payload["previous_accuracy"],
                    "topic_accuracy": payload["topic_accuracy"],
                    "num_attempts": payload["num_attempts"],
                    "avg_response_time": payload["avg_response_time"],
                    "completion_rate": payload["completion_rate"],
                    "learning_consistency": payload["learning_consistency"],
                    "recent_improvement": payload["recent_improvement"],
                    "previous_mastery": payload["previous_mastery"] or "Beginner",
                    "target_mastery": target_mastery,
                })
                assigned_mastery = target_mastery
            else:
                assigned_mastery = (
                    "Advanced" if base_p >= 0.85 else ("Beginner" if base_p < 0.60 else "Intermediate")
                )

            past_sessions.append({
                "topic": topic,
                "accuracy": engineered["accuracyPct"],
                "avgResponseTime": round(resp, 2),
                "totalChallenges": total_challenges,
                "correctChallenges": first_try_correct,
                "firstTryCorrectCount": first_try_correct,
                "attemptedChallengesCount": attempted_challenges,
                "predictedMastery": assigned_mastery,
                "completedAt": cursor.isoformat().replace("+00:00", "Z"),
            })

        if latest_only:
            if student_rows:
                rows.append(student_rows[-1])
        else:
            rows.extend(student_rows)

    return rows


def save_longitudinal_dataset(
    output_path: str = None,
    n_students: int = 1800,
    max_sessions_per_student: int = 10,
    random_state: int = 42,
):
    if output_path is None:
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        output_path = os.path.join(base_dir, "data", "student_performance_longitudinal_v1.2.csv")
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    rows = generate_longitudinal_student_dataset(
        n_students=n_students,
        sessions_per_student=max_sessions_per_student,
        random_state=random_state,
        latest_only=True,
    )
    with open(output_path, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDNAMES)
        writer.writeheader()
        writer.writerows(rows)
    print(f"[OK] SYNTHETIC LONGITUDINAL dataset generated ({len(rows)} rows, seed={random_state}): {output_path}")
    return output_path


def save_dataset(output_path: str = None, n_samples: int = 1800, random_state: int = 42):
    if output_path is None:
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        output_path = os.path.join(base_dir, "data", "student_performance.csv")
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    rows = generate_student_dataset(n_samples=n_samples, random_state=random_state)
    with open(output_path, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDNAMES)
        writer.writeheader()
        writer.writerows(rows)
    print(f"[OK] SYNTHETIC dataset generated ({len(rows)} rows, seed={random_state}): {output_path}")
    return output_path


if __name__ == "__main__":
    save_dataset()
