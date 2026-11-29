/**
 * Pure presentation helpers for Admin SML Analytics metadata & selected primary model.
 * Keeps `app/admin/analytics/analytics-client.tsx` and automated tests in sync
 * without hardcoding model versions, split counts, or primary algorithm names.
 */

export function formatDatasetSourceLabel(dataSource) {
  if (!dataSource) return "Synthetic";
  if (dataSource === "synthetic_longitudinal") return "Synthetic Longitudinal";
  if (dataSource === "synthetic_bootstrap" || dataSource === "synthetic") {
    return "Synthetic Bootstrap";
  }
  if (dataSource === "real_student" || dataSource === "real_student_sessions") {
    return "Real Student";
  }
  return String(dataSource)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function resolveAdminAnalyticsDisplay(summary) {
  const meta = summary?.metadata || {};
  const supModels = summary?.supervised_comparison || {};

  const primaryModelName =
    meta.best_algorithm || meta.primary_algorithm || meta.selected_model || null;
  const primaryModelMetrics =
    primaryModelName && supModels[primaryModelName]
      ? supModels[primaryModelName]
      : null;

  const rawSource = meta.data_source || summary?.dataset_summary?.data_source || null;
  const datasetSourceLabel = formatDatasetSourceLabel(rawSource);
  const modelVersionLabel = meta.model_version
    ? `v${meta.model_version}`
    : "Version unavailable";

  return {
    primaryModelName,
    primaryModelMetrics,
    datasetSourceLabel,
    rawDataSource: rawSource,
    modelVersionLabel,
    splitStrategyLabel:
      meta.split_strategy || "Stratified Train / Validation / Final Test",
    totalSamples: meta.total_samples ?? null,
    trainSamples: meta.train_samples ?? null,
    validationSamples: meta.validation_samples ?? null,
    testSamples: meta.test_samples ?? null,
  };
}

export function formatQuizModelLabel(modelUsed, modelVersion) {
  if (!modelUsed) {
    return "Handwritten SML Pipeline + K-Means";
  }
  const versionText = modelVersion ? `v${modelVersion}` : "Version unavailable";
  return `${modelUsed} (${versionText}) + K-Means`;
}
