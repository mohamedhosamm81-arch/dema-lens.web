import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { checkLoginRateLimit, clearLoginRateLimit, recordFailedLogin } from "@/lib/rate-limit";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const ip = extractClientIp(request.headers);
  let body: { email?: string; password?: string };
  try {
    body = (await request.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  const rateKey = `${ip}:${email}`;
  const limit = await checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    await writeAuditLog({
      actorEmail: email,
      actorRole: "UNKNOWN",
      action: "LOGIN_RATE_LIMITED",
      targetType: "Auth",
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user ? await verifyPassword(user.passwordHash, password) : false;

  if (!user || !valid) {
    const after = await recordFailedLogin(rateKey);
    await writeAuditLog({
      actorId: user?.id ?? null,
      actorEmail: email,
      actorRole: user?.role ?? "UNKNOWN",
      action: "LOGIN_FAILED",
      targetType: "Auth",
      ipAddress: ip,
    });
    if (!after.allowed) {
      return NextResponse.json(
        { error: `Too many failed attempts. Try again in ${after.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(after.retryAfterSeconds) } },
      );
    }
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  if (!user.isActive) {
    await writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "LOGIN_BLOCKED_INACTIVE",
      targetType: "Auth",
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: "This account has been deactivated. Contact your administrator." },
      { status: 403 },
    );
  }

  const [, { rawToken, expiresAt }] = await Promise.all([
    clearLoginRateLimit(rateKey),
    createSession(user.id),
    writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "LOGIN_SUCCESS",
      targetType: "Auth",
      ipAddress: ip,
    }),
  ]);

  const res = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      specialty: user.specialty,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    },
  });

  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.APP_BASE_URL || "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });

  return res;
}
