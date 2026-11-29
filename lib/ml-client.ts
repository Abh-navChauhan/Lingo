/**
 * SERVER-SIDE CLIENT FOR THE PYTHON SML MICROSERVICE
 * --------------------------------------------------
 * Connects Next.js server actions and API routes to the handwritten Python
 * SML backend. Never fabricates fake ML predictions when the backend is down.
 */

const ML_API_BASE = process.env.ML_API_URL || "http://127.0.0.1:8000";

export interface ModelPredictionDetail {
  predicted_mastery: "Beginner" | "Intermediate" | "Advanced";
  confidence: number;
  probabilities: Record<string, number>;
}

export interface FeatureContribution {
  feature: string;
  weight: number;
  scaled_value: number;
  contribution: number;
}

export interface MLPredictionResponse extends ModelPredictionDetail {
  model_used: string;
  cluster_id: number;
  cluster_name: string;
  cluster_description: string;
  feature_contributions: FeatureContribution[];
  is_cold_start: boolean;
  model_comparison?: Record<string, ModelPredictionDetail>;
}

export interface RuleBasedRecommendation {
  engine_type: "rule_based_application_logic";
  is_ml_model: false;
  predicted_mastery: string;
  cluster_name?: string | null;
  recommended_action: string;
  recommended_difficulty: string;
  difficulty_adjustment: string;
  next_suggested_lesson: string;
  rationale: string;
  strongest_topic: { topic: string; accuracy: number };
  weakest_topic: { topic: string; accuracy: number };
  personalized_path: Array<{
    step: number;
    type: string;
    title: string;
    duration_min: number;
  }>;
}

export interface EvaluateSessionResponse {
  prediction: MLPredictionResponse;
  recommendations: RuleBasedRecommendation;
  premium_eligibility: {
    is_eligible: boolean;
    tier: string;
    duration_days: number;
    progress_percentage: number;
    unlocked_at: string | null;
    expires_at: string | null;
    benefits: string[];
    explanation: string;
    criteria: Array<{
      name: string;
      description: string;
      value: string;
      passed: boolean;
    }>;
  };
}

async function fetchML<T>(
  path: string,
  options?: RequestInit,
  timeoutMs = 5000
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${ML_API_BASE}${path}`, {
      ...options,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: `ML service returned HTTP ${res.status}: ${text}` };
    }

    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `ML backend unreachable (${ML_API_BASE}): ${message}` };
  }
}

export async function checkMLHealth() {
  return fetchML<{
    status: string;
    service: string;
    primary_model: string;
    models_loaded: Record<string, boolean>;
    framework: string;
  }>("/health", { method: "GET" }, 3000);
}

export async function evaluateSessionWithML(payload: Record<string, unknown>) {
  return fetchML<EvaluateSessionResponse>("/evaluate-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function predictWithML(payload: Record<string, unknown>) {
  return fetchML<MLPredictionResponse>("/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function getMLAnalyticsSummary() {
  return fetchML<Record<string, unknown>>("/analytics/summary", { method: "GET" });
}

export async function getMLDatasetPage(params: {
  limit?: number;
  offset?: number;
  topic?: string;
  mastery?: string;
}) {
  const qs = new URLSearchParams();
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.offset !== undefined) qs.set("offset", String(params.offset));
  if (params.topic) qs.set("topic", params.topic);
  if (params.mastery) qs.set("mastery", params.mastery);
  return fetchML<Record<string, unknown>>(`/analytics/dataset?${qs.toString()}`, {
    method: "GET",
  });
}
