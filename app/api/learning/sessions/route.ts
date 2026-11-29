import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import { getUserLearningSessions, getUserQuestionAttempts } from "@/db/queries";
import { recordLearningSession } from "@/actions/learning-session";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const sessionIdParam = searchParams.get("sessionId");
  const sessionId = sessionIdParam ? Number(sessionIdParam) : undefined;

  const [sessions, attempts] = await Promise.all([
    getUserLearningSessions(),
    getUserQuestionAttempts(
      sessionId && Number.isFinite(sessionId) ? sessionId : undefined
    ),
  ]);

  return NextResponse.json({
    userId,
    sessions,
    questionAttempts: attempts,
  });
}

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    if (!body || typeof body.lessonId !== "number" || typeof body.totalChallenges !== "number") {
      return NextResponse.json(
        { error: "Invalid request: lessonId and totalChallenges are required." },
        { status: 400 }
      );
    }

    const result = await recordLearningSession({
      sessionKey: typeof body.sessionKey === "string" ? body.sessionKey : undefined,
      lessonId: body.lessonId,
      totalChallenges: body.totalChallenges,
      attemptedChallenges:
        typeof body.attemptedChallenges === "number" ? body.attemptedChallenges : undefined,
      correctChallenges: Number(body.correctChallenges ?? 0),
      attempts: Number(body.attempts ?? 1),
      avgResponseTime: Number(body.avgResponseTime ?? 15),
      questionAttempts: Array.isArray(body.questionAttempts) ? body.questionAttempts : undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to record session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
