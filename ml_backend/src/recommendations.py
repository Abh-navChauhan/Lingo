"""
RULE-BASED ADAPTIVE LEARNING RECOMMENDATION ENGINE
--------------------------------------------------
Subject: BTech CSE 2nd Year - Statistical Machine Learning Lab
Project: Lingo - Adaptive Foreign Language Learning Platform (Spanish)

IMPORTANT ARCHITECTURAL DISTINCTION:
This module is deterministic RULE-BASED APPLICATION LOGIC — NOT a separate
trained machine learning model. It consumes:
  1. Real-time ML mastery predictions (Multinomial Logistic Regression)
  2. Real-time learner behavioral cluster (K-Means)
  3. Actual student topic performance history from PostgreSQL
and translates them into concrete, explainable Spanish study actions.
"""

from typing import Dict, Any, Optional

DIFFICULTY_LEVELS = {
    "Beginner": "FOUNDATION (Bite-sized vocabulary & guided multiple choice)",
    "Intermediate": "STANDARD (Mixed translation, verb forms, sentence building)",
    "Advanced": "MASTERY (Complex Spanish syntax & rapid-fire challenge)",
}


def generate_recommendations(
    predicted_mastery: str,
    confidence: float,
    current_topic: str,
    topic_history: Optional[Dict[str, float]] = None,
    recent_accuracy: float = 0.0,
    avg_response_time: float = 15.0,
    cluster_name: Optional[str] = None,
    is_cold_start: bool = False,
) -> Dict[str, Any]:
    """
    Deterministic rule-based policy mapping ML outputs and observed learner
    history into personalized next-action recommendations.
    """
    if not topic_history:
        topic_history = {current_topic: recent_accuracy}

    sorted_topics = sorted(topic_history.items(), key=lambda item: item[1])
    weakest_topic = sorted_topics[0][0]
    weakest_score = round(float(sorted_topics[0][1]), 2)
    strongest_topic = sorted_topics[-1][0]
    strongest_score = round(float(sorted_topics[-1][1]), 2)

    adaptive_difficulty = DIFFICULTY_LEVELS.get(predicted_mastery, DIFFICULTY_LEVELS["Intermediate"])
    cluster_note = f" (K-Means segment: {cluster_name})" if cluster_name else ""
    cold_start_note = (
        " Note: Based on your first completed session — recommendations will refine as you complete more Spanish topics."
        if is_cold_start
        else ""
    )

    if predicted_mastery == "Beginner" or recent_accuracy < 0.65:
        recommended_action = "FOUNDATION_REVISION"
        rationale = (
            f"Rule-based policy triggered by '{predicted_mastery}' ML prediction{cluster_note} "
            f"and {weakest_score * 100:.0f}% accuracy in '{weakest_topic}'. "
            f"Prioritizing structured review with untimed vocabulary reinforcement before advancing."
            f"{cold_start_note}"
        )
        recommended_path = [
            {"step": 1, "type": "Review", "title": f"Review Core Vocabulary: {weakest_topic}", "duration_min": 3},
            {"step": 2, "type": "Practice", "title": "Guided Spanish Audio & Visual Matching", "duration_min": 5},
            {"step": 3, "type": "Quiz", "title": "Confidence Check (Untimed)", "duration_min": 4},
        ]
        next_suggested_lesson = f"{weakest_topic} - Essential Review"
        difficulty_adjustment = "Reduced by 25% (Emphasis on retention)"

    elif predicted_mastery == "Intermediate":
        recommended_action = "TARGETED_PRACTICE"
        rationale = (
            f"Rule-based policy triggered by '{predicted_mastery}' ML prediction{cluster_note} "
            f"({recent_accuracy * 100:.0f}% recent accuracy). "
            f"Reinforce '{weakest_topic}' ({weakest_score * 100:.0f}%) while building momentum in '{strongest_topic}'."
            f"{cold_start_note}"
        )
        recommended_path = [
            {"step": 1, "type": "Practice", "title": f"Targeted Drill: {weakest_topic}", "duration_min": 5},
            {"step": 2, "type": "Challenge", "title": f"Mixed Translation Practice: {current_topic}", "duration_min": 6},
            {"step": 3, "type": "Milestone", "title": "Unit Mastery Checkpoint", "duration_min": 5},
        ]
        next_suggested_lesson = f"{weakest_topic} - Targeted Practice"
        difficulty_adjustment = "Standard Dynamic Balancing"

    else:  # Advanced
        recommended_action = "ACCELERATED_CHALLENGE"
        rationale = (
            f"Rule-based policy triggered by '{predicted_mastery}' ML prediction "
            f"({confidence * 100:.0f}% confidence){cluster_note} with {avg_response_time:.1f}s avg response time. "
            f"Unlocking accelerated Spanish syntax challenges and fluency drills."
            f"{cold_start_note}"
        )
        recommended_path = [
            {"step": 1, "type": "Mastery", "title": f"Speed Challenge: {strongest_topic}", "duration_min": 4},
            {"step": 2, "type": "Advanced", "title": "Spanish Sentences & Grammar Fluency", "duration_min": 7},
            {"step": 3, "type": "Honor", "title": "Legendary Mastery Trial", "duration_min": 6},
        ]
        next_suggested_lesson = f"{current_topic} - Legendary Challenge"
        difficulty_adjustment = "Increased by 30% (Speed & Syntax depth)"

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
        "strongest_topic": {"topic": strongest_topic, "accuracy": strongest_score},
        "weakest_topic": {"topic": weakest_topic, "accuracy": weakest_score},
        "personalized_path": recommended_path,
    }
