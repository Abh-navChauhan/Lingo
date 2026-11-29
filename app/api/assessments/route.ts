import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import db from "@/db/drizzle";
import { independentAssessments } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import {
  getAllIndependentAssessmentsForAdmin,
  getUserIndependentAssessments,
} from "@/db/queries";

const VALID_MASTERY = new Set(["Beginner", "Intermediate", "Advanced"]);
const VALID_TYPES = new Set(["unit_exam", "placement_quiz", "instructor_rubric"]);

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = await isAdmin();
  const records = admin
    ? await getAllIndependentAssessmentsForAdmin(100)
    : await getUserIndependentAssessments();

  return NextResponse.json({
    scope: admin ? "admin_all" : "student_self",
    labelSource: "independent_assessment",
    records,
  });
}

export async function POST(req: NextRequest) {
  const { userId: actorId } = await auth();
  if (!actorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = await isAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Forbidden: Only authorized educators or administrators may record independent assessment outcomes." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const targetUserId = String(body.userId || "").trim();
    const topic = String(body.topic || "Spanish Basics").trim();
    const assessmentType = String(body.assessmentType || "instructor_rubric").trim();
    const outcomeMastery = String(body.outcomeMastery || "").trim();
    const scorePct = Number(body.scorePct);
    const notes = body.notes ? String(body.notes) : null;
    const assessedAt = body.assessedAt ? new Date(body.assessedAt) : new Date();

    if (!targetUserId) {
      return NextResponse.json({ error: "userId is required." }, { status: 400 });
    }
    if (!VALID_MASTERY.has(outcomeMastery)) {
      return NextResponse.json(
        { error: "outcomeMastery must be Beginner, Intermediate, or Advanced." },
        { status: 400 }
      );
    }
    if (!VALID_TYPES.has(assessmentType)) {
      return NextResponse.json(
        { error: "assessmentType must be unit_exam, placement_quiz, or instructor_rubric." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(scorePct) || scorePct < 0 || scorePct > 100) {
      return NextResponse.json(
        { error: "scorePct must be between 0 and 100." },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(independentAssessments)
      .values({
        userId: targetUserId,
        topic,
        assessmentType,
        outcomeMastery,
        scorePct: Math.round(scorePct),
        notes,
        recordedByUserId: actorId,
        dataSource: "real_student",
        labelSource: "independent_assessment",
        assessedAt,
      })
      .returning();

    return NextResponse.json({ assessment: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
