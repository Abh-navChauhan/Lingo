import { NextRequest, NextResponse } from "next/server";

import { isAdmin } from "@/lib/admin";
import { getMLDatasetPage } from "@/lib/ml-client";

export async function GET(req: NextRequest) {
  const admin = await isAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized: Admin access required." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get("limit") || "15");
  const offset = Number(searchParams.get("offset") || "0");
  const topic = searchParams.get("topic") || undefined;
  const mastery = searchParams.get("mastery") || undefined;

  const res = await getMLDatasetPage({ limit, offset, topic, mastery });
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 503 });
  }

  return NextResponse.json(res.data);
}
