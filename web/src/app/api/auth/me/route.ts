import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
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

  await writeAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PROFILE_UPDATED",
    targetType: "User",
    targetId: auth.user.id,
    ipAddress: ip,
  });

  return NextResponse.json({ user: updated });
}
