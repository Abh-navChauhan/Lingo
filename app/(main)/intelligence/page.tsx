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
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Compass,
  ShieldCheck,
  Activity,
} from "lucide-react";

import { FeedWrapper } from "@/components/feed-wrapper";
import { UserProgress } from "@/components/user-progress";
import { StickyWrapper } from "@/components/sticky-wrapper";
import { Button } from "@/components/ui/button";
import {
  getUserProgress,
  getUserSubscription,
  getUserLearningSessions,
  getUserEarnedPremium,
} from "@/db/queries";
import { isAdmin } from "@/lib/admin";
import { checkMLHealth } from "@/lib/ml-client";

type ProbabilityMap = Record<string, number>;

function parseProbabilities(raw?: string | null): ProbabilityMap | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as ProbabilityMap;
    }
    return null;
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
  const [userProgress, userSubscription, sessions, earnedPremium, adminUser, mlHealth] =
    await Promise.all([
      getUserProgress(),
      getUserSubscription(),
      getUserLearningSessions(),
      getUserEarnedPremium(),
      isAdmin(),
      checkMLHealth(),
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

  const avgResponseTime =
    totalSessions > 0
      ? Math.round(sessions.reduce((acc, s) => acc + s.avgResponseTime, 0) / totalSessions)
      : null;

  // Aggregate topic mastery ONLY across topics the student has actually practiced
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

  const latestClassifiedSession = sessions.find((s) => s.predictedMastery !== null) || null;
  const predictedMastery = latestClassifiedSession?.predictedMastery ?? null;
  const confidence = latestClassifiedSession?.confidence ?? null;
  const clusterLabel = latestClassifiedSession?.clusterLabel ?? null;
  const modelUsed = latestClassifiedSession?.modelUsed ?? "Multinomial Logistic Regression";
  const latestProbabilities = parseProbabilities(latestClassifiedSession?.probabilitiesJson);
  const latestRecAction = latestClassifiedSession?.recommendationAction ?? null;
  const latestRecRationale = latestClassifiedSession?.recommendationRationale ?? null;

  return (
    <div className="flex flex-row-reverse gap-[48px] px-6">
      <StickyWrapper>
        <UserProgress
          activeCourse={userProgress.activeCourse}
          hearts={userProgress.hearts}
          points={userProgress.points}
          hasActiveSubscription={isPro}
        />

        {/* ML Engine Live Connection Status */}
        <div className="border-2 rounded-2xl p-4 bg-white shadow-sm flex flex-col gap-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-500 flex items-center gap-x-1.5">
              <Activity className="h-3.5 w-3.5 text-indigo-600" />
              SML Engine Status
            </span>
            {mlHealth.ok ? (
              <span className="inline-flex items-center gap-x-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="h-3 w-3" />
                Live
              </span>
            ) : (
              <span className="inline-flex items-center gap-x-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                <AlertTriangle className="h-3 w-3" />
                Offline
              </span>
            )}
          </div>
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            {mlHealth.ok
              ? "Connected to handwritten Python SML backend (Logistic Regression, Decision Tree, Random Forest, K-Means)."
              : "Python ML server is not currently running. Start ml_backend/main.py to enable live post-quiz classification."}
          </p>
          {adminUser && (
            <Link href="/admin/analytics" className="w-full pt-1">
              <Button variant="secondaryOutline" className="w-full text-xs font-bold gap-x-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                Professor SML Analytics
              </Button>
            </Link>
          )}
        </div>

        {/* Merit-Based Premium Status Card */}
        <div className="border-2 rounded-2xl p-4 bg-white shadow-sm flex flex-col gap-y-3">
          <div className="flex items-center gap-x-2 text-indigo-600 font-extrabold text-sm uppercase tracking-wider">
            <Sparkles className="h-4 w-4" />
            <span>Earned Premium Status</span>
          </div>
          {isPro ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-800 flex flex-col gap-y-1">
              <span className="font-extrabold flex items-center gap-x-1.5">
                <Trophy className="h-4 w-4 text-amber-500" />
                Active Merit Pass Unlocked
              </span>
              <span>Unlimited hearts earned via real quiz mastery.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-y-2 text-xs text-neutral-600">
              <div className="flex justify-between font-bold">
                <span>Unlock Progress:</span>
                <span className="text-indigo-600">
                  {earnedPremium?.progressPercentage ?? 0}%
                </span>
              </div>
              <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full transition-all"
                  style={{ width: `${earnedPremium?.progressPercentage ?? 0}%` }}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Complete Spanish lessons with &ge;70% accuracy and consistent practice to unlock free unlimited hearts.
              </p>
            </div>
          )}
          <Link href="/shop" className="w-full">
            <Button variant="primaryOutline" className="w-full text-xs font-bold">
              View Merit Pass
            </Button>
          </Link>
        </div>

        {/* Academic Architecture Summary */}
        <div className="border-2 rounded-2xl p-4 bg-slate-50 shadow-sm flex flex-col gap-y-2 text-xs text-neutral-600">
          <div className="flex items-center gap-x-1.5 font-bold text-neutral-800">
            <BookOpen className="h-4 w-4 text-indigo-600" />
            <span>SML Architecture</span>
          </div>
          <p>
            <strong>Primary Classifier:</strong> Multinomial Logistic Regression (handwritten).
          </p>
          <p>
            <strong>Comparison Models:</strong> Decision Tree &amp; Random Forest.
          </p>
          <p>
            <strong>Clustering:</strong> K-Means behavioral segmentation.
          </p>
          <p>
            <strong>Recommendations:</strong> Deterministic rule-based logic driven by ML outputs + your real history.
          </p>
        </div>
      </StickyWrapper>

      <FeedWrapper>
        <div className="w-full flex flex-col gap-y-6 pb-10">
          {/* Header Banner */}
          <div className="w-full p-6 border-2 border-indigo-200/80 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-x-4">
              <div className="p-3.5 bg-indigo-500/20 border border-indigo-400/30 rounded-2xl text-indigo-300">
                <Brain className="h-9 w-9" />
              </div>
              <div>
                <div className="flex items-center gap-x-2 flex-wrap">
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    Learning Intelligence
                  </h1>
                  <span className="bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 font-bold text-[11px] px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                    Spanish Adaptive SML
                  </span>
                </div>
                <p className="text-sm text-slate-300 mt-1">
                  Real-time mastery classification, behavioral clustering &amp; personalized study paths.
                </p>
              </div>
            </div>

            {predictedMastery ? (
              <div className="flex items-center gap-x-4 bg-white/10 backdrop-blur border border-white/15 rounded-2xl px-5 py-3">
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">
                    Predicted Mastery
                  </p>
                  <p className="text-xl font-black text-white">{predictedMastery}</p>
                </div>
                <div className="h-9 w-[1px] bg-white/20" />
                <div className="text-left">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-300">
                    Confidence
                  </p>
                  <p className="text-xl font-black text-emerald-400">{confidence}%</p>
                </div>
              </div>
            ) : (
              <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-xs text-slate-200">
                <p className="font-bold">Awaiting First Evaluation</p>
                <p className="text-[11px] text-slate-300">Complete a Spanish lesson to begin</p>
              </div>
            )}
          </div>

          {/* BRAND-NEW STUDENT COLD-START STATE (Zero fabricated history!) */}
          {totalSessions === 0 ? (
            <div className="border-2 border-dashed border-indigo-200 rounded-3xl p-8 bg-gradient-to-b from-indigo-50/40 to-white text-center flex flex-col items-center gap-y-4">
              <div className="p-4 bg-indigo-100 text-indigo-700 rounded-2xl">
                <Compass className="h-10 w-10" />
              </div>
              <div className="max-w-lg space-y-2">
                <h2 className="text-xl font-extrabold text-neutral-800">
                  No Real Learning Sessions Recorded Yet
                </h2>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Lingo never fabricates placeholder accuracy scores or fake topic history.
                  Complete your first Spanish lesson to generate real performance telemetry
                  and receive your live <strong>Multinomial Logistic Regression</strong> mastery
                  prediction, <strong>K-Means</strong> learner cluster, and personalized study plan.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl pt-2 text-left">
                <div className="bg-white border rounded-2xl p-3.5">
                  <p className="text-xs font-extrabold text-indigo-700">1. Complete a Quiz</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Accuracy, attempts, and response latency are recorded automatically.
                  </p>
                </div>
                <div className="bg-white border rounded-2xl p-3.5">
                  <p className="text-xs font-extrabold text-purple-700">2. Live SML Inference</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Handwritten Logistic Regression &amp; K-Means classify your mastery and cluster.
                  </p>
                </div>
                <div className="bg-white border rounded-2xl p-3.5">
                  <p className="text-xs font-extrabold text-emerald-700">3. Rule-Based Plan</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Receive transparent next-lesson recommendations tailored to your weak topics.
                  </p>
                </div>
              </div>
              <Link href="/learn" className="pt-2">
                <Button size="lg" variant="secondary" className="font-bold gap-x-2">
                  Start Your First Spanish Lesson
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {/* Real Observed Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="border-2 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3.5">
                  <div className="p-3 bg-emerald-100 rounded-xl text-emerald-700">
                    <Target className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider">
                      Avg Quiz Accuracy
                    </p>
                    <p className="text-2xl font-black text-neutral-800">{avgAccuracy}%</p>
                    <p className="text-[11px] text-neutral-500">
                      Across {totalSessions} real {totalSessions === 1 ? "session" : "sessions"}
                    </p>
                  </div>
                </div>

                <div className="border-2 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3.5">
                  <div className="p-3 bg-blue-100 rounded-xl text-blue-700">
                    <Clock className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider">
                      Avg Response Time
                    </p>
                    <p className="text-2xl font-black text-neutral-800">{avgResponseTime}s</p>
                    <p className="text-[11px] text-neutral-500">Per Spanish challenge</p>
                  </div>
                </div>

                <div className="border-2 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-x-3.5">
                  <div className="p-3 bg-purple-100 rounded-xl text-purple-700">
                    <Layers className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider">
                      K-Means Cluster
                    </p>
                    <p className="text-sm font-black text-neutral-800 truncate">
                      {clusterLabel || "Pending ML Server"}
                    </p>
                    <p className="text-[11px] text-neutral-500">Unsupervised grouping</p>
                  </div>
                </div>
              </div>

              {/* Class Probability Distribution from Multinomial Logistic Regression */}
              {latestProbabilities && (
                <div className="border-2 rounded-3xl p-6 bg-white shadow-sm flex flex-col gap-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-extrabold text-neutral-800">
                        Mastery Probability Distribution
                      </h2>
                      <p className="text-xs text-neutral-500">
                        Live Softmax probabilities from primary classifier: <strong>{modelUsed}</strong>
                      </p>
                    </div>
                    {latestClassifiedSession?.isColdStart && (
                      <span className="text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-full">
                        Initial Cold-Start Session
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {(["Beginner", "Intermediate", "Advanced"] as const).map((cls) => {
                      const pct = Math.round((latestProbabilities[cls] ?? 0) * 100);
                      const isWinner = cls === predictedMastery;
                      return (
                        <div
                          key={cls}
                          className={`rounded-2xl p-4 border-2 ${
                            isWinner
                              ? "border-indigo-500 bg-indigo-50/50"
                              : "border-neutral-100 bg-neutral-50/50"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-extrabold text-neutral-700">{cls}</span>
                            <span
                              className={`text-sm font-black ${
                                isWinner ? "text-indigo-700" : "text-neutral-500"
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>
                          <div className="w-full bg-neutral-200/80 h-2.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                cls === "Advanced"
                                  ? "bg-emerald-500"
                                  : cls === "Intermediate"
                                  ? "bg-indigo-500"
                                  : "bg-amber-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Explicit Rule-Based Personalized Recommendation Card */}
              <div className="border-2 border-emerald-200 rounded-3xl p-6 bg-gradient-to-br from-emerald-50/60 via-white to-white shadow-sm flex flex-col gap-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-x-2.5">
                    <div className="p-2 bg-emerald-600 rounded-xl text-white">
                      <TrendingUp className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-neutral-800">
                        Personalized Learning Recommendation
                      </h2>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Rule-Based Application Logic (uses your live ML output + real session history)
                      </p>
                    </div>
                  </div>
                  {latestRecAction && (
                    <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-3 py-1 rounded-full uppercase tracking-wider self-start sm:self-auto">
                      {latestRecAction.replace(/_/g, " ")}
                    </span>
                  )}
                </div>

                <div className="bg-white border rounded-2xl p-4 text-sm text-neutral-700">
                  <p className="text-neutral-600 leading-relaxed">
                    {latestRecRationale ||
                      (predictedMastery && weakestTopic
                        ? `Based on your '${predictedMastery}' classification and observed performance in '${weakestTopic.topic}' (${weakestTopic.accuracy}%), continue practicing on the Learn page to build fluency.`
                        : "Your recent session was saved while the ML engine was offline. Complete another lesson once the Python ML server is active to generate a live rule-based study recommendation.")}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-1">
                  {weakestTopic && (
                    <div className="text-sm">
                      <span className="text-neutral-400 font-bold uppercase text-xs">
                        Priority Focus Topic:{" "}
                      </span>
                      <span className="font-extrabold text-neutral-800">
                        {weakestTopic.topic} ({weakestTopic.accuracy}% avg)
                      </span>
                    </div>
                  )}
                  <Link href="/learn">
                    <Button variant="secondary" className="font-bold gap-x-2">
                      Continue Spanish Learning
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Topic-Wise Performance (Strictly Observed Topics) */}
              <div className="border-2 rounded-3xl p-6 bg-white shadow-sm flex flex-col gap-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-neutral-800 flex items-center gap-x-2">
                    <Award className="h-5 w-5 text-indigo-600" />
                    Practiced Spanish Topics
                  </h2>
                  <span className="text-xs text-neutral-500 font-semibold">
                    {topicStats.length} of 5 curriculum topics attempted
                  </span>
                </div>

                {strongestTopic && weakestTopic && topicStats.length > 1 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-emerald-200 bg-emerald-50/50 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs uppercase font-extrabold text-emerald-700">
                          Strongest Topic
                        </p>
                        <p className="text-lg font-bold text-neutral-800">
                          {strongestTopic.topic}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-emerald-600">
                          {strongestTopic.accuracy}%
                        </p>
                        <p className="text-xs text-neutral-400">
                          {strongestTopic.sessionsCount} sessions
                        </p>
                      </div>
                    </div>

                    <div className="border border-amber-200 bg-amber-50/50 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs uppercase font-extrabold text-amber-700">
                          Needs Most Practice
                        </p>
                        <p className="text-lg font-bold text-neutral-800">
                          {weakestTopic.topic}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-amber-600">
                          {weakestTopic.accuracy}%
                        </p>
                        <p className="text-xs text-neutral-400">
                          {weakestTopic.sessionsCount} sessions
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-y-3">
                  {topicStats.map((item) => (
                    <div key={item.topic} className="flex flex-col gap-y-1">
                      <div className="flex justify-between text-xs font-bold text-neutral-700">
                        <span>
                          {item.topic}{" "}
                          <span className="text-neutral-400 font-normal">
                            ({item.sessionsCount} {item.sessionsCount === 1 ? "session" : "sessions"})
                          </span>
                        </span>
                        <span>{item.accuracy}%</span>
                      </div>
                      <div className="w-full bg-neutral-100 h-2.5 rounded-full overflow-hidden">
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

              {/* Real Session Telemetry Table */}
              <div className="border-2 rounded-3xl p-6 bg-white shadow-sm flex flex-col gap-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-neutral-800">
                    Real Session Telemetry History
                  </h2>
                  <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                    Source: Real Student Records
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-neutral-600">
                    <thead className="bg-neutral-50 uppercase text-[10px] font-extrabold text-neutral-400 border-b">
                      <tr>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Topic</th>
                        <th className="py-2.5 px-3">Accuracy</th>
                        <th className="py-2.5 px-3">Latency</th>
                        <th className="py-2.5 px-3">Attempts</th>
                        <th className="py-2.5 px-3">ML Prediction</th>
                        <th className="py-2.5 px-3">Cluster</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {sessions.slice(0, 12).map((s) => (
                        <tr key={s.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {new Date(s.completedAt).toLocaleDateString()}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-neutral-800">
                            {s.topic}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-emerald-700">
                            {s.accuracy}%
                          </td>
                          <td className="py-2.5 px-3">{s.avgResponseTime}s</td>
                          <td className="py-2.5 px-3">{s.attempts}</td>
                          <td className="py-2.5 px-3">
                            {s.predictedMastery ? (
                              <span
                                className={`inline-flex items-center gap-x-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                  MASTERY_BADGE_STYLES[s.predictedMastery] ||
                                  "bg-neutral-100 text-neutral-700 border-neutral-200"
                                }`}
                              >
                                {s.predictedMastery}
                                {s.confidence !== null && (
                                  <span className="opacity-75">({s.confidence}%)</span>
                                )}
                              </span>
                            ) : (
                              <span className="text-amber-700 font-semibold">ML Offline</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-neutral-600">
                            {s.clusterLabel || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </FeedWrapper>
    </div>
  );
};

export default IntelligencePage;
