"""
RULE-BASED ADAPTIVE LEARNING RECOMMENDATION ENGINE
--------------------------------------------------
Subject: BTech CSE 2nd Year - Statistical Machine Learning Lab
Project: Lingo - Adaptive Foreign Language Learning Platform (Spanish)

IMPORTANT ARCHITECTURAL DISTINCTION:
This module is deterministic RULE-BASED APPLICATION LOGIC — NOT a separate
trained machine learning model. It uses strictly OBSERVED learner telemetry
and never consumes imputed training medians as student performance.

Notice: Until compatible longitudinal or independent real-student assessment data
exists, experimental synthetic ML mastery estimates do NOT automatically adjust
quiz difficulty up or down without genuine observed performance evidence.
"""

from typing import Dict, Any, Optional

DIFFICULTY_LEVELS = {
    "Beginner": "FOUNDATION (Bite-sized vocabulary & guided multiple choice)",
    "Intermediate": "STANDARD (Mixed translation, verb forms, sentence building)",
    "Advanced": "STANDARD (Continued curriculum progression; experimental mastery not auto-scaled)",
}


def generate_recommendations(
    predicted_mastery: str,
    confidence: float,
    current_topic: str,
    topic_history: Optional[Dict[str, float]] = None,
    recent_accuracy: Optional[float] = None,
    avg_response_time: Optional[float] = None,
    cluster_name: Optional[str] = None,
    is_cold_start: bool = False,
    completed_sessions_count: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Deterministic rule-based policy mapping strictly observed learner history
    and provisional ML context into personalized next-action recommendations.
    Never treats imputed medians as observed learner accuracy.
    """
    clean_topic_history: Dict[str, float] = {}
    if isinstance(topic_history, dict):
        for k, v in topic_history.items():
            if v is not None:
                clean_topic_history[str(k)] = max(0.0, min(1.0, float(v)))

    obs_acc: Optional[float] = (
        max(0.0, min(1.0, float(recent_accuracy)))
        if recent_accuracy is not None
        else clean_topic_history.get(current_topic)
    )

    if not clean_topic_history and obs_acc is not None:
        clean_topic_history = {current_topic: obs_acc}

    if clean_topic_history:
        sorted_topics = sorted(clean_topic_history.items(), key=lambda item: item[1])
        weakest_topic = sorted_topics[0][0]
        weakest_score = round(float(sorted_topics[0][1]), 4)
        strongest_topic = sorted_topics[-1][0]
        strongest_score = round(float(sorted_topics[-1][1]), 4)
    else:
        weakest_topic = current_topic
        weakest_score = 0.0
        strongest_topic = current_topic
        strongest_score = 0.0

    # Neutral continue-learning pathway whenever evidence is insufficient
    insufficient_evidence = (
        is_cold_start
        or obs_acc is None
        or (completed_sessions_count is not None and completed_sessions_count < 3)
    )

    if insufficient_evidence:
        acc_clause = (
            f"Recorded {obs_acc * 100:.0f}% observed accuracy in '{current_topic}'"
            if obs_acc is not None
            else f"Completed activity in '{current_topic}'"
        )
        cold_context = (
            "first completed session"
            if is_cold_start or completed_sessions_count == 1
            else f"{completed_sessions_count} completed sessions so far"
        )
        rationale = (
            f"Rule-based policy based on your {cold_context}: {acc_clause}. "
            f"Because at least 3 completed sessions are needed for multi-session trend analysis, "
            f"continue practicing Spanish lessons at standard difficulty."
        )
        return {
            "engine_type": "rule_based_application_logic",
            "is_ml_model": False,
            "predicted_mastery": predicted_mastery,
            "cluster_name": None,
            "recommended_action": "CONTINUE_LEARNING",
            "recommended_difficulty": "STANDARD (Continue regular curriculum lessons)",
            "difficulty_adjustment": "Unchanged (Complete 3+ sessions before adaptive difficulty changes)",
            "next_suggested_lesson": f"{current_topic} - Continue Next Lesson",
            "rationale": rationale,
            "strongest_topic": {"topic": strongest_topic, "accuracy": round(strongest_score, 2)},
            "weakest_topic": {"topic": weakest_topic, "accuracy": round(weakest_score, 2)},
            "personalized_path": [
                {"step": 1, "type": "Continue", "title": f"Continue {current_topic} Core Lessons", "duration_min": 5},
                {"step": 2, "type": "Variety", "title": "Attempt a New Spanish Curriculum Topic", "duration_min": 5},
                {"step": 3, "type": "Milestone", "title": "Reach 3 Completed Sessions for Deeper Insights", "duration_min": 5},
            ],
        }

    # Sufficient multi-session observed evidence (>= 3 sessions, observed accuracy available)
    if obs_acc < 0.70 or weakest_score < 0.70:
        recommended_action = "FOUNDATION_REVISION"
        rationale = (
            f"Rule-based policy grounded in {obs_acc * 100:.0f}% observed accuracy across "
            f"{completed_sessions_count or 'your recent'} sessions. "
            f"'{weakest_topic}' currently shows {weakest_score * 100:.0f}% observed accuracy, so "
            f"focused review is recommended before advancing (experimental ML estimate: {predicted_mastery})."
        )
        recommended_path = [
            {"step": 1, "type": "Review", "title": f"Review Core Vocabulary: {weakest_topic}", "duration_min": 3},
            {"step": 2, "type": "Practice", "title": "Guided Spanish Translation Reinforcement", "duration_min": 5},
            {"step": 3, "type": "Quiz", "title": f"Retake {weakest_topic} Check", "duration_min": 4},
        ]
        next_suggested_lesson = f"{weakest_topic} - Essential Review"
        adaptive_difficulty = DIFFICULTY_LEVELS["Beginner"]
        difficulty_adjustment = "Focused Review Pace (Grounded in observed topic accuracy < 70%)"

    elif len(clean_topic_history) > 1 and (strongest_score - weakest_score) >= 0.15:
        recommended_action = "TARGETED_PRACTICE"
        rationale = (
            f"Rule-based policy grounded in {obs_acc * 100:.0f}% observed recent accuracy. "
            f"Prioritize '{weakest_topic}' ({weakest_score * 100:.0f}% observed) to balance your "
            f"stronger performance in '{strongest_topic}' ({strongest_score * 100:.0f}% observed)."
        )
        recommended_path = [
            {"step": 1, "type": "Practice", "title": f"Targeted Drill: {weakest_topic}", "duration_min": 5},
            {"step": 2, "type": "Challenge", "title": f"Mixed Practice: {current_topic}", "duration_min": 6},
            {"step": 3, "type": "Milestone", "title": "Unit Mastery Checkpoint", "duration_min": 5},
        ]
        next_suggested_lesson = f"{weakest_topic} - Targeted Practice"
        adaptive_difficulty = DIFFICULTY_LEVELS["Intermediate"]
        difficulty_adjustment = "Standard Balanced Pace (No automatic experimental difficulty jump)"

    else:
        recommended_action = "STEADY_PROGRESSION"
        speed_note = (
            f" with {avg_response_time:.1f}s observed avg response time"
            if avg_response_time is not None
            else ""
        )
        rationale = (
            f"Rule-based policy grounded in {obs_acc * 100:.0f}% observed accuracy{speed_note}. "
            f"Performance across '{weakest_topic}' ({weakest_score * 100:.0f}%) supports steady progression "
            f"to the next curriculum lesson (experimental ML estimate: {predicted_mastery})."
        )
        recommended_path = [
            {"step": 1, "type": "Continue", "title": f"Advance Next Lesson in {current_topic}", "duration_min": 5},
            {"step": 2, "type": "Variety", "title": "Explore Remaining Spanish Units", "duration_min": 6},
            {"step": 3, "type": "Review", "title": "Cumulative Recall Check", "duration_min": 4},
        ]
        next_suggested_lesson = f"{current_topic} - Next Lesson"
        adaptive_difficulty = DIFFICULTY_LEVELS["Standard"] if "Standard" in DIFFICULTY_LEVELS else DIFFICULTY_LEVELS["Intermediate"]
        difficulty_adjustment = "Standard Curriculum Pace (Synthetic ML does not auto-scale quiz difficulty)"

    return {
        "engine_type": "rule_based_application_logic",
        "is_ml_model": False,
        "predicted_mastery": predicted_mastery,
        "cluster_name": cluster_name,
        "recommended_action": recommended_action,
        "recommended_difficulty": adaptive_difficulty,
        "difficulty_adjustment": difficulty_adjustment,
        "next_suggested_lesson": next_suggested_lesson,
        "rationale": rationale,
        "strongest_topic": {"topic": strongest_topic, "accuracy": round(strongest_score, 2)},
        "weakest_topic": {"topic": weakest_topic, "accuracy": round(weakest_score, 2)},
        "personalized_path": recommended_path,
    }
