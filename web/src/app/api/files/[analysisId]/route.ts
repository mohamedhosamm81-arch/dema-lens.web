import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { readScanImage } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ analysisId: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { analysisId } = await context.params;
  const ip = extractClientIp(request.headers);

  // Single query checking both image path & doctor ownership
  const analysis = await prisma.analysis.findUnique({
    where: { id: analysisId },
    select: {
      id: true,
      patientId: true,
      imagePath: true,
      patient: { select: { doctorId: true } },
    },
  });
  if (!analysis) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  if (auth.user.role === "DOCTOR" && analysis.patient.doctorId !== auth.user.id) {
    enqueueAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "UNAUTHORIZED_PATIENT_ACCESS",
      targetType: "Patient",
      targetId: analysis.patientId,
      ipAddress: ip,
    });
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const file = await readScanImage(analysis.imagePath);
  if (!file) {
    return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  }

  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "FILE_ACCESS",
    targetType: "Analysis",
    targetId: analysisId,
    ipAddress: ip,
  });

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "private, max-age=3600, immutable",
    },
  });
}
