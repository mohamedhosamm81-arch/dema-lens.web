import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { getCached, setCached } from "@/lib/cache";
import { buildSingleAnalysisPdf, type PdfPredictionItem } from "@/lib/pdf-reports";
import { prisma } from "@/lib/prisma";

interface CachedSinglePdf {
  bytes: Uint8Array;
  reportId: string;
  patientId: string;
  doctorId: string;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const ip = extractClientIp(request.headers);

  const cacheKey = `pdf:analysis:${id}`;
  let cached = getCached<CachedSinglePdf>(cacheKey);

  if (!cached) {
    const analysis = await prisma.analysis.findUnique({
      where: { id },
      include: {
        patient: {
          include: {
            doctor: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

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

    const buf = await buildSingleAnalysisPdf(
      {
        fullName: analysis.patient.fullName,
        mrn: analysis.patient.mrn,
        age: analysis.patient.age,
        sex: analysis.patient.sex,
        skinToneIndex: analysis.patient.skinToneIndex,
        doctorName: analysis.patient.doctor.name,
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

    cached = {
      bytes: new Uint8Array(buf),
      reportId: analysis.reportId,
      patientId: analysis.patientId,
      doctorId: analysis.patient.doctorId,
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
    targetType: "Analysis",
    targetId: id,
    details: { reportId: cached.reportId },
    ipAddress: ip,
  });

  return new NextResponse(Buffer.from(cached.bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DermaLens-${cached.reportId}.pdf"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}
