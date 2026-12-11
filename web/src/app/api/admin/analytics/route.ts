import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { getAdminAnalytics } from "@/lib/analytics-cache";

export async function GET() {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;

  const analytics = await getAdminAnalytics();
  return NextResponse.json({ analytics });
}
