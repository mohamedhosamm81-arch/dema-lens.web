import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { destroySessionByToken, getCurrentUser, SESSION_COOKIE_NAME } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const ip = extractClientIp(request.headers);
  const user = await getCurrentUser();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  await destroySessionByToken(token);

  if (user) {
    await writeAuditLog({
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
