"use client";

import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import {
  Brain,
  Database,
  BarChart3,
  Grid3X3,
  Sliders,
  Layers,
  Play,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Info,
  Sparkles,
} from "lucide-react";

import { resolveAdminAnalyticsDisplay } from "@/lib/ml-analytics-display.mjs";

type TabId =
  | "overview"
  | "confusion"
  | "features"
  | "kmeans"
  | "dataset"
  | "live";

const TABS: Array<{ id: TabId; label: string; icon: any }> = [
  { id: "overview", label: "Models & Metrics", icon: BarChart3 },
  { id: "confusion", label: "Confusion Matrices", icon: Grid3X3 },
  { id: "features", label: "Feature Analysis", icon: Sliders },
  { id: "kmeans", label: "K-Means Clustering", icon: Layers },
  { id: "dataset", label: "Dataset Inspector", icon: Database },
  { id: "live", label: "Live Predictions", icon: Play },
];

const TOPICS = [
  "Spanish Basics",
  "Grammar & Verbs",
  "Food & Dining",
  "Travel & Places",
  "Numbers & Time",
];

const CLASSES = ["Beginner", "Intermediate", "Advanced"];

export function AdminAnalyticsClient() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Dataset inspector state
  const [datasetView, setDatasetView] = useState<"real" | "synthetic">("synthetic");
  const [synRecords, setSynRecords] = useState<any[]>([]);
  const [synTotal, setSynTotal] = useState(0);
  const [synOffset, setSynOffset] = useState(0);
  const [synTopic, setSynTopic] = useState("");
  const [synMastery, setSynMastery] = useState("");
  const [synLoading, setSynLoading] = useState(false);

  // Live prediction sandbox state
  const [liveForm, setLiveForm] = useState({
    topic: "Spanish Basics",
    previous_accuracy: 0.82,
    topic_accuracy: 0.86,
    num_attempts: 1,
    avg_response_time: 10.5,
    completion_rate: 1.0,
    learning_consistency: 0.80,
    recent_improvement: 0.06,
    previous_mastery: "Intermediate",
  });
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveResult, setLiveResult] = useState<any>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ml/analytics", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSyntheticDataset = useCallback(async () => {
    setSynLoading(true);
    try {
      const qs = new URLSearchParams({
        limit: "12",
        offset: String(synOffset),
      });
      if (synTopic) qs.set("topic", synTopic);
      if (synMastery) qs.set("mastery", synMastery);
      const res = await fetch(`/api/ml/dataset?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setSynRecords(data.records || []);
        setSynTotal(data.total_matching || 0);
      }
    } finally {
      setSynLoading(false);
    }
  }, [synOffset, synTopic, synMastery]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (activeTab === "dataset" && datasetView === "synthetic") {
      loadSyntheticDataset();
    }
  }, [activeTab, datasetView, loadSyntheticDataset]);

  const runLivePrediction = async () => {
    setLiveLoading(true);
    setLiveError(null);
    try {
      const res = await fetch("/api/ml/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: "admin_sandbox",
          ...liveForm,
          topic_history: { [liveForm.topic]: liveForm.topic_accuracy },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setLiveResult(data);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : "Prediction failed");
    } finally {
      setLiveLoading(false);
    }
  };

  const summary = payload?.summary;
  const realData = payload?.realStudentData;
  const supModels = summary?.supervised_comparison || {};
  const kmeans = summary?.kmeans_clustering;
  const analyticsDisplay = resolveAdminAnalyticsDisplay(summary);
  const primaryModelName = analyticsDisplay.primaryModelName;
  const primaryModelMetrics = analyticsDisplay.primaryModelMetrics;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-neutral-900">
      {/* Dedicated Instructor Top Navigation Bar (Separated from Student UI) */}
      <header className="bg-neutral-950 text-white border-b border-neutral-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-x-3">
            <div className="p-2 bg-indigo-600 rounded-xl shadow-xs">
              <Brain className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-x-2">
                <h1 className="text-base font-black tracking-tight">
                  Lingo Admin ML Studio
                </h1>
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                  {analyticsDisplay.modelVersionLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Primary: {primaryModelName || "Unselected"} &bull; {analyticsDisplay.datasetSourceLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {payload?.mlBackendConnected ? (
              <span className="inline-flex items-center gap-x-1.5 text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-3 py-1 rounded-full">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Python SML Live
              </span>
            ) : (
              <span className="inline-flex items-center gap-x-1.5 text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 px-3 py-1 rounded-full">
                <AlertTriangle className="h-3.5 w-3.5" />
                ML Backend Offline
              </span>
            )}
            <button
              onClick={loadAnalytics}
              className="inline-flex items-center gap-x-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link
              href="/admin"
              className="text-xs font-semibold text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-800 transition"
            >
              Content CRUD
            </Link>
            <Link
              href="/learn"
              className="inline-flex items-center gap-x-1 text-xs font-semibold text-indigo-300 hover:text-indigo-200 px-2.5 py-1.5 rounded-lg hover:bg-slate-800/70 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Student App
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Academic Provenance & Synthetic Data Disclosure Banner */}
        <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-4 flex items-start gap-x-3">
          <Info className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-xs text-indigo-950 space-y-1">
            <p className="font-extrabold">
              Dataset Provenance &amp; Evaluation Boundary: {analyticsDisplay.datasetSourceLabel} (
              {analyticsDisplay.modelVersionLabel})
            </p>
            <p className="text-indigo-900/80 leading-relaxed">
              {summary?.metadata?.synthetic_data_disclaimer ||
                "Model training, validation, and holdout test metrics are computed strictly on synthetic data (test set held out). Real student sessions from PostgreSQL are tracked separately and never mixed into synthetic evaluation claims."}
            </p>
          </div>
        </div>

        {/* Offline Error Notice */}
        {!loading && (!payload?.mlBackendConnected || error) && (
          <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-5 text-sm text-amber-900 space-y-1.5">
            <p className="font-extrabold flex items-center gap-x-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Python SML Microservice Not Reachable
            </p>
            <p className="text-xs">
              {error || payload?.mlError || "Start the backend with: python ml_backend/main.py"}
            </p>
          </div>
        )}

        {/* Tab Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-x-2 px-4 py-2.5 text-xs font-extrabold rounded-t-xl border-b-2 transition whitespace-nowrap ${
                  active
                    ? "border-indigo-600 text-indigo-700 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/70"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-28 rounded-2xl bg-white border border-slate-200 p-5 animate-pulse space-y-3">
                  <div className="h-3 w-28 bg-slate-200 rounded" />
                  <div className="h-7 w-20 bg-slate-200 rounded" />
                  <div className="h-3 w-36 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
            <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          </div>
        )}

        {/* TAB 1: OVERVIEW & MODEL COMPARISON */}
        {!loading && activeTab === "overview" && summary && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {analyticsDisplay.datasetSourceLabel} Split (
                  {analyticsDisplay.modelVersionLabel})
                </p>
                <p className="text-2xl font-black text-slate-900 mt-1">
                  {summary.metadata.total_samples}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Train {summary.metadata.train_samples} / Val{" "}
                  {summary.metadata.validation_samples} / Test{" "}
                  {summary.metadata.test_samples}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Real Student Sessions
                </p>
                <p className="text-2xl font-black text-emerald-700 mt-1">
                  {realData?.totalSessions ?? 0}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {realData?.uniqueStudents ?? 0} real students in PostgreSQL
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Primary Model ({primaryModelName || "Unselected"})
                </p>
                <p className="text-2xl font-black text-indigo-700 mt-1">
                  {primaryModelMetrics
                    ? `${(primaryModelMetrics.accuracy * 100).toFixed(2)}%`
                    : "N/A"}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Holdout Test &bull; Macro-F1:{" "}
                  {primaryModelMetrics?.macro_f1?.toFixed(4) ?? "N/A"}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  K-Means Silhouette (K=3)
                </p>
                <p className="text-2xl font-black text-purple-700 mt-1">
                  {kmeans?.silhouette_score?.toFixed(4)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Holdout Test Sil: {kmeans?.test_silhouette_score?.toFixed(4)}
                </p>
              </div>
            </div>

            {/* Dataset Split & Model Benchmark Visualizations */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Train / Val / Test Proportion Bar */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Stratified Dataset Split Integrity
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {analyticsDisplay.splitStrategyLabel}
                  </p>
                </div>

                {(() => {
                  const total = Math.max(1, Number(summary.metadata.total_samples) || 1);
                  const trainPct = Math.round((Number(summary.metadata.train_samples) / total) * 100);
                  const valPct = Math.round((Number(summary.metadata.validation_samples) / total) * 100);
                  const testPct = Math.max(0, 100 - trainPct - valPct);
                  return (
                    <div className="space-y-3">
                      <div className="w-full h-4 rounded-full overflow-hidden flex border border-slate-200">
                        <div className="bg-indigo-600 h-full" style={{ width: `${trainPct}%` }} title={`Train ${trainPct}%`} />
                        <div className="bg-amber-500 h-full" style={{ width: `${valPct}%` }} title={`Validation ${valPct}%`} />
                        <div className="bg-emerald-500 h-full" style={{ width: `${testPct}%` }} title={`Holdout Test ${testPct}%`} />
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-2.5">
                          <p className="text-[10px] font-extrabold uppercase text-indigo-700">Train ({trainPct}%)</p>
                          <p className="font-black text-slate-900">{summary.metadata.train_samples}</p>
                        </div>
                        <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-2.5">
                          <p className="text-[10px] font-extrabold uppercase text-amber-700">Val ({valPct}%)</p>
                          <p className="font-black text-slate-900">{summary.metadata.validation_samples}</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2.5">
                          <p className="text-[10px] font-extrabold uppercase text-emerald-700">Test ({testPct}%)</p>
                          <p className="font-black text-slate-900">{summary.metadata.test_samples}</p>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Visual Model Benchmark Comparison */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Supervised Model Benchmark (Test Accuracy vs. Macro-F1)
                    </h2>
                    <p className="text-xs text-slate-500">
                      All models evaluated identically on untouched {summary.metadata.test_samples} holdout records.
                    </p>
                  </div>
                  <div className="flex items-center gap-x-3 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-x-1 text-indigo-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" /> Accuracy
                    </span>
                    <span className="inline-flex items-center gap-x-1 text-emerald-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Macro-F1
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {Object.entries(supModels).map(([name, m]: [string, any]) => {
                    const accPct = Math.round((m.accuracy ?? 0) * 1000) / 10;
                    const f1Pct = Math.round((m.macro_f1 ?? 0) * 1000) / 10;
                    const isPrimary = name === primaryModelName;
                    return (
                      <div key={name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-slate-800 flex items-center gap-x-1.5">
                            {name}
                            {isPrimary && (
                              <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                                Primary
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[11px] text-slate-600">
                            Acc {accPct.toFixed(2)}% &bull; F1 {(m.macro_f1 ?? 0).toFixed(4)}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${Math.min(100, accPct)}%` }} />
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, f1Pct)}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Supervised Models Comparison Table */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Supervised Models: Configuration, Validation &amp; Holdout Test Metrics
                </h2>
                <p className="text-xs text-slate-500">
                  Hyperparameters tuned exclusively on the{" "}
                  {summary.metadata.validation_samples}-record Validation set (
                  {summary.metadata.selection_metric || "Macro-F1"}); reported on the
                  untouched {summary.metadata.test_samples}-record Holdout Test set (
                  {analyticsDisplay.splitStrategyLabel}).
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-y text-[10px] uppercase font-extrabold text-slate-500">
                    <tr>
                      <th className="py-3 px-3">Algorithm</th>
                      <th className="py-3 px-3">Role</th>
                      <th className="py-3 px-3">Selected Hyperparameters</th>
                      <th className="py-3 px-3">Val Macro-F1</th>
                      <th className="py-3 px-3">Test Accuracy</th>
                      <th className="py-3 px-3">Test Macro-F1</th>
                      <th className="py-3 px-3">Test Weighted-F1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {Object.entries(supModels).map(([name, m]: [string, any]) => (
                      <tr key={name} className="hover:bg-slate-50/80">
                        <td className="py-3 px-3 font-extrabold text-slate-900">
                          {name}
                          {name === primaryModelName && (
                            <span className="ml-2 text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                              Primary
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{m.role}</td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                          {Object.entries(m.hyperparameters || {})
                            .map(([k, v]) => `${k}=${v}`)
                            .join(", ")}
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-700">
                          {m.validation_metrics?.macro_f1?.toFixed(4)}
                        </td>
                        <td className="py-3 px-3 font-black text-indigo-700">
                          {(m.accuracy * 100).toFixed(2)}%
                        </td>
                        <td className="py-3 px-3 font-bold text-emerald-700">
                          {m.macro_f1?.toFixed(4)}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-700">
                          {m.weighted_f1?.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CONFUSION MATRICES */}
        {!loading && activeTab === "confusion" && summary && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {Object.entries(supModels).map(([name, m]: [string, any]) => {
              const cm: number[][] = m.confusion_matrix || [];
              const maxVal = Math.max(1, ...cm.flat());
              return (
                <div
                  key={name}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
                >
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-sm">{name}</h3>
                    <p className="text-[11px] text-slate-500">
                      Holdout Test Accuracy: {(m.accuracy * 100).toFixed(2)}% &bull; Macro-F1:{" "}
                      {m.macro_f1?.toFixed(4)}
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-center text-xs border-collapse">
                      <thead>
                        <tr>
                          <th className="p-1.5 text-[10px] text-slate-400">True \ Pred</th>
                          {CLASSES.map((c) => (
                            <th key={c} className="p-1.5 text-[10px] font-extrabold text-slate-600">
                              {c.slice(0, 5)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {CLASSES.map((rowCls, i) => (
                          <tr key={rowCls}>
                            <td className="p-1.5 text-left text-[10px] font-extrabold text-slate-600">
                              {rowCls.slice(0, 5)}
                            </td>
                            {CLASSES.map((_, j) => {
                              const val = cm[i]?.[j] ?? 0;
                              const intensity = Math.max(0.1, val / maxVal);
                              const bg =
                                i === j
                                  ? `rgba(79, 70, 229, ${intensity})`
                                  : `rgba(239, 68, 68, ${intensity * 0.75})`;
                              return (
                                <td
                                  key={j}
                                  style={{ backgroundColor: bg }}
                                  className="p-3 font-black text-white rounded border border-white"
                                >
                                  {val}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Per-class Precision / Recall / F1 */}
                  <div className="space-y-1.5 pt-2 border-t text-[11px]">
                    {CLASSES.map((cls) => {
                      const row = m.classification_report?.[cls];
                      if (!row) return null;
                      return (
                        <div key={cls} className="flex justify-between text-slate-600">
                          <span className="font-bold text-slate-800">{cls}</span>
                          <span>
                            P: {row.precision.toFixed(2)} &bull; R: {row.recall.toFixed(2)} &bull; F1:{" "}
                            <strong>{row["f1-score"].toFixed(2)}</strong> (n={row.support})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: FEATURE ANALYSIS & EXPLAINABILITY */}
        {!loading && activeTab === "features" && summary && (
          <div className="space-y-6">
            {/* Random Forest & Decision Tree Feature Importances */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {["Random Forest", "Decision Tree"].map((modelName) => {
                const imps: Record<string, number> =
                  supModels[modelName]?.feature_importances || {};
                const sorted = Object.entries(imps)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8);
                return (
                  <div
                    key={modelName}
                    className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
                  >
                    <h3 className="font-extrabold text-slate-900 text-sm">
                      {modelName} — Top Feature Importances (Gini Reduction)
                    </h3>
                    <div className="space-y-2.5">
                      {sorted.map(([fname, val]) => (
                        <div key={fname} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-mono text-slate-700">{fname}</span>
                            <span className="font-bold text-indigo-700">
                              {(val * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-indigo-600 rounded-full"
                              style={{ width: `${Math.min(100, val * 100 * 2.2)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Logistic Regression Weights per Class */}
            {supModels["Multinomial Logistic Regression"]?.feature_weights && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">
                    Multinomial Logistic Regression — Learned Numerical Feature Weights
                  </h3>
                  <p className="text-xs text-slate-500">
                    Positive weights increase log-odds for that mastery class; negative weights decrease log-odds.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {CLASSES.map((cls) => {
                    const clsObj =
                      supModels["Multinomial Logistic Regression"].feature_weights[cls];
                    const numCols: string[] = summary.metadata.numeric_features || [];
                    return (
                      <div key={cls} className="border rounded-xl p-4 bg-slate-50/70 space-y-2">
                        <div className="flex justify-between items-center border-b pb-2">
                          <span className="font-extrabold text-xs text-slate-800">{cls}</span>
                          <span className="font-mono text-[10px] text-slate-500">
                            bias={clsObj?.bias}
                          </span>
                        </div>
                        {numCols.map((col) => {
                          const w = clsObj?.weights?.[col] ?? 0;
                          return (
                            <div key={col} className="flex justify-between text-[11px]">
                              <span className="font-mono text-slate-600">{col}</span>
                              <span
                                className={`font-mono font-bold ${
                                  w >= 0 ? "text-emerald-700" : "text-rose-700"
                                }`}
                              >
                                {w >= 0 ? `+${w.toFixed(3)}` : w.toFixed(3)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Decision Tree Human-Readable Rules */}
            {supModels["Decision Tree"]?.decision_rules && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h3 className="font-extrabold text-slate-900 text-sm">
                  Decision Tree — Extracted IF-THEN Explainability Rules (Z-Score Space)
                </h3>
                <div className="space-y-2">
                  {supModels["Decision Tree"].decision_rules.map((r: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 border rounded-xl font-mono text-[11px] text-slate-700"
                    >
                      {r.rule_text}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: K-MEANS CLUSTERING */}
        {!loading && activeTab === "kmeans" && kmeans && (
          <div className="space-y-6">
            <div className="border border-purple-200 bg-purple-50/70 rounded-2xl p-4 flex items-start gap-x-3 text-xs text-purple-950">
              <Info className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Exploratory Segmentation Caveat:</strong> K-Means (K = 3) profiles summarize behavioral feature centroids in the synthetic longitudinal dataset (Train Silhouette {kmeans?.silhouette_score?.toFixed(4)}, Test Silhouette {kmeans?.test_silhouette_score?.toFixed(4)}). They are never used as ground-truth labels or permanent student diagnoses.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {(kmeans.cluster_profiles || []).map((prof: any) => (
                <div
                  key={prof.cluster_id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-full">
                      Cluster {prof.cluster_id}
                    </span>
                    <span className="text-xs font-black text-slate-700">
                      {prof.train_share_pct}% ({prof.train_count} samples)
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">{prof.name}</h3>
                  <p className="text-xs text-slate-500">{prof.description}</p>
                  <div className="border-t pt-3 space-y-1.5 text-xs">
                    {Object.entries(prof.centroid_original_scale || {}).map(([k, v]: [string, any]) => (
                      <div key={k} className="flex justify-between">
                        <span className="font-mono text-[11px] text-slate-500">{k}</span>
                        <span className="font-bold text-slate-800">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Elbow Analysis Visual + Table */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">
                  K-Means Elbow &amp; Silhouette Analysis (K = 2..5)
                </h3>
                <p className="text-xs text-slate-500">
                  Visualizes within-cluster sum of squares (Inertia) vs. cluster separation (Silhouette).
                </p>
              </div>
              {(() => {
                const elbowRows: any[] = kmeans.elbow_analysis || [];
                const maxInertia = Math.max(1, ...elbowRows.map((r) => Number(r.inertia) || 0));
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {elbowRows.map((row: any) => {
                      const inertiaPct = Math.round(((Number(row.inertia) || 0) / maxInertia) * 100);
                      const silPct = Math.max(4, Math.min(100, Math.round((Number(row.silhouette_score) || 0) * 100)));
                      const activeK = row.k === 3;
                      return (
                        <div
                          key={row.k}
                          className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                            activeK
                              ? "border-purple-300 bg-purple-50/70"
                              : "border-slate-200 bg-slate-50/60"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-black text-slate-900">K = {row.k}</span>
                            {activeK && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-600 text-white">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-500">Inertia</span>
                              <span className="font-mono font-bold text-slate-800">{row.inertia}</span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-slate-600 rounded-full" style={{ width: `${inertiaPct}%` }} />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-500">Silhouette</span>
                              <span className="font-mono font-bold text-purple-700">{row.silhouette_score}</span>
                            </div>
                            <div className="h-1.5 w-full bg-purple-100 rounded-full overflow-hidden">
                              <div className="h-full bg-purple-600 rounded-full" style={{ width: `${silPct}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 5: DATASET INSPECTOR */}
        {!loading && activeTab === "dataset" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setDatasetView("synthetic")}
                  className={`px-4 py-2 text-xs font-extrabold rounded-xl border ${
                    datasetView === "synthetic"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {analyticsDisplay.datasetSourceLabel} Dataset (
                  {summary?.metadata?.total_samples ?? 0})
                </button>
                <button
                  onClick={() => setDatasetView("real")}
                  className={`px-4 py-2 text-xs font-extrabold rounded-xl border ${
                    datasetView === "real"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  Real Student Sessions ({realData?.totalSessions ?? 0})
                </button>
              </div>

              {datasetView === "synthetic" && (
                <div className="flex items-center gap-2">
                  <select
                    value={synTopic}
                    onChange={(e) => {
                      setSynOffset(0);
                      setSynTopic(e.target.value);
                    }}
                    className="text-xs border rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    <option value="">All Spanish Topics</option>
                    {TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={synMastery}
                    onChange={(e) => {
                      setSynOffset(0);
                      setSynMastery(e.target.value);
                    }}
                    className="text-xs border rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    <option value="">All Mastery Classes</option>
                    {CLASSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {datasetView === "synthetic" ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex justify-between items-center text-xs text-slate-500">
                  <span>
                    Showing {synOffset + 1}–{Math.min(synOffset + 12, synTotal)} of {synTotal}{" "}
                    <strong>{analyticsDisplay.datasetSourceLabel.toLowerCase()}</strong> records
                  </span>
                  <div className="flex gap-2">
                    <button
                      disabled={synOffset === 0 || synLoading}
                      onClick={() => setSynOffset(Math.max(0, synOffset - 12))}
                      className="px-3 py-1 border rounded-lg disabled:opacity-40 font-bold"
                    >
                      Prev
                    </button>
                    <button
                      disabled={synOffset + 12 >= synTotal || synLoading}
                      onClick={() => setSynOffset(synOffset + 12)}
                      className="px-3 py-1 border rounded-lg disabled:opacity-40 font-bold"
                    >
                      Next
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-y text-[10px] uppercase font-extrabold text-slate-500">
                      <tr>
                        <th className="py-2 px-2">Student ID</th>
                        <th className="py-2 px-2">Source</th>
                        <th className="py-2 px-2">Topic</th>
                        <th className="py-2 px-2">Prev Acc</th>
                        <th className="py-2 px-2">Topic Acc</th>
                        <th className="py-2 px-2">Attempts</th>
                        <th className="py-2 px-2">Resp (s)</th>
                        <th className="py-2 px-2">Consistency</th>
                        <th className="py-2 px-2">Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {synRecords.map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="py-2 px-2 font-mono">{r.student_id}</td>
                          <td className="py-2 px-2">
                            <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full text-[10px] font-bold">
                              {r.data_source || "synthetic"}
                            </span>
                          </td>
                          <td className="py-2 px-2 font-semibold">{r.topic}</td>
                          <td className="py-2 px-2">{r.previous_accuracy}</td>
                          <td className="py-2 px-2">{r.topic_accuracy}</td>
                          <td className="py-2 px-2">{r.num_attempts}</td>
                          <td className="py-2 px-2">{r.avg_response_time}s</td>
                          <td className="py-2 px-2">{r.learning_consistency}</td>
                          <td className="py-2 px-2 font-extrabold">{r.target_mastery}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                {(realData?.recentSessions || []).length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-8">
                    No real student sessions recorded in PostgreSQL yet. Complete a Spanish lesson as a student to populate real telemetry here.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-y text-[10px] uppercase font-extrabold text-slate-500">
                        <tr>
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">User ID</th>
                          <th className="py-2 px-2">Topic</th>
                          <th className="py-2 px-2">Accuracy</th>
                          <th className="py-2 px-2">Latency</th>
                          <th className="py-2 px-2">Attempts</th>
                          <th className="py-2 px-2">ML Mastery</th>
                          <th className="py-2 px-2">Cluster</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {realData.recentSessions.map((s: any) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2 px-2">
                              {new Date(s.completedAt).toLocaleString()}
                            </td>
                            <td className="py-2 px-2 font-mono text-[11px]">
                              {s.userId.slice(0, 14)}...
                            </td>
                            <td className="py-2 px-2 font-semibold">{s.topic}</td>
                            <td className="py-2 px-2 font-bold text-emerald-700">
                              {s.accuracy}%
                            </td>
                            <td className="py-2 px-2">{s.avgResponseTime}s</td>
                            <td className="py-2 px-2">{s.attempts}</td>
                            <td className="py-2 px-2 font-bold text-indigo-700">
                              {s.predictedMastery || "Offline"}
                            </td>
                            <td className="py-2 px-2">{s.clusterLabel || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: LIVE MODEL PREDICTION SANDBOX */}
        {!loading && activeTab === "live" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Live SML Inference Sandbox
                </h2>
                <p className="text-xs text-slate-500">
                  Sends real-time feature vectors to the handwritten Python microservice.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    setLiveForm({
                      topic: "Grammar & Verbs",
                      previous_accuracy: 0.42,
                      topic_accuracy: 0.38,
                      num_attempts: 4,
                      avg_response_time: 29.0,
                      completion_rate: 0.6,
                      learning_consistency: 0.35,
                      recent_improvement: -0.06,
                      previous_mastery: "Beginner",
                    })
                  }
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200"
                >
                  Preset: Struggling Beginner
                </button>
                <button
                  onClick={() =>
                    setLiveForm({
                      topic: "Food & Dining",
                      previous_accuracy: 0.72,
                      topic_accuracy: 0.75,
                      num_attempts: 2,
                      avg_response_time: 15.5,
                      completion_rate: 0.9,
                      learning_consistency: 0.68,
                      recent_improvement: 0.04,
                      previous_mastery: "Intermediate",
                    })
                  }
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200"
                >
                  Preset: Steady Intermediate
                </button>
                <button
                  onClick={() =>
                    setLiveForm({
                      topic: "Spanish Basics",
                      previous_accuracy: 0.93,
                      topic_accuracy: 0.95,
                      num_attempts: 1,
                      avg_response_time: 7.5,
                      completion_rate: 1.0,
                      learning_consistency: 0.92,
                      recent_improvement: 0.09,
                      previous_mastery: "Advanced",
                    })
                  }
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200"
                >
                  Preset: Rapid Advanced
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Spanish Topic</span>
                  <select
                    value={liveForm.topic}
                    onChange={(e) => setLiveForm({ ...liveForm, topic: e.target.value })}
                    className="w-full border rounded-lg p-2 bg-white"
                  >
                    {TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-600">Previous Mastery</span>
                  <select
                    value={liveForm.previous_mastery}
                    onChange={(e) =>
                      setLiveForm({ ...liveForm, previous_mastery: e.target.value })
                    }
                    className="w-full border rounded-lg p-2 bg-white"
                  >
                    {CLASSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                {[
                  ["previous_accuracy", "Previous Accuracy (0-1)", 0, 1, 0.01],
                  ["topic_accuracy", "Topic Accuracy (0-1)", 0, 1, 0.01],
                  ["num_attempts", "Attempts (1-5)", 1, 5, 1],
                  ["avg_response_time", "Avg Response Time (s)", 2, 45, 0.5],
                  ["completion_rate", "Completion Rate (0-1)", 0, 1, 0.05],
                  ["learning_consistency", "Consistency (0-1)", 0, 1, 0.05],
                  ["recent_improvement", "Recent Improvement (-0.3..0.3)", -0.3, 0.3, 0.01],
                ].map(([key, label, min, max, step]) => (
                  <label key={String(key)} className="space-y-1">
                    <span className="font-bold text-slate-600">{String(label)}</span>
                    <input
                      type="number"
                      min={Number(min)}
                      max={Number(max)}
                      step={Number(step)}
                      value={(liveForm as any)[String(key)]}
                      onChange={(e) =>
                        setLiveForm({
                          ...liveForm,
                          [String(key)]: Number(e.target.value),
                        })
                      }
                      className="w-full border rounded-lg p-2 bg-white"
                    />
                  </label>
                ))}
              </div>

              <button
                onClick={runLivePrediction}
                disabled={liveLoading}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-x-2 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {liveLoading ? "Running Live Inference..." : "Run Live SML Prediction"}
              </button>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">
                Live Backend Inference Output
              </h3>

              {liveError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                  {liveError}
                </div>
              )}

              {!liveResult ? (
                <p className="text-xs text-slate-500 py-12 text-center">
                  Click &ldquo;Run Live SML Prediction&rdquo; to inspect live outputs from Multinomial Logistic Regression, Decision Tree, Random Forest, K-Means, and the rule-based recommendation engine.
                </p>
              ) : (
                <div className="space-y-4 text-xs">
                  {/* Primary Prediction + K-Means */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200">
                      <p className="text-[10px] font-extrabold uppercase text-indigo-600">
                        Primary Model ({liveResult.prediction.model_used}{" "}
                        {liveResult.prediction.model_version
                          ? `v${liveResult.prediction.model_version}`
                          : "Version unavailable"}
                        )
                      </p>
                      <p className="text-xl font-black text-indigo-950 mt-1">
                        {liveResult.prediction.predicted_mastery} (
                        {(liveResult.prediction.confidence * 100).toFixed(1)}%)
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
                      <p className="text-[10px] font-extrabold uppercase text-purple-600">
                        K-Means Behavioral Cluster (ID {liveResult.prediction.cluster_id})
                      </p>
                      <p className="text-base font-black text-purple-950 mt-1">
                        {liveResult.prediction.cluster_name}
                      </p>
                      <p className="text-[11px] text-purple-800 mt-0.5">
                        {liveResult.prediction.cluster_description}
                      </p>
                      {liveResult.prediction.cluster_distances && (
                        <p className="text-[10px] font-mono text-purple-700 mt-1">
                          Centroid distances:{" "}
                          {Object.entries(liveResult.prediction.cluster_distances)
                            .map(([cid, dist]) => `C${cid}=${dist}`)
                            .join(" | ")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Side-by-Side 3 Supervised Models */}
                  <div className="border rounded-xl p-4 space-y-2">
                    <p className="font-extrabold text-slate-800">
                      Live 3-Model Supervised Comparison
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {Object.entries(liveResult.prediction.model_comparison || {}).map(
                        ([mName, mRes]: [string, any]) => (
                          <div key={mName} className="p-3 bg-slate-50 border rounded-xl">
                            <p className="font-bold text-[11px] text-slate-600 truncate">
                              {mName}
                            </p>
                            <p className="text-sm font-black text-slate-900 mt-1">
                              {mRes.predicted_mastery} ({(mRes.confidence * 100).toFixed(1)}%)
                            </p>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* Feature Contributions */}
                  {liveResult.prediction.feature_contributions?.length > 0 && (
                    <div className="border rounded-xl p-4 space-y-2">
                      <p className="font-extrabold text-slate-800">
                        Auxiliary Explanatory Contributions (Multinomial Logistic Regression)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Explanatory linear breakdown only; the primary prediction above comes from{" "}
                        <strong>{liveResult.prediction.model_used}</strong>.
                      </p>
                      <div className="space-y-1.5">
                        {liveResult.prediction.feature_contributions.map((fc: any) => (
                          <div key={fc.feature} className="flex justify-between font-mono text-[11px]">
                            <span>{fc.feature}</span>
                            <span
                              className={
                                fc.contribution >= 0
                                  ? "text-emerald-700 font-bold"
                                  : "text-rose-700 font-bold"
                              }
                            >
                              {fc.contribution >= 0 ? `+${fc.contribution}` : fc.contribution}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rule-Based Recommendation */}
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                    <p className="font-extrabold text-emerald-900 flex items-center gap-x-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                      Rule-Based Recommendation ({liveResult.recommendations.recommended_action})
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Engine: <code>{liveResult.recommendations.engine_type}</code> (Not an ML model)
                    </p>
                    <p className="text-emerald-900 leading-relaxed">
                      {liveResult.recommendations.rationale}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
