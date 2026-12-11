import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { invalidateCache } from "@/lib/cache";
import { buildInferenceUrl } from "@/lib/inference";
import { prisma } from "@/lib/prisma";
import { generateReportId } from "@/lib/report-id";
import { getSystemSettings } from "@/lib/settings-cache";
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

async function fetchInferenceWithRetry(
  url: URL,
  buffer: Buffer,
  mimeType: string,
  filename: string,
  confidenceThreshold: number,
  inferenceKey: string,
): Promise<Response> {
  const maxAttempts = 2;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const forward = new FormData();
    forward.append(
      "file",
      new Blob([new Uint8Array(buffer)], { type: mimeType }),
      filename,
    );
    forward.append("confidence_threshold", String(confidenceThreshold));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: inferenceKey ? { "X-Inference-Key": inferenceKey } : undefined,
        body: forward,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status < 500 || attempt === maxAttempts) {
        return res;
      }
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt === maxAttempts) throw err;
    }
  }
  throw lastErr;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { id: patientId } = await context.params;
  const ip = extractClientIp(request.headers);

  // Run form parse, patient access check, and cached system settings in parallel
  const [formData, access, setting] = await Promise.all([
    request.formData(),
    requirePatientAccess(patientId, auth.user, ip),
    getSystemSettings(),
  ]);

  if ("error" in access) return access.error;

  const bodyLocation = String(formData.get("bodyLocation") ?? "").trim();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File);

  if (!bodyLocation) {
    return NextResponse.json({ error: "Body location is required." }, { status: 400 });
  }
  if (files.length === 0) {
    return NextResponse.json({ error: "At least one lesion image is required." }, { status: 400 });
  }

  const confidenceThreshold = setting.confidenceThreshold;
  const inferenceKey = process.env.INFERENCE_API_KEY || "";

  const createdAnalyses = [];

  for (const file of files) {
    const { relativePath, buffer } = await saveScanImage(file);

    const res = await fetchInferenceWithRetry(
      buildInferenceUrl("predict"),
      buffer,
      file.type || "image/jpeg",
      file.name || "scan.jpg",
      confidenceThreshold,
      inferenceKey,
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Inference service error (${res.status}): ${errText}` },
        { status: 502 },
      );
    }

    const pred = (await res.json()) as InferenceResponse;
    const top1 = pred.top3[0];
    const modelVersion = setting.modelVersion || pred.modelVersion || "dinov2-31c-v1.0.0";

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

    enqueueAuditLog({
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

  invalidateCache(`patients:list:${access.patient.doctorId}`);
  invalidateCache("patients:list:ADMIN");
  invalidateCache(`doctor:dash:${access.patient.doctorId}`);
  invalidateCache(`pdf:patient:${patientId}`);
  invalidateCache("admin:analytics");

  return NextResponse.json({ analyses: createdAnalyses }, { status: 201 });
}
