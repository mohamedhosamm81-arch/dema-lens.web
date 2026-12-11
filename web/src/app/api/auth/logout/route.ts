import { NextResponse } from "next/server";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";

export async function POST(request: Request) {
  const ip = extractClientIp(request.headers);
  const user = await getCurrentUser();

  if (user) {
    enqueueAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "LOGOUT",
      targetType: "Auth",
      ipAddress: ip,
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
