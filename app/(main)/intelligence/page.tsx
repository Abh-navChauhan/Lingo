import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Brain,
  Sparkles,
  Trophy,
  TrendingUp,
  Target,
  Clock,
  Layers,
  Award,
  ArrowRight,
  Compass,
  ShieldCheck,
  CalendarCheck,
  Info,
  ClipboardCheck,
} from "lucide-react";

import { FeedWrapper } from "@/components/feed-wrapper";
import { UserProgress } from "@/components/user-progress";
import { StickyWrapper } from "@/components/sticky-wrapper";
import { AdaptivePathCard } from "@/components/adaptive-path-card";
import { Button } from "@/components/ui/button";
import {
  getUserProgress,
  getUserSubscription,
  getUserLearningSessions,
  getUserIndependentAssessments,
  getUserEarnedPremium,
} from "@/db/queries";
import { isAdmin } from "@/lib/admin";
import { checkMLHealth } from "@/lib/ml-client";
import { loadAdaptiveLearnerContext } from "@/lib/adaptive-server";
import { computeSevenDayConsistency, MODEL_NUMERIC_FEATURES } from "@/lib/ml-features";
import {
  evaluateMeritPremiumFromSessions,
  MERIT_PREMIUM_POLICY,
} from "@/lib/merit-premium";

