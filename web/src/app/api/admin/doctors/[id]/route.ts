import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { clearUserRevocation, invalidateCache, markUserRevoked } from "@/lib/cache";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const ip = extractClientIp(request.headers);

  let body: { isActive?: boolean; resetPassword?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role !== Role.DOCTOR) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  let action = "DOCTOR_UPDATE";

  if (body.isActive !== undefined) {
    data.isActive = body.isActive;
    action = body.isActive ? "DOCTOR_REACTIVATE" : "DOCTOR_DEACTIVATE";
    if (!body.isActive) {
      markUserRevoked(id);
    } else {
      clearUserRevocation(id);
    }
  }

  if (body.resetPassword !== undefined) {
    if (body.resetPassword.length < 4) {
      return NextResponse.json({ error: "Password must be at least 4 characters." }, { status: 400 });
    }
    data.passwordHash = await hashPassword(body.resetPassword);
    data.mustChangePassword = true;
    action = "DOCTOR_RESET_PW";
    markUserRevoked(id);
  }

  const updated = await prisma.user.update({
    where: { id },
    data,
    select: {
      id: true,
      email: true,
      name: true,
      specialty: true,
      isActive: true,
      mustChangePassword: true,
    },
  });

  invalidateCache("admin:analytics");
  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action,
    targetType: "User",
    targetId: id,
    details: { email: updated.email, isActive: updated.isActive },
    ipAddress: ip,
  });

  return NextResponse.json({ doctor: updated });
}
