import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/admin";
import { checkMLHealth, getMLAnalyticsSummary } from "@/lib/ml-client";
import { getAllRealLearningSessionsForAdmin } from "@/db/queries";

export async function GET() {
  const admin = await isAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized: Admin access required." }, { status: 401 });
  }

  const [healthRes, summaryRes, realSessions] = await Promise.all([
    checkMLHealth(),
    getMLAnalyticsSummary(),
    getAllRealLearningSessionsForAdmin(100).catch(() => []),
  ]);

  // Compute aggregate stats for real student sessions (strictly separate from synthetic data)
  const uniqueRealStudents = new Set(realSessions.map((s) => s.userId)).size;
  const avgRealAccuracy =
    realSessions.length > 0
      ? Math.round(
          realSessions.reduce((sum, s) => sum + s.accuracy, 0) / realSessions.length
        )
      : null;

  const realMasteryDist: Record<string, number> = {
    Beginner: 0,
    Intermediate: 0,
    Advanced: 0,
    Unclassified: 0,
  };
  for (const s of realSessions) {
    if (s.predictedMastery && s.predictedMastery in realMasteryDist) {
      realMasteryDist[s.predictedMastery] += 1;
    } else {
      realMasteryDist.Unclassified += 1;
    }
  }

  return NextResponse.json({
    mlBackendConnected: healthRes.ok && summaryRes.ok,
    mlHealth: healthRes.ok ? healthRes.data : null,
    mlError: !healthRes.ok ? healthRes.error : !summaryRes.ok ? summaryRes.error : null,
    summary: summaryRes.ok ? summaryRes.data : null,
    realStudentData: {
      dataSource: "real_student_sessions",
      totalSessions: realSessions.length,
      uniqueStudents: uniqueRealStudents,
      avgAccuracyPct: avgRealAccuracy,
      masteryDistribution: realMasteryDist,
      recentSessions: realSessions.slice(0, 25),
    },
  });
}
