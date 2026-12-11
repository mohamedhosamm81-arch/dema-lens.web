import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { buildSingleAnalysisPdf, type PdfPredictionItem } from "@/lib/pdf-reports";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const ip = extractClientIp(request.headers);

  const analysis = await prisma.analysis.findUnique({ where: { id } });
  if (!analysis) {
    return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
  }

  const access = await requirePatientAccess(analysis.patientId, auth.user, ip);
  if ("error" in access) return access.error;

  const pdfBuffer = await buildSingleAnalysisPdf(
    {
      fullName: access.patient.fullName,
      mrn: access.patient.mrn,
      age: access.patient.age,
      sex: access.patient.sex,
      skinToneIndex: access.patient.skinToneIndex,
      doctorName: access.patient.doctor.name,
    },
    {
      reportId: analysis.reportId,
      bodyLocation: analysis.bodyLocation,
      imagePath: analysis.imagePath,
      aiTopLabel: analysis.aiTopLabel,
      aiConfidence: analysis.aiConfidence,
      aiRiskLevel: analysis.aiRiskLevel,
      isUncertain: analysis.isUncertain,
      modelVersion: analysis.modelVersion,
      reviewStatus: analysis.reviewStatus,
      doctorDecisionLabel: analysis.doctorDecisionLabel,
      doctorNotes: analysis.doctorNotes,
      createdAt: analysis.createdAt,
      predictions: (analysis.aiPredictionsJson as unknown as PdfPredictionItem[]) ?? [],
    },
  );

  await writeAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PDF_EXPORT",
    targetType: "Analysis",
    targetId: analysis.id,
    details: { reportId: analysis.reportId },
    ipAddress: ip,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DermaLens-${analysis.reportId}.pdf"`,
    },
  });
}
