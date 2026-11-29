"""
CANONICAL LONGITUDINAL LEARNER FEATURE CALCULATOR (PYTHON PARITY MIRROR)
------------------------------------------------------------------------
Mirrors `lib/ml-features.ts` using identical operational definitions for:
  - session first-attempt accuracy
  - session question coverage vs lesson completion
  - previous_accuracy (< prediction_timestamp)
  - topic_accuracy & topic_history
  - 7-day UTC calendar learning_consistency
  - recent_improvement chronological window difference
  - previous_mastery
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def _clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


def _to_timestamp_ms(value: Any) -> int:
    if isinstance(value, (int, float)):
        return int(round(value))
    text = str(value).strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(round(dt.timestamp() * 1000))


def _utc_day_str(ts_ms: int) -> str:
    return datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d")


def _js_round(val: float) -> int:
    """Half-up rounding matching JavaScript Math.round for non-negative values."""
    return int(val + 0.5) if val >= 0 else int(val - 0.5)


def normalize_spanish_topic(raw_title: Optional[str]) -> str:
    trimmed = (raw_title or "").strip()
    if not trimmed:
        return "Spanish Basics"
    lower = trimmed.lower()
    if lower == "unit 1" or "basic" in lower:
        return "Spanish Basics"
    if lower == "unit 2" or "grammar" in lower or "verb" in lower:
        return "Grammar & Verbs"
    if lower == "unit 3" or "food" in lower or "dining" in lower:
        return "Food & Dining"
    if lower == "unit 4" or "travel" in lower or "place" in lower:
        return "Travel & Places"
    if lower == "unit 5" or "number" in lower or "time" in lower:
        return "Numbers & Time"
    return trimmed


def count_distinct_utc_days_in_window(
    sessions: List[Dict[str, Any]], end_exclusive_ms: int, window_days: int = 7
) -> int:
    if not sessions or window_days <= 0:
        return 0
    window_ms = window_days * 24 * 60 * 60 * 1000
    window_start = end_exclusive_ms - window_ms
    active_days = set()
    for s in sessions:
        t = _to_timestamp_ms(s["completedAt"])
        if window_start <= t < end_exclusive_ms:
            active_days.add(_utc_day_str(t))
    return len(active_days)


def compute_seven_day_consistency(
    eligible_past_sessions: List[Dict[str, Any]], prediction_ms: int
) -> Optional[float]:
    if not eligible_past_sessions:
        return None
    days = count_distinct_utc_days_in_window(eligible_past_sessions, prediction_ms, 7)
    return round(_clamp(days / 7.0, 0.0, 1.0), 4)


def aggregate_question_attempts(
    question_attempts: List[Dict[str, Any]], total_challenges: int
) -> Dict[str, Any]:
    unique_attempted = set()
    first_try_incorrect = set()
    completed_correct = set()
    total_correct = 0
    total_attempts = 0
    hints_total = 0
    valid_ms: List[float] = []

    for att in question_attempts:
        cid = int(att["challengeId"])
        unique_attempted.add(cid)
        total_attempts += 1
        hints_total += max(0, int(round(att.get("hintsUsed") or 0)))

        if att.get("isCorrect"):
            total_correct += 1
            completed_correct.add(cid)
        else:
            first_try_incorrect.add(cid)

        rt = att.get("responseTimeMs")
        if isinstance(rt, (int, float)) and 0 < rt <= 300_000:
            valid_ms.append(float(rt))

    avg_ms = round(sum(valid_ms) / len(valid_ms)) if valid_ms else None
    unique_cnt = len(unique_attempted)
    total_q = max(int(total_challenges), unique_cnt)
    first_try_correct = sum(
        1 for cid in unique_attempted if cid in completed_correct and cid not in first_try_incorrect
    )

    session_acc_rate = _clamp(first_try_correct / unique_cnt, 0.0, 1.0) if unique_cnt > 0 else 0.0
    session_cov_rate = _clamp(unique_cnt / total_q, 0.0, 1.0) if total_q > 0 else 0.0
    comp_rate = _clamp(len(completed_correct) / total_q, 0.0, 1.0) if total_q > 0 else 0.0
    incorrect_retries = max(0, total_attempts - total_correct)
    num_attempts = max(1, 1 + incorrect_retries)

    return {
        "totalQuestions": total_q,
        "uniqueAttemptedCount": unique_cnt,
        "attemptedCount": total_attempts,
        "correctAnswersCount": total_correct,
        "firstTryCorrectCount": first_try_correct,
        "completedChallengesCount": len(completed_correct),
        "sessionAccuracyRate": session_acc_rate,
        "sessionCoverageRate": session_cov_rate,
        "completionRate": comp_rate,
        "avgResponseTimeMs": avg_ms,
        "avgResponseTimeSec": round(avg_ms / 1000.0, 2) if avg_ms is not None else None,
        "numAttempts": num_attempts,
        "hintsUsedTotal": hints_total,
    }


def _extract_past_topic_counts(s: Dict[str, Any]) -> Optional[Dict[str, int]]:
    ft = s.get("firstTryCorrectCount")
    ac = s.get("attemptedChallengesCount")
    if isinstance(ft, int) and isinstance(ac, int) and ac > 0:
        return {"correct": max(0, min(ft, ac)), "attempted": ac}
    tot = s.get("totalChallenges")
    corr = s.get("correctChallenges")
    if (
        isinstance(tot, int)
        and tot > 0
        and isinstance(corr, int)
        and 0 <= corr <= tot
        and _js_round((corr / tot) * 100) == _js_round(float(s["accuracy"]))
    ):
        return {"correct": corr, "attempted": tot}
    return None


def build_session_ml_features(
    current: Dict[str, Any], past_sessions: List[Dict[str, Any]]
) -> Dict[str, Any]:
    pred_ts = current.get("predictionTimestamp")
    prediction_ms = _to_timestamp_ms(pred_ts) if pred_ts else int(datetime.now(timezone.utc).timestamp() * 1000)
    prediction_iso = datetime.fromtimestamp(prediction_ms / 1000.0, tz=timezone.utc).isoformat().replace("+00:00", "Z")

    eligible_past = sorted(
        [s for s in past_sessions if _to_timestamp_ms(s["completedAt"]) < prediction_ms],
        key=lambda s: _to_timestamp_ms(s["completedAt"]),
        reverse=True,
    )

    topic = normalize_spanish_topic(current.get("rawTopicName"))
    lesson_total = max(0, int(round(current.get("totalChallenges", 0))))
    q_attempts = current.get("questionAttempts") or []
    avg_ms = None
    avg_sec = None
    num_attempts = max(1, int(round(current.get("attempts") or 1)))
    hints_total = 0

    if q_attempts:
        agg = aggregate_question_attempts(q_attempts, lesson_total)
        session_attempted = agg["uniqueAttemptedCount"]
        session_first_try_correct = agg["firstTryCorrectCount"]
        current_acc = agg["sessionAccuracyRate"]
        accuracy_pct = _js_round(current_acc * 100)
        session_cov_rate = round(agg["sessionCoverageRate"], 4)
        if isinstance(current.get("lessonCompletedChallenges"), (int, float)) and lesson_total > 0:
            lesson_completed = int(_clamp(round(current["lessonCompletedChallenges"]), 0, lesson_total))
            lesson_comp_rate = round(_clamp(lesson_completed / lesson_total, 0.0, 1.0), 4)
        else:
            lesson_completed = agg["completedChallengesCount"]
            lesson_comp_rate = round(agg["completionRate"], 4)
        avg_ms = agg["avgResponseTimeMs"]
        avg_sec = agg["avgResponseTimeSec"]
        num_attempts = agg["numAttempts"]
        hints_total = agg["hintsUsedTotal"]
    else:
        raw_att = current.get("attemptedChallenges")
        session_attempted = int(round(raw_att)) if isinstance(raw_att, (int, float)) and raw_att > 0 else lesson_total
        session_first_try_correct = int(_clamp(round(current.get("correctChallenges") or 0), 0, session_attempted))
        current_acc = _clamp(session_first_try_correct / session_attempted, 0.0, 1.0) if session_attempted > 0 else 0.0
        accuracy_pct = _js_round(current_acc * 100)
        session_cov_rate = round(_clamp(session_attempted / lesson_total, 0.0, 1.0), 4) if lesson_total > 0 else 1.0
        if isinstance(current.get("lessonCompletedChallenges"), (int, float)) and lesson_total > 0:
            lesson_completed = int(_clamp(round(current["lessonCompletedChallenges"]), 0, lesson_total))
            lesson_comp_rate = round(_clamp(lesson_completed / lesson_total, 0.0, 1.0), 4)
        else:
            lesson_completed = session_first_try_correct
            lesson_comp_rate = session_cov_rate
        raw_rt = current.get("avgResponseTime")
        if isinstance(raw_rt, (int, float)) and raw_rt > 0:
            avg_sec = round(float(raw_rt), 2)
            avg_ms = round(float(raw_rt) * 1000)

    is_cold_start = len(eligible_past) == 0
    previous_accuracy = None
    learning_consistency = None
    recent_improvement = None
    previous_mastery = None
    topic_accuracy = round(_clamp(current_acc, 0.0, 1.0), 4) if session_attempted > 0 else None
    topic_history: Dict[str, float] = {}

    if not is_cold_start:
        previous_accuracy = round(
            _clamp(sum(s["accuracy"] for s in eligible_past) / (len(eligible_past) * 100.0), 0.0, 1.0),
            4,
        )
        same_topic = [s for s in eligible_past if normalize_spanish_topic(s["topic"]) == topic]
        if same_topic and session_attempted > 0:
            extracted = [_extract_past_topic_counts(s) for s in same_topic]
            if all(item is not None for item in extracted):
                past_corr = sum(item["correct"] for item in extracted if item is not None)
                past_att = sum(item["attempted"] for item in extracted if item is not None)
                topic_accuracy = round(
                    _clamp((past_corr + session_first_try_correct) / (past_att + session_attempted), 0.0, 1.0),
                    4,
                )
            else:
                sum_acc = sum(s["accuracy"] for s in same_topic) + accuracy_pct
                topic_accuracy = round(_clamp(sum_acc / ((len(same_topic) + 1) * 100.0), 0.0, 1.0), 4)

        learning_consistency = compute_seven_day_consistency(eligible_past, prediction_ms)

        if len(eligible_past) >= 2:
            recent_window = [current_acc] + [s["accuracy"] / 100.0 for s in eligible_past[:2]]
            earlier_window = [s["accuracy"] / 100.0 for s in eligible_past[2:8]]
            comp_pool = earlier_window if earlier_window else [s["accuracy"] / 100.0 for s in eligible_past[1:]]
            recent_improvement = round(
                _clamp((sum(recent_window) / len(recent_window)) - (sum(comp_pool) / len(comp_pool)), -1.0, 1.0),
                4,
            )
        else:
            recent_improvement = round(_clamp(current_acc - eligible_past[0]["accuracy"] / 100.0, -1.0, 1.0), 4)

        for s in eligible_past:
            pm = s.get("predictedMastery")
            if pm in ("Beginner", "Intermediate", "Advanced"):
                previous_mastery = pm
                break

        buckets: Dict[str, Dict[str, float]] = {}
        for s in eligible_past:
            t = normalize_spanish_topic(s["topic"])
            if t not in buckets:
                buckets[t] = {"sum": 0.0, "count": 0}
            buckets[t]["sum"] += s["accuracy"]
            buckets[t]["count"] += 1
        for t, b in buckets.items():
            if t != topic:
                topic_history[t] = round(_clamp(b["sum"] / (b["count"] * 100.0), 0.0, 1.0), 4)
        if topic_accuracy is not None:
            topic_history[topic] = topic_accuracy
    elif topic_accuracy is not None:
        topic_history[topic] = topic_accuracy

    return {
        "accuracyPct": accuracy_pct,
        "lessonCompletionPct": _js_round(lesson_comp_rate * 100),
        "sessionCoveragePct": _js_round(session_cov_rate * 100),
        "sessionFirstTryCorrect": session_first_try_correct,
        "sessionAttemptedChallenges": session_attempted,
        "lessonCompletedChallenges": lesson_completed,
        "avgResponseTimeMs": avg_ms,
        "hintsUsedTotal": hints_total,
        "payload": {
            "student_id": current["userId"],
            "previous_accuracy": previous_accuracy,
            "topic_accuracy": topic_accuracy,
            "num_attempts": num_attempts,
            "avg_response_time": avg_sec,
            "completion_rate": lesson_comp_rate,
            "learning_consistency": learning_consistency,
            "recent_improvement": recent_improvement,
            "topic": topic,
            "previous_mastery": previous_mastery,
            "is_cold_start": is_cold_start,
            "prediction_timestamp": prediction_iso,
            "topic_history": topic_history,
        },
    }
