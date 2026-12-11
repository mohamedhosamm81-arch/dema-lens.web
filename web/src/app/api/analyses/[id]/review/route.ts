import { NextResponse } from "next/server";
import { ReviewStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { invalidateCache } from "@/lib/cache";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id: analysisId } = await context.params;
  const ip = extractClientIp(request.headers);

  let body: {
    decision?: "CONFIRMED" | "OVERRIDDEN";
    doctorDecisionLabel?: string;
    doctorNotes?: string;
  };
  let analysis: {
    id: string;
    patientId: string;
    aiTopLabel: string;
    patient: { doctorId: string };
  } | null;

  try {
    [body, analysis] = await Promise.all([
      request.json() as Promise<typeof body>,
      prisma.analysis.findUnique({
        where: { id: analysisId },
        select: {
          id: true,
          patientId: true,
          aiTopLabel: true,
          patient: { select: { doctorId: true } },
        },
      }),
    ]);
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!analysis) {
    return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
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

  const decision = body.decision === "OVERRIDDEN" ? ReviewStatus.OVERRIDDEN : ReviewStatus.CONFIRMED;
  const decisionLabel =
    decision === ReviewStatus.CONFIRMED
      ? analysis.aiTopLabel
      : (body.doctorDecisionLabel ?? "").trim();

  if (!decisionLabel) {
    return NextResponse.json(
      { error: "Clinician diagnosis label is required when overriding." },
      { status: 400 },
    );
  }

  const updated = await prisma.analysis.update({
    where: { id: analysisId },
    data: {
      reviewStatus: decision,
      doctorDecisionLabel: decisionLabel,
      doctorNotes: body.doctorNotes?.trim() || null,
      reviewedAt: new Date(),
      reviewedById: auth.user.id,
    },
  });

  invalidateCache(`patients:list:${analysis.patient.doctorId}`);
  invalidateCache("patients:list:ADMIN");
  invalidateCache(`pdf:analysis:${analysisId}`);
  invalidateCache(`pdf:patient:${analysis.patientId}`);
  invalidateCache(`doctor:dash:${analysis.patient.doctorId}`);
  invalidateCache("admin:analytics");

  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "ANALYSIS_REVIEW",
    targetType: "Analysis",
    targetId: analysisId,
    details: {
      reviewStatus: decision,
      aiTopLabel: analysis.aiTopLabel,
      doctorDecisionLabel: decisionLabel,
    },
    ipAddress: ip,
  });

  return NextResponse.json({ analysis: updated });
}
