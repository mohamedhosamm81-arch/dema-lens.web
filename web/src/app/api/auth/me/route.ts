import { NextResponse } from "next/server";
import { createSignedSession, requireApiSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ user: auth.user });
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const ip = extractClientIp(request.headers);

  let body: { name?: string; specialty?: string };
  try {
    body = (await request.json()) as { name?: string; specialty?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  const specialty = (body.specialty ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "Name is required." }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: auth.user.id },
    data: {
      name,
      specialty: specialty || auth.user.specialty,
    },
    select: {
      id: true,
      email: true,
      name: true,
      specialty: true,
      role: true,
      mustChangePassword: true,
    },
  });

  const { rawToken, expiresAt } = createSignedSession({
    id: updated.id,
    email: updated.email,
    name: updated.name,
    specialty: updated.specialty,
    role: updated.role,
    mustChangePassword: updated.mustChangePassword,
  });

  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PROFILE_UPDATED",
    targetType: "User",
    targetId: auth.user.id,
    ipAddress: ip,
  });

  const res = NextResponse.json({ user: updated });
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1" || (process.env.APP_BASE_URL || "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
  return res;
}