function safeParseJson<T>(raw?: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const MASTERY_BADGE_STYLES: Record<string, string> = {
  Advanced: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Intermediate: "bg-indigo-100 text-indigo-800 border-indigo-200",
  Beginner: "bg-amber-100 text-amber-800 border-amber-200",
};

const IntelligencePage = async () => {
  const [
    userProgress,
    userSubscription,
    sessions,
    assessments,
    earnedPremium,
    adminUser,
    mlHealth,
    adaptive,
  ] = await Promise.all([
    getUserProgress(),
    getUserSubscription(),
    getUserLearningSessions(),
    getUserIndependentAssessments(),
    getUserEarnedPremium(),
    isAdmin(),
    checkMLHealth(),
    loadAdaptiveLearnerContext(),
  ]);

  if (!userProgress || !userProgress.activeCourse) {
    redirect("/courses");
  }

  const isPro = !!userSubscription?.isActive;
  const totalSessions = sessions.length;

  // Compute strictly real metrics from completed sessions (zero fabricated history)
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

  // 7-day learning consistency from actual session timestamps (including latest session)
  const nowMs = Date.now();
  const meritEval = evaluateMeritPremiumFromSessions(sessions, nowMs);
  const consistencyRatio =
    totalSessions > 0 ? computeSevenDayConsistency(sessions, nowMs + 1) : null;
  const consistencyDays =
    consistencyRatio !== null ? Math.round(consistencyRatio * 7) : null;

  // Improvement trend from real chronological sessions (requires >= 2 sessions)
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

  // Topic-wise accuracy strictly across practiced topics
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
  const unknownCategories =
    safeParseJson<string[]>(latestSession?.unknownCategoriesJson) ?? [];

  // Compute data completeness across the 9 canonical model features
  const totalExpectedFeatures = 9;
  const observedFeaturesCount =
    latestSession !== null
      ? Math.max(0, totalExpectedFeatures - imputedFeatures.length)
      : 0;
  const dataCompletenessPct =
    latestSession !== null
      ? Math.round((observedFeaturesCount / totalExpectedFeatures) * 100)
      : 0;

  const latestRecAction = latestClassifiedSession?.recommendationAction ?? null;
  const latestRecRationale = latestClassifiedSession?.recommendationRationale ?? null;
  const latestAssessment = assessments[0] || null;

  return (
    <div className="flex flex-col lg:flex-row-reverse gap-8 lg:gap-10">
      <StickyWrapper>
        <UserProgress
          activeCourse={userProgress.activeCourse}
          hearts={userProgress.hearts}
          points={userProgress.points}
          hasActiveSubscription={isPro}
        />

        {/* Merit-Based Premium Status Card */}
        <div className="border border-slate-200/90 rounded-2xl p-4 bg-white shadow-sm flex flex-col gap-y-3">
          <div className="flex items-center gap-x-2 text-indigo-700 font-extrabold text-sm">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <span>Earned Premium Status</span>
          </div>
          {isPro ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-800 flex flex-col gap-y-1">
              <span className="font-extrabold flex items-center gap-x-1.5">
                <Trophy className="h-4 w-4 text-amber-500" />
                Active Merit Pass Unlocked
              </span>
              <span>Unlimited hearts earned through steady mastery.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-y-2 text-xs text-slate-600">
              {userSubscription?.hasLegacyUnverifiedRow && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 text-[11px] text-amber-900">
                  Legacy pass pending review — benchmarks below are not yet met.
                </div>
              )}
              <div className="flex justify-between font-bold">
                <span>Unlock progress</span>
                <span className="text-indigo-700">
                  {meritEval.progressPercentage}%
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full transition-all"
                  style={{ width: `${meritEval.progressPercentage}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Complete at least {MERIT_PREMIUM_POLICY.min_completed_lessons} lessons with &ge;
                {Math.round(MERIT_PREMIUM_POLICY.min_first_attempt_accuracy * 100)}% first-attempt accuracy across{" "}
                {MERIT_PREMIUM_POLICY.min_active_days_7d}/{MERIT_PREMIUM_POLICY.consistency_window_days} active days.
              </p>
            </div>
          )}
          <Link href="/shop" className="w-full">
            <Button variant="primaryOutline" className="w-full text-xs font-bold">
              View Merit Pass
            </Button>
          </Link>
        </div>

        {/* Study Habit Snapshot */}
        {studentClusterVisible && clusterLabel && (
          <div className="border border-purple-200/80 rounded-2xl p-4 bg-purple-50/40 shadow-sm space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-purple-700 flex items-center gap-x-1.5">
              <Layers className="h-3.5 w-3.5" />
              Study Rhythm
            </p>
            <p className="text-sm font-black text-slate-900">{clusterLabel}</p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              An exploratory pattern from your recent sessions — not a fixed label.
            </p>
          </div>
        )}

        {adminUser && (
          <div className="border border-indigo-200/80 rounded-2xl p-4 bg-indigo-50/50 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-x-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                Instructor Tools
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  mlHealth.ok
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {mlHealth.ok ? "ML Live" : "Offline"}
              </span>
            </div>
            <Link href="/admin/analytics" className="block">
              <Button variant="super" size="sm" className="w-full text-xs font-bold gap-x-1.5">
                Open Admin ML Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        )}
      </StickyWrapper>

      <FeedWrapper>
        <div className="w-full flex flex-col gap-y-6 pb-8">
          {/* Student-Friendly Header Banner */}
          <div className="w-full p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-x-4">
              <div className="p-3 bg-indigo-500/20 border border-indigo-400/30 rounded-2xl text-indigo-300">
                <Brain className="h-8 w-8" />
              </div>
              <div>
                <div className="flex items-center gap-x-2 flex-wrap">
                  <h1 className="text-2xl font-black tracking-tight">
                    Learning Insights
                  </h1>
                  <span className="bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-bold text-[11px] px-2.5 py-0.5 rounded-full">
                    {userProgress.activeCourse.title}
                  </span>
                </div>
                <p className="text-sm text-slate-300 mt-1">
                  Your real Spanish accuracy, study consistency, and smart vocabulary review.
                </p>
              </div>
            </div>

            {predictedMastery ? (
              <div className="flex items-center gap-x-4 bg-white/10 backdrop-blur border border-white/15 rounded-2xl px-4 py-3 shrink-0">
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">
                    {isProvisionalEstimate ? "Provisional Estimate" : "Estimated Level"}
                  </p>
                  <p className="text-xl font-black text-white">{predictedMastery}</p>
                </div>
                <div className="h-8 w-[1px] bg-white/20" />
                <div className="text-left max-w-[160px]">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">
                    Status
                  </p>
                  <p className="text-xs font-bold text-amber-200">
                    {isProvisionalEstimate
                      ? "Early estimate (under 3 sessions)"
                      : "Based on recent quizzes"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-xs text-slate-200 shrink-0">
                <p className="font-bold">Starter Profile</p>
                <p className="text-[11px] text-slate-300">Complete a lesson to generate insights</p>
              </div>
            )}
          </div>

          <AdaptivePathCard
            learningPath={adaptive.learningPath}
            revision={adaptive.revision}
          />

          {/* Independent Educator Assessment Banner (when recorded) */}
          {latestAssessment && (
            <div className="border border-emerald-200 bg-emerald-50/70 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-x-3">
                <div className="p-2 bg-emerald-600 text-white rounded-xl">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                    Educator Check-In ({latestAssessment.assessmentType.replace(/_/g, " ")})
                  </p>
                  <p className="text-xs text-emerald-900 mt-0.5">
                    Topic: <strong>{latestAssessment.topic}</strong> &bull; Score:{" "}
                    <strong>{latestAssessment.scorePct}%</strong> &bull;{" "}
                    {new Date(latestAssessment.assessedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                {latestAssessment.outcomeMastery}
              </span>
            </div>
          )}

          {/* Brand-new student empty state */}
          {totalSessions === 0 ? (
            <div className="border border-slate-200 rounded-3xl p-8 bg-white shadow-sm text-center flex flex-col items-center gap-y-4">
              <div className="p-3.5 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-2xl">
                <Compass className="h-9 w-9" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h2 className="text-xl font-black text-slate-900">
                  Your Progress Insights Will Appear Here
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Lingo only tracks real answers — never guessed numbers. Complete your first Spanish lesson to unlock topic strengths, study trends, and smart flashcards.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl pt-2 text-left">
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                  <p className="text-xs font-extrabold text-emerald-700">1. Adaptive Pace</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Questions adjust smoothly to your accuracy and confidence.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                  <p className="text-xs font-extrabold text-amber-700">2. Smart Review</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Missed phrases automatically queue up for spaced revision.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                  <p className="text-xs font-extrabold text-indigo-700">3. Clear Guidance</p>
                  <p className="text-xs text-slate-500 mt-1">
                    See strongest topics, growth areas, and your best next lesson.
                  </p>
                </div>
              </div>
              <Link href="/learn" className="pt-2">
                <Button size="lg" variant="secondary" className="font-bold gap-x-2">
                  Start Your First Lesson
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {/* Clean 4-Metric Student Snapshot */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="border border-slate-200/90 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3">
                  <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-700">
                    <Target className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                      Avg Accuracy
                    </p>
                    <p className="text-2xl font-black text-slate-900">{avgAccuracy}%</p>
                    <p className="text-[11px] text-slate-500">
                      Across {totalSessions} {totalSessions === 1 ? "session" : "sessions"}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200/90 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3">
                  <div className="p-2.5 bg-sky-50 border border-sky-100 rounded-xl text-sky-700">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                      Avg Pace
                    </p>
                    <p className="text-2xl font-black text-slate-900">{avgResponseTimeSec}s</p>
                    <p className="text-[11px] text-slate-500">Per answer</p>
                  </div>
                </div>

                <div className="border border-slate-200/90 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3">
                  <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-700">
                    <CalendarCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                      7-Day Streak
                    </p>
                    <p className="text-2xl font-black text-slate-900">
                      {consistencyDays !== null ? `${consistencyDays}/7` : "—"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {consistencyRatio !== null
                        ? `${Math.round(consistencyRatio * 100)}% active days`
                        : "Active days this week"}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200/90 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3">
                  <div className="p-2.5 bg-teal-50 border border-teal-100 rounded-xl text-teal-700">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                      Score Trend
                    </p>
                    <p className="text-2xl font-black text-slate-900">
                      {improvementTrendPct !== null
                        ? `${improvementTrendPct >= 0 ? "+" : ""}${improvementTrendPct}%`
                        : "Building"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {improvementTrendPct !== null
                        ? "Recent vs earlier"
                        : "Needs 2+ sessions"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Topic Strengths & Focus Areas */}
              <div className="border border-slate-200/90 rounded-3xl p-6 bg-white shadow-sm flex flex-col gap-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 flex items-center gap-x-2">
                      <Award className="h-5 w-5 text-indigo-600" />
                      Topic Mastery Breakdown
                    </h2>
                    <p className="text-xs text-slate-500">
                      See where you shine and which topics benefit from a quick refresher.
                    </p>
                  </div>
                  <span className="text-xs text-slate-600 font-bold bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
                    {topicStats.length} of 5 topics practiced
                  </span>
                </div>

                {strongestTopic && weakestTopic && topicStats.length > 1 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-emerald-200 bg-emerald-50/50 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <p className="text-[11px] uppercase font-extrabold text-emerald-700">
                          Strongest Area
                        </p>
                        <p className="text-base font-extrabold text-slate-900">
                          {strongestTopic.topic}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-emerald-600">
                          {strongestTopic.accuracy}%
                        </p>
                        <p className="text-xs text-slate-500">
                          {strongestTopic.sessionsCount} {strongestTopic.sessionsCount === 1 ? "session" : "sessions"}
                        </p>
                      </div>
                    </div>

                    <div className="border border-amber-200 bg-amber-50/50 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <p className="text-[11px] uppercase font-extrabold text-amber-700">
                          Focus Area
                        </p>
                        <p className="text-base font-extrabold text-slate-900">
                          {weakestTopic.topic}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-amber-600">
                          {weakestTopic.accuracy}%
                        </p>
                        <p className="text-xs text-slate-500">
                          {weakestTopic.sessionsCount} {weakestTopic.sessionsCount === 1 ? "session" : "sessions"}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-y-3">
                  {topicStats.map((item) => (
                    <div key={item.topic} className="flex flex-col gap-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>
                          {item.topic}{" "}
                          <span className="text-slate-400 font-medium">
                            &bull; {item.sessionsCount} {item.sessionsCount === 1 ? "session" : "sessions"}
                          </span>
                        </span>
                        <span className="font-extrabold">{item.accuracy}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            item.accuracy >= 80
                              ? "bg-emerald-500"
                              : item.accuracy >= 60
                              ? "bg-indigo-500"
                              : "bg-amber-500"
                          }`}
                          style={{ width: `${item.accuracy}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Clean Session History Table */}
              <div className="border border-slate-200/90 rounded-3xl p-6 bg-white shadow-sm flex flex-col gap-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-black text-slate-900">
                      Recent Study Sessions
                    </h2>
                    <p className="text-xs text-slate-500">
                      {latestRecRationale ||
                        (predictedMastery && weakestTopic
                          ? `Keep practicing ${weakestTopic.topic} (${weakestTopic.accuracy}%) alongside your next lesson.`
                          : "Your saved quiz sessions are listed below.")}
                    </p>
                  </div>
                  <Link href="/learn">
                    <Button variant="default" size="sm" className="text-xs font-bold gap-x-1.5">
                      Practice Now
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 uppercase text-[10px] font-extrabold text-slate-400 border-y border-slate-200">
                      <tr>
                        <th className="py-3 px-3">Date</th>
                        <th className="py-3 px-3">Topic</th>
                        <th className="py-3 px-3">Accuracy</th>
                        <th className="py-3 px-3">Lesson Progress</th>
                        <th className="py-3 px-3">Pace</th>
                        <th className="py-3 px-3">Estimate</th>
                        <th className="py-3 px-3">Study Pattern</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sessions.slice(0, 12).map((s, idx) => {
                        const rowSnap = safeParseJson<{
                          observed_telemetry?: {
                            lesson_completion_rate?: number;
                            completed_sessions_count?: number;
                          };
                        }>(s.featureSnapshotJson);
                        const rowImputed =
                          safeParseJson<string[]>(s.imputedFeaturesJson) ?? [];
                        const rowHasImputedNum = rowImputed.some((f) =>
                          (MODEL_NUMERIC_FEATURES as readonly string[]).includes(f)
                        );
                        const rowSessCount =
                          rowSnap?.observed_telemetry?.completed_sessions_count ??
                          Math.max(1, totalSessions - idx);
                        const rowClusterVisible =
                          rowSessCount >= 3 && !s.isColdStart && !rowHasImputedNum;
                        const compPct =
                          rowSnap?.observed_telemetry?.lesson_completion_rate !== undefined
                            ? Math.round(rowSnap.observed_telemetry.lesson_completion_rate * 100)
                            : s.completionRate;
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                              {new Date(s.completedAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-3 font-extrabold text-slate-800">
                              {s.topic}
                            </td>
                            <td className="py-3 px-3 font-extrabold text-emerald-700">
                              {s.accuracy}%
                            </td>
                            <td className="py-3 px-3 text-slate-600">{compPct}% complete</td>
                            <td className="py-3 px-3">
                              {s.avgResponseTimeMs
                                ? `${(s.avgResponseTimeMs / 1000).toFixed(1)}s`
                                : `${s.avgResponseTime}s`}
                            </td>
                            <td className="py-3 px-3">
                              {s.predictedMastery ? (
                                <span
                                  className={`inline-flex items-center gap-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                    MASTERY_BADGE_STYLES[s.predictedMastery] ||
                                    "bg-slate-100 text-slate-700 border-slate-200"
                                  }`}
                                >
                                  {s.predictedMastery}
                                  {s.isColdStart || rowSessCount < 3 ? " (Early)" : ""}
                                </span>
                              ) : (
                                <span className="text-amber-700 font-semibold">Saved locally</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-500">
                              {rowClusterVisible ? s.clusterLabel || "—" : "After 3+ sessions"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Discreet Transparency Disclosure */}
              <details className="rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-xs text-slate-600 shadow-xs">
                <summary className="cursor-pointer font-bold text-slate-700 flex items-center gap-x-2">
                  <Info className="h-4 w-4 text-slate-400 shrink-0" />
                  <span>About these learning estimates ({dataCompletenessPct}% personal history observed)</span>
                </summary>
                <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500 leading-relaxed">
                  <p>
                    Every accuracy score, response time, streak day, and smart revision item above is computed directly from your real saved answers.
                  </p>
                  <p>
                    Estimated levels are experimental previews that remain provisional under 3 sessions, and study patterns stay hidden until you complete 3+ sessions ({latestRecAction ? latestRecAction.replace(/_/g, " ").toLowerCase() : "adaptive guidance"} comes from your real observed scores).
                    {imputedFeatures.length > 0 && ` Early sessions never invent missing history (${imputedFeatures.length} starter fields handled automatically).`}
                    {modelUsed ? ` Active helper: ${modelUsed}${modelVersion ? ` v${modelVersion}` : ""}.` : ""}
                    {unknownCategories.length > 0 ? " Custom topics handled safely." : ""}
                  </p>
                </div>
              </details>
            </>
          )}
        </div>
      </FeedWrapper>
    </div>
  );
};

export default IntelligencePage;
