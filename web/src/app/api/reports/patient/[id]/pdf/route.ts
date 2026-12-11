import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { buildPatientFilePdf, type PdfPredictionItem } from "@/lib/pdf-reports";
import { prisma } from "@/lib/prisma";
import { generateReportId } from "@/lib/report-id";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id: patientId } = await context.params;
  const ip = extractClientIp(request.headers);

  const access = await requirePatientAccess(patientId, auth.user, ip);
  if ("error" in access) return access.error;

  const analyses = await prisma.analysis.findMany({
    where: { patientId },
    orderBy: { createdAt: "desc" },
  });

  const fileReportId = generateReportId();
  const pdfBuffer = await buildPatientFilePdf(
    {
      fullName: access.patient.fullName,
      mrn: access.patient.mrn,
      age: access.patient.age,
      sex: access.patient.sex,
      skinToneIndex: access.patient.skinToneIndex,
      doctorName: access.patient.doctor.name,
    },
    analyses.map((a) => ({
      reportId: a.reportId,
      bodyLocation: a.bodyLocation,
      imagePath: a.imagePath,
      aiTopLabel: a.aiTopLabel,
      aiConfidence: a.aiConfidence,
      aiRiskLevel: a.aiRiskLevel,
      isUncertain: a.isUncertain,
      modelVersion: a.modelVersion,
      reviewStatus: a.reviewStatus,
      doctorDecisionLabel: a.doctorDecisionLabel,
      doctorNotes: a.doctorNotes,
      createdAt: a.createdAt,
      predictions: (a.aiPredictionsJson as unknown as PdfPredictionItem[]) ?? [],
    })),
    fileReportId,
  );

  await writeAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PDF_EXPORT",
    targetType: "Patient",
    targetId: patientId,
    details: { reportId: fileReportId, analysisCount: analyses.length },
    ipAddress: ip,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DermaLens-${access.patient.mrn}-${fileReportId}.pdf"`,
    },
  });
}
