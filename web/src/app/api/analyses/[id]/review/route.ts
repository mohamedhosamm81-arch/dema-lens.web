import { NextResponse } from "next/server";
import { ReviewStatus } from "@prisma/client";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id: analysisId } = await context.params;
  const ip = extractClientIp(request.headers);

  const analysis = await prisma.analysis.findUnique({ where: { id: analysisId } });
  if (!analysis) {
    return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
  }

  const access = await requirePatientAccess(analysis.patientId, auth.user, ip);
  if ("error" in access) return access.error;

  let body: {
    decision?: "CONFIRMED" | "OVERRIDDEN";
    doctorDecisionLabel?: string;
    doctorNotes?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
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

  await writeAuditLog({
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
