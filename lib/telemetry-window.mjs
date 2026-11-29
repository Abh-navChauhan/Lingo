export function normalizeSpanishTopic(rawTitle) {
  const trimmed = (rawTitle || "").trim();
  if (!trimmed) return "Spanish Basics";
  const lower = trimmed.toLowerCase();
  if (lower === "unit 1" || lower.includes("basic")) return "Spanish Basics";
  if (lower === "unit 2" || lower.includes("grammar") || lower.includes("verb")) {
    return "Grammar & Verbs";
  }
  if (lower === "unit 3" || lower.includes("food") || lower.includes("dining")) {
    return "Food & Dining";
  }
  if (lower === "unit 4" || lower.includes("travel") || lower.includes("place")) {
    return "Travel & Places";
  }
  if (lower === "unit 5" || lower.includes("number") || lower.includes("time")) {
    return "Numbers & Time";
  }
  return trimmed;
}

/**
 * Shared UTC calendar-window helper used by both `lib/ml-features.ts` and
 * `lib/merit-premium.ts`. Stored as `.mjs` so both Next.js and native `node --test`
 * resolve it cleanly without path-alias loaders.
 */
export function countDistinctUtcDaysInWindow(
  sessions,
  endExclusiveMs,
  windowDays = 7
) {
  if (!Array.isArray(sessions) || sessions.length === 0 || windowDays <= 0) {
    return 0;
  }
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const windowStart = endExclusiveMs - windowMs;
  const activeDays = new Set();

  for (const s of sessions) {
    const t =
      s.completedAt instanceof Date
        ? s.completedAt.getTime()
        : new Date(s.completedAt).getTime();
    if (Number.isFinite(t) && t >= windowStart && t < endExclusiveMs) {
      activeDays.add(new Date(t).toISOString().slice(0, 10));
    }
  }
  return activeDays.size;
}
