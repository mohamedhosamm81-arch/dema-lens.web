import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { invalidateCache } from "@/lib/cache";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;
  const { id: patientId } = await context.params;
  const ip = extractClientIp(request.headers);

  let body: { doctorId?: string };
  try {
    body = (await request.json()) as { doctorId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const targetDoctorId = body.doctorId ?? "";
  const [doctor, patient] = await Promise.all([
    prisma.user.findUnique({ where: { id: targetDoctorId } }),
    prisma.patient.findUnique({ where: { id: patientId } }),
  ]);

  if (!doctor || doctor.role !== Role.DOCTOR || !doctor.isActive) {
    return NextResponse.json({ error: "Active target doctor not found." }, { status: 400 });
  }
  if (!patient) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }

  const previousDoctorId = patient.doctorId;
  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.patient.update({
      where: { id: patientId },
      data: { doctorId: targetDoctorId },
    });
    await tx.analysis.updateMany({
      where: { patientId },
      data: { doctorId: targetDoctorId },
    });
    return p;
  });

  invalidateCache(`doctor:dash:${previousDoctorId}`);
  invalidateCache(`doctor:dash:${targetDoctorId}`);
  invalidateCache(`pdf:patient:${patientId}`);

  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PATIENT_REASSIGN",
    targetType: "Patient",
    targetId: patientId,
    details: { previousDoctorId, newDoctorId: targetDoctorId },
    ipAddress: ip,
  });

  return NextResponse.json({ patient: updated });
}
