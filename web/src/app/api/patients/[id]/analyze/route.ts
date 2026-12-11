import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { generateReportId } from "@/lib/report-id";
import { saveScanImage } from "@/lib/storage";

interface PredictionItem {
  index: number;
  id: string;
  displayName: string;
  probability: number;
  riskLevel: string;
  riskBadge: string;
  summary: string;
}

interface InferenceResponse {
  top3: PredictionItem[];
  allPredictions: PredictionItem[];
  isUncertain: boolean;
  attentionGrid?: number[];
  inferenceMs: number;
  modelVersion: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id: patientId } = await context.params;
  const ip = extractClientIp(request.headers);

  const access = await requirePatientAccess(patientId, auth.user, ip);
  if ("error" in access) return access.error;

  const formData = await request.formData();
  const bodyLocation = String(formData.get("bodyLocation") ?? "").trim();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File);

  if (!bodyLocation) {
    return NextResponse.json({ error: "Body location is required." }, { status: 400 });
  }
  if (files.length === 0) {
    return NextResponse.json({ error: "At least one lesion image is required." }, { status: 400 });
  }

  const setting = await prisma.systemSetting.findUnique({ where: { id: "singleton" } });
  const confidenceThreshold = setting?.confidenceThreshold ?? 0.5;
  const inferenceUrl = process.env.INFERENCE_URL || "http://localhost:8000";
  const inferenceKey = process.env.INFERENCE_API_KEY || "";

  const createdAnalyses = [];

  for (const file of files) {
    const { relativePath, buffer } = await saveScanImage(file);

    const forward = new FormData();
    forward.append(
      "file",
      new Blob([new Uint8Array(buffer)], { type: file.type || "image/jpeg" }),
      file.name || "scan.jpg",
    );
    forward.append("confidence_threshold", String(confidenceThreshold));

    const res = await fetch(`${inferenceUrl}/predict`, {
      method: "POST",
      headers: inferenceKey ? { "X-Inference-Key": inferenceKey } : undefined,
      body: forward,
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Inference service error (${res.status}): ${errText}` },
        { status: 502 },
      );
    }

    const pred = (await res.json()) as InferenceResponse;
    const top1 = pred.top3[0];
    const modelVersion = setting?.modelVersion || pred.modelVersion || "dinov2-31c-v1.0.0";

    const analysis = await prisma.analysis.create({
      data: {
        reportId: generateReportId(),
        patientId,
        doctorId: access.patient.doctorId,
        bodyLocation,
        imagePath: relativePath,
        aiTopClassIndex: top1.index,
        aiTopLabel: top1.displayName,
        aiConfidence: top1.probability,
        aiRiskLevel: top1.riskLevel,
        aiPredictionsJson: pred.top3 as unknown as object,
        attentionMapJson: pred.attentionGrid ? (pred.attentionGrid as unknown as object) : undefined,
        isUncertain: pred.isUncertain,
        modelVersion,
        inferenceMs: pred.inferenceMs,
      },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "ANALYSIS_CREATE",
      targetType: "Analysis",
      targetId: analysis.id,
      details: {
        patientId,
        reportId: analysis.reportId,
        bodyLocation,
        aiTopLabel: analysis.aiTopLabel,
        modelVersion,
      },
      ipAddress: ip,
    });

    createdAnalyses.push({
      ...analysis,
      allPredictions: pred.allPredictions,
    });
  }

  return NextResponse.json({ analyses: createdAnalyses }, { status: 201 });
}
