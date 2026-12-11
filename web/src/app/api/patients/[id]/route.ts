import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { invalidateCache } from "@/lib/cache";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const ip = extractClientIp(request.headers);

  const [access, analyses] = await Promise.all([
    requirePatientAccess(id, auth.user, ip),
    prisma.analysis.findMany({
      where: { patientId: id },
      orderBy: { createdAt: "desc" },
      include: {
        reviewedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  if ("error" in access) return access.error;

  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PATIENT_VIEW",
    targetType: "Patient",
    targetId: id,
    ipAddress: ip,
  });

  return NextResponse.json({ patient: access.patient, analyses });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const ip = extractClientIp(request.headers);

  const access = await requirePatientAccess(id, auth.user, ip);
  if ("error" in access) return access.error;

  let body: {
    fullName?: string;
    age?: number | null;
    sex?: string | null;
    skinToneIndex?: number;
    notes?: string | null;
    isArchived?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const updated = await prisma.patient.update({
    where: { id },
    data: {
      fullName: body.fullName !== undefined ? body.fullName.trim() : undefined,
      age: body.age !== undefined ? body.age : undefined,
      sex: body.sex !== undefined ? body.sex : undefined,
      skinToneIndex:
        body.skinToneIndex !== undefined
          ? Math.min(6, Math.max(1, Number(body.skinToneIndex)))
          : undefined,
      notes: body.notes !== undefined ? body.notes : undefined,
      isArchived: body.isArchived !== undefined ? body.isArchived : undefined,
    },
  });

  invalidateCache(`patients:list:${updated.doctorId}`);
  invalidateCache("patients:list:ADMIN");
  invalidateCache(`doctor:dash:${updated.doctorId}`);
  invalidateCache(`pdf:patient:${id}`);
  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: body.isArchived !== undefined ? "PATIENT_ARCHIVE" : "PATIENT_EDIT",
    targetType: "Patient",
    targetId: id,
    details: { isArchived: updated.isArchived },
    ipAddress: ip,
  });

  return NextResponse.json({ patient: updated });
}
