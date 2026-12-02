import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  Info,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";

import { AdaptivePathCard } from "@/components/adaptive-path-card";
import { Button } from "@/components/ui/button";
import {
  getUserProgress,
  getUserSubscription,
  getUserLearningSessions,
  getUserIndependentAssessments,
} from "@/db/queries";
import { isAdmin } from "@/lib/admin";
import { loadAdaptiveLearnerContext } from "@/lib/adaptive-server";
import { computeSevenDayConsistency, MODEL_NUMERIC_FEATURES } from "@/lib/ml-features";
import { evaluateMeritPremiumFromSessions } from "@/lib/merit-premium";

function safeParseJson<T>(raw?: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const MASTERY_BADGE_STYLES: Record<string, string> = {
  Advanced: "bg-[#EAF5EE] text-emerald-800 border-emerald-200/80",
  Intermediate: "bg-stone-100 text-neutral-800 border-stone-200",
  Beginner: "bg-amber-50 text-amber-800 border-amber-200/80",
};

const IntelligencePage = async () => {
  const [
    userProgress,
    userSubscription,
    sessions,
    assessments,
    adminUser,
    adaptive,
  ] = await Promise.all([
    getUserProgress(),
    getUserSubscription(),
    getUserLearningSessions(),
    getUserIndependentAssessments(),
    isAdmin(),
    loadAdaptiveLearnerContext(),
  ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  const isPro = !!userSubscription?.isActive;
  const totalSessions = sessions.length;

  const avgAccuracy =
    totalSessions > 0
      ? Math.round(sessions.reduce((acc, s) => acc + s.accuracy, 0) / totalSessions)
      : null;

  const avgResponseTimeSec =
    totalSessions > 0
      ? (
          sessions.reduce(
            (acc, s) =>
              acc +
              (s.avgResponseTimeMs
                ? s.avgResponseTimeMs / 1000
                : s.avgResponseTime),
            0
          ) / totalSessions
        ).toFixed(1)
      : null;

  const nowMs = Date.now();
  const meritEval = evaluateMeritPremiumFromSessions(sessions, nowMs);
  const consistencyRatio =
    totalSessions > 0 ? computeSevenDayConsistency(sessions, nowMs + 1) : null;
  const consistencyDays =
    consistencyRatio !== null ? Math.round(consistencyRatio * 7) : null;

  let improvementTrendPct: number | null = null;
  if (totalSessions >= 2) {
    const recentWindow = sessions.slice(0, Math.min(3, sessions.length));
    const earlierWindow =
      sessions.length > 3 ? sessions.slice(3, 8) : sessions.slice(1);
    const recentMean =
      recentWindow.reduce((sum, s) => sum + s.accuracy, 0) / recentWindow.length;
    const earlierMean =
      earlierWindow.reduce((sum, s) => sum + s.accuracy, 0) / earlierWindow.length;
    improvementTrendPct = Math.round(recentMean - earlierMean);
  }

  const topicMap: Record<string, { totalAcc: number; count: number }> = {};
  for (const s of sessions) {
    if (!topicMap[s.topic]) {
      topicMap[s.topic] = { totalAcc: 0, count: 0 };
    }
    topicMap[s.topic].totalAcc += s.accuracy;
    topicMap[s.topic].count += 1;
  }

  const topicStats = Object.entries(topicMap)
    .map(([topic, stat]) => ({
      topic,
      accuracy: Math.round(stat.totalAcc / stat.count),
      sessionsCount: stat.count,
    }))
    .sort((a, b) => b.accuracy - a.accuracy);

  const strongestTopic = topicStats.length > 0 ? topicStats[0] : null;
  const weakestTopic = topicStats.length > 0 ? topicStats[topicStats.length - 1] : null;

  const latestSession = sessions[0] || null;
  const latestClassifiedSession =
    sessions.find((s) => s.predictedMastery !== null) || null;

  const predictedMastery = latestClassifiedSession?.predictedMastery ?? null;
  const clusterLabel = latestClassifiedSession?.clusterLabel ?? null;
  const modelUsed = latestClassifiedSession?.modelUsed ?? null;
  const modelVersion = latestClassifiedSession?.modelVersion ?? null;

  const imputedFeatures =
    safeParseJson<string[]>(latestSession?.imputedFeaturesJson) ?? [];
  const imputedClusteringFeatures = imputedFeatures.filter((feat) =>
    (MODEL_NUMERIC_FEATURES as readonly string[]).includes(feat)
  );
  const isProvisionalEstimate =
    totalSessions < 3 ||
    Boolean(latestClassifiedSession?.isColdStart) ||
    imputedFeatures.length > 0;
  const studentClusterVisible =
    totalSessions >= 3 &&
    !latestClassifiedSession?.isColdStart &&
    imputedClusteringFeatures.length === 0 &&
    Boolean(clusterLabel);

  const totalExpectedFeatures = 9;
  const observedFeaturesCount =
    latestSession !== null
      ? Math.max(0, totalExpectedFeatures - imputedFeatures.length)
      : 0;
  const dataCompletenessPct =
    latestSession !== null
      ? Math.round((observedFeaturesCount / totalExpectedFeatures) * 100)
      : 0;

  const latestAssessment = assessments[0] || null;

  return (
    <div className="max-w-[820px] mx-auto space-y-8 pb-12">
      {/* Clean Editorial Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-black/65">
            {userProgress.activeCourse.title} progress
          </p>
          <h1 className="font-serif text-[36px] sm:text-[44px] font-normal text-[#163829] tracking-[-0.015em] leading-[1.08]">
            Learning insights
          </h1>
        </div>

        <div className="flex items-center gap-x-2.5">
          {predictedMastery && (
            <div className="inline-flex items-center gap-x-2 rounded-full bg-[#EFE3CE] border border-[#163829]/20 px-3.5 py-1.5 text-xs">
              <span className="text-black/65 font-semibold">
                {isProvisionalEstimate ? "Provisional Estimate:" : "Level:"}
              </span>
              <span className="font-bold text-[#163829]">
                {predictedMastery}
              </span>
            </div>
          )}

          {adminUser && (
            <Link href="/admin/analytics">
              <Button size="sm" variant="default" className="rounded-full gap-x-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#163829]" />
                ML Studio
              </Button>
            </Link>
          )}
        </div>
      </header>

      {/* Primary Action & Smart Review */}
      <AdaptivePathCard
        learningPath={adaptive.learningPath}
        revision={adaptive.revision}
      />

      {/* Educator Check-in (when recorded) */}
      {latestAssessment && (
        <div className="rounded-2xl bg-[#EFE3CE] border border-[#163829]/20 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-x-3">
            <ClipboardCheck className="h-5 w-5 text-[#163829] shrink-0" />
            <div>
              <p className="font-bold text-black">
                Educator check-in · {latestAssessment.topic} ({latestAssessment.scorePct}%)
              </p>
              <p className="text-xs text-black/65">
                Recorded {new Date(latestAssessment.assessedAt).toLocaleDateString()}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#163829] text-[#E6D5B8]">
            {latestAssessment.outcomeMastery}
          </span>
        </div>
      )}

      {totalSessions === 0 ? (
        <section className="rounded-3xl bg-[#EFE3CE] border border-[#163829]/15 p-8 sm:p-10 text-center space-y-4">
          <h2 className="font-serif text-[26px] sm:text-[30px] font-normal text-[#163829] tracking-[-0.01em]">
            No completed sessions yet
          </h2>
          <p className="text-sm text-black/70 max-w-md mx-auto leading-relaxed">
            Lingo only tracks real answers. Finish your first lesson to see accuracy trends, topic strengths, and smart review recommendations.
          </p>
          <div className="pt-2">
            <Link href="/learn">
              <Button size="lg" variant="secondary" className="rounded-full px-7 gap-x-2">
                Start your first lesson
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Compact Horizontal Metrics Strip */}
          <section
            aria-label="Study metrics summary"
            className="rounded-2xl bg-[#EFE3CE] border border-[#163829]/15 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#163829]/15"
          >
            <div className="px-5 py-4 space-y-0.5">
              <p className="text-xs font-semibold text-black/65 flex items-center gap-x-1.5">
                <Target className="h-3.5 w-3.5 text-[#163829]" />
                Avg accuracy
              </p>
              <p className="text-xl font-bold text-black">{avgAccuracy}%</p>
            </div>

            <div className="px-5 py-4 space-y-0.5">
              <p className="text-xs font-semibold text-black/65 flex items-center gap-x-1.5">
                <Clock className="h-3.5 w-3.5 text-[#163829]" />
                Avg pace
              </p>
              <p className="text-xl font-bold text-black">{avgResponseTimeSec}s</p>
            </div>

            <div className="px-5 py-4 space-y-0.5">
              <p className="text-xs font-semibold text-black/65 flex items-center gap-x-1.5">
                <CalendarCheck className="h-3.5 w-3.5 text-[#163829]" />
                7-day streak
              </p>
              <p className="text-xl font-bold text-black">
                {consistencyDays !== null ? `${consistencyDays}/7 days` : "—"}
              </p>
            </div>

            <div className="px-5 py-4 space-y-0.5">
              <p className="text-xs font-semibold text-black/65 flex items-center gap-x-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-[#163829]" />
                Score trend
              </p>
              <p className="text-xl font-bold text-black">
                {improvementTrendPct !== null
                  ? `${improvementTrendPct >= 0 ? "+" : ""}${improvementTrendPct}%`
                  : "Building"}
              </p>
            </div>
          </section>

          {/* Topic Progress */}
          <section className="rounded-3xl bg-[#EFE3CE] border border-[#163829]/15 p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-serif text-[24px] sm:text-[28px] font-normal text-[#163829] tracking-[-0.01em]">
                  Topic progress
                </h2>
                {strongestTopic && weakestTopic && topicStats.length > 1 ? (
                  <p className="text-xs text-black/65 mt-0.5">
                    Strongest in <strong className="text-black">{strongestTopic.topic}</strong> ({strongestTopic.accuracy}%) · Focus next on{" "}
                    <strong className="text-black">{weakestTopic.topic}</strong> ({weakestTopic.accuracy}%)
                  </p>
                ) : (
                  <p className="text-xs text-black/65 mt-0.5">
                    {topicStats.length} of 5 topics practiced
                  </p>
                )}
              </div>

              {studentClusterVisible && clusterLabel && (
                <span className="inline-flex items-center gap-x-1.5 text-xs font-semibold text-[#163829] bg-[#E6D5B8] border border-[#163829]/15 px-3 py-1 rounded-full">
                  <Layers className="h-3.5 w-3.5 text-[#163829]" />
                  {clusterLabel}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {topicStats.map((item) => (
                <div key={item.topic} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-black">
                      {item.topic}
                      <span className="text-xs font-medium text-black/55 ml-2">
                        {item.sessionsCount} {item.sessionsCount === 1 ? "session" : "sessions"}
                      </span>
                    </span>
                    <span className="text-sm font-bold text-black">
                      {item.accuracy}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#163829]/15 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-[#163829]"
                      style={{ width: `${item.accuracy}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Recent Study Sessions */}
          <section className="rounded-3xl bg-[#EFE3CE] border border-[#163829]/15 p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-[24px] sm:text-[28px] font-normal text-[#163829] tracking-[-0.01em]">
                Recent sessions
              </h2>
              <Link
                href="/shop"
                className="inline-flex items-center gap-x-1.5 text-xs font-semibold text-black/65 hover:text-black transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#163829]" />
                {isPro
                  ? "Merit Premium active"
                  : `Merit Premium: ${meritEval.progressPercentage}%`}
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-black/75">
                <thead className="border-b border-[#163829]/15 text-black/55 font-semibold">
                  <tr>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 px-3">Topic</th>
                    <th className="py-2.5 px-3">Accuracy</th>
                    <th className="py-2.5 px-3">Pace</th>
                    <th className="py-2.5 pl-3 text-right">Estimate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#163829]/10">
                  {sessions.slice(0, 10).map((s, idx) => {
                    const rowSnap = safeParseJson<{
                      observed_telemetry?: {
                        completed_sessions_count?: number;
                      };
                    }>(s.featureSnapshotJson);
                    const rowSessCount =
                      rowSnap?.observed_telemetry?.completed_sessions_count ??
                      Math.max(1, totalSessions - idx);
                    return (
                      <tr key={s.id} className="hover:bg-[#163829]/5">
                        <td className="py-3 pr-4 whitespace-nowrap text-black/60">
                          {new Date(s.completedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-3 font-bold text-black">
                          {s.topic}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#163829]">
                          {s.accuracy}%
                        </td>
                        <td className="py-3 px-3">
                          {s.avgResponseTimeMs
                            ? `${(s.avgResponseTimeMs / 1000).toFixed(1)}s`
                            : `${s.avgResponseTime}s`}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {s.predictedMastery ? (
                            <span
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-[#163829]/20 bg-[#E6D5B8] text-[#163829]"
                            >
                              {s.predictedMastery}
                              {s.isColdStart || rowSessCount < 3 ? " · Early" : ""}
                            </span>
                          ) : (
                            <span className="text-black/50 font-medium">Saved</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Quiet Transparency Note */}
          <details className="text-xs text-black/65 px-1">
            <summary className="cursor-pointer font-semibold text-black/75 hover:text-black inline-flex items-center gap-x-1.5">
              <Info className="h-3.5 w-3.5" />
              <span>How these insights work ({dataCompletenessPct}% history observed)</span>
            </summary>
            <p className="mt-2 leading-relaxed max-w-2xl">
              Accuracy, pace, weekly streak, and smart review schedules come strictly from your saved answers. Level estimates remain provisional under 3 sessions, and exploratory study patterns stay hidden until 3+ complete sessions are recorded
              {modelUsed ? ` (${modelUsed}${modelVersion ? ` v${modelVersion}` : ""})` : ""}.
            </p>
          </details>
        </>
      )}
    </div>
  );
};

export default IntelligencePage;
