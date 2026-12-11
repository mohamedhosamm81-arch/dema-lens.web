import { NextResponse } from "next/server";
import { createSignedSession, requireApiSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const ip = extractClientIp(request.headers);

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = (await request.json()) as { currentPassword?: string; newPassword?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const currentPassword = body.currentPassword ?? "";
  const newPassword = body.newPassword ?? "";

  const strengthErr = validatePasswordStrength(newPassword);
  if (strengthErr) {
    return NextResponse.json({ error: strengthErr }, { status: 400 });
  }

  const dbUser = await prisma.user.findUnique({ where: { id: auth.user.id } });
  if (!dbUser || !(await verifyPassword(dbUser.passwordHash, currentPassword))) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  }

  const newHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: dbUser.id },
    data: { passwordHash: newHash, mustChangePassword: false },
  });

  const { rawToken, expiresAt } = createSignedSession({
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    specialty: dbUser.specialty,
    role: dbUser.role,
    mustChangePassword: false,
  });

  enqueueAuditLog({
    actorId: dbUser.id,
    actorEmail: dbUser.email,
    actorRole: dbUser.role,
    action: "PASSWORD_CHANGED",
    targetType: "User",
    targetId: dbUser.id,
    ipAddress: ip,
  });

  const res = NextResponse.json({ ok: true, role: dbUser.role });
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1" || (process.env.APP_BASE_URL || "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
  return res;
}
