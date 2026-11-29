import { NextRequest, NextResponse } from "next/server";

import { isAdmin } from "@/lib/admin";
import { evaluateSessionWithML } from "@/lib/ml-client";

export async function POST(req: NextRequest) {
  const admin = await isAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized: Admin access required." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const res = await evaluateSessionWithML(body);

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 503 });
    }

    return NextResponse.json(res.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
