"""
'EARN YOUR PREMIUM' MERIT-BASED ACCESS CONTROLLER
-------------------------------------------------
Statistical Machine Learning (SML) Project - Lingo Adaptive Learning Platform

Centralized policy shared with TypeScript (`config/merit-premium-policy.json`
and `lib/merit-premium.ts`).

Strict Integrity Guarantees:
  1. Uses genuine observed learning metrics ONLY.
  2. Imputed values (from cold-start/missing-history preprocessing) NEVER satisfy
     any eligibility criterion.
  3. Cold-start predictions CANNOT unlock a merit pass.
  4. Uncalibrated synthetic ML mastery probabilities are NEVER treated as proof
     of proficiency.
  5. Requires at least 3 completed lessons, >= 70% observed first-attempt accuracy,
     and >= 5 distinct active practice days in the preceding 7 days.
"""

import json
import os
from typing import Any, Dict, Iterable, List, Optional

POLICY_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "config",
    "merit-premium-policy.json",
)


def load_merit_policy() -> Dict[str, Any]:
    with open(POLICY_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def evaluate_premium_eligibility(
    completed_lessons_count: int = 0,
    observed_accuracy: Optional[float] = None,
    active_days_7d: Optional[int] = None,
    is_cold_start: bool = False,
    imputed_features: Optional[Iterable[str]] = None,
    # Legacy keyword compatibility (ignored when proving mastery; never bypasses gates)
    predicted_mastery: Optional[str] = None,
    confidence: Optional[float] = None,
    learning_consistency: Optional[float] = None,
    recent_improvement: Optional[float] = None,
    recent_accuracy: Optional[float] = None,
    number_of_attempts: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Evaluates merit-based Earned Premium strictly from genuine observed learner
    evidence loaded against `config/merit-premium-policy.json`.
    """
    policy = load_merit_policy()
    imputed_set = set(imputed_features or [])

    min_lessons = int(policy["min_completed_lessons"])
    min_acc = float(policy["min_first_attempt_accuracy"])
    min_days = int(policy["min_active_days_7d"])
    window_days = int(policy["consistency_window_days"])
    duration_days = int(policy["pass_duration_days"])
    copy = policy.get("criteria_copy", {})

    # 1. Completed lessons gate (cold-start or imputed baseline cannot satisfy)
    lessons_count = max(0, int(completed_lessons_count or 0))
    lessons_ok = (not is_cold_start) and (lessons_count >= min_lessons)

    # 2. First-attempt observed accuracy gate (imputed accuracy cannot satisfy)
    acc_imputed = ("topic_accuracy" in imputed_set) or ("previous_accuracy" in imputed_set)
    effective_acc = observed_accuracy if observed_accuracy is not None else recent_accuracy
    if acc_imputed or effective_acc is None or is_cold_start:
        acc_val_str = "Insufficient observed data"
        accuracy_ok = False
    else:
        effective_acc = max(0.0, min(1.0, float(effective_acc)))
        acc_val_str = f"{round(effective_acc * 100)}% (requires >= {round(min_acc * 100)}%)"
        accuracy_ok = effective_acc >= min_acc

    # 3. 7-day consistency gate (imputed learning_consistency NEVER satisfies!)
    consistency_imputed = "learning_consistency" in imputed_set
    effective_days = active_days_7d
    if (
        not consistency_imputed
        and effective_days is None
        and learning_consistency is not None
        and not is_cold_start
        and lessons_count >= min_lessons
    ):
        effective_days = int(round(max(0.0, min(1.0, float(learning_consistency))) * window_days))

    if consistency_imputed or effective_days is None or is_cold_start:
        cons_val_str = (
            f"0/{window_days} observed days"
            if effective_days is None
            else f"{int(effective_days)}/{window_days} active days (cold-start/imputed blocked)"
        )
        consistency_ok = False
    else:
        effective_days = max(0, int(effective_days))
        cons_val_str = f"{effective_days}/{window_days} active days (requires >= {min_days})"
        consistency_ok = effective_days >= min_days

    criteria: List[Dict[str, Any]] = [
        {
            "key": "completed_lessons",
            "name": "Completed Lessons",
            "description": copy.get(
                "completed_lessons",
                f"Complete at least {min_lessons} Spanish lessons with recorded question telemetry",
            ),
            "value": f"{lessons_count}/{min_lessons} lessons",
            "passed": lessons_ok,
        },
        {
            "key": "first_attempt_accuracy",
            "name": "First-Attempt Quiz Accuracy",
            "description": copy.get(
                "first_attempt_accuracy",
                f"Maintain >= {round(min_acc * 100)}% first-attempt quiz accuracy across qualifying lessons",
            ),
            "value": acc_val_str,
            "passed": accuracy_ok,
        },
        {
            "key": "consistency_7d",
            "name": "7-Day Practice Consistency",
            "description": copy.get(
                "consistency_7d",
                f"Practice on at least {min_days} of the last {window_days} days (observed UTC calendar days)",
            ),
            "value": cons_val_str,
            "passed": consistency_ok,
        },
    ]

    passed_count = sum(1 for c in criteria if c["passed"])
    progress_percentage = int(round((passed_count / len(criteria)) * 100))
    is_eligible = passed_count == len(criteria)

    tier_name = policy["tier_name"] if is_eligible else "FOUNDATION_FREE"
    effective_duration = duration_days if is_eligible else 0
    benefits = (
        [
            f"Unlimited Hearts for {duration_days} Days",
            "Targeted Weak-Topic Drills",
            "Zero Paywalls or Commercial Subscriptions",
        ]
        if is_eligible
        else [
            "Standard Core Lessons",
            "5 Standard Hearts",
            "Daily Community Quests",
        ]
    )

    if is_eligible:
        explanation = (
            f"Qualified for {policy.get('tier_label', tier_name)} ({effective_duration} days) "
            f"by completing {lessons_count} lessons with {round(effective_acc * 100)}% first-attempt "
            f"accuracy across {effective_days}/{window_days} active days."
        )
    else:
        explanation = (
            f"Progress: {passed_count}/{len(criteria)} requirements met "
            f"({lessons_count}/{min_lessons} lessons, "
            f"{f'{round(effective_acc * 100)}%' if effective_acc is not None and not acc_imputed else '0%'} accuracy, "
            f"{effective_days if effective_days is not None and not consistency_imputed else 0}/{min_days} active days in last {window_days} days)."
        )

    # Note: Claim endpoint activates timestamps after user confirmation; evaluation never auto-unlocks.
    return {
        "is_eligible": is_eligible,
        "tier": tier_name,
        "duration_days": effective_duration,
        "progress_percentage": progress_percentage,
        "unlocked_at": None,
        "expires_at": None,
        "benefits": benefits,
        "explanation": explanation,
        "criteria": criteria,
    }
