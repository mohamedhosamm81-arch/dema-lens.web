import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { getCached, setCached } from "@/lib/cache";
import { buildPatientFilePdf, type PdfPredictionItem } from "@/lib/pdf-reports";
import { prisma } from "@/lib/prisma";
import { generateReportId } from "@/lib/report-id";

interface CachedPatientPdf {
  bytes: Uint8Array;
  fileReportId: string;
  mrn: string;
  doctorId: string;
  analysisCount: number;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id: patientId } = await context.params;
  const ip = extractClientIp(request.headers);

  const cacheKey = `pdf:patient:${patientId}`;
  let cached = getCached<CachedPatientPdf>(cacheKey);

  if (!cached) {
    const [access, analyses] = await Promise.all([
      requirePatientAccess(patientId, auth.user, ip),
      prisma.analysis.findMany({
        where: { patientId },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    if ("error" in access) return access.error;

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

    cached = {
      bytes: new Uint8Array(pdfBuffer),
      fileReportId,
      mrn: access.patient.mrn,
      doctorId: access.patient.doctorId,
      analysisCount: analyses.length,
    };
    setCached(cacheKey, cached, 5 * 60 * 1000);
  } else if (auth.user.role === "DOCTOR" && cached.doctorId !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PDF_EXPORT",
    targetType: "Patient",
    targetId: patientId,
    details: { reportId: cached.fileReportId, analysisCount: cached.analysisCount },
    ipAddress: ip,
  });

  return new NextResponse(Buffer.from(cached.bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DermaLens-${cached.mrn}-${cached.fileReportId}.pdf"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}
