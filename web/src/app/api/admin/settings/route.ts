import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;

  const settings = await prisma.systemSetting.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      confidenceThreshold: 0.5,
      modelVersion: process.env.MODEL_VERSION || "dinov2-31c-v1.0.0",
    },
  });

  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;
  const ip = extractClientIp(request.headers);

  let body: { confidenceThreshold?: number; modelVersion?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const threshold = Number(body.confidenceThreshold ?? 0.5);
  if (Number.isNaN(threshold) || threshold < 0.05 || threshold > 0.99) {
    return NextResponse.json(
      { error: "Confidence threshold must be between 0.05 and 0.99." },
      { status: 400 },
    );
  }

  const modelVersion = (body.modelVersion ?? "dinov2-31c-v1.0.0").trim();
  if (!modelVersion) {
    return NextResponse.json({ error: "Model version cannot be empty." }, { status: 400 });
  }

  const settings = await prisma.systemSetting.upsert({
    where: { id: "singleton" },
    update: {
      confidenceThreshold: threshold,
      modelVersion,
      updatedById: auth.user.id,
    },
    create: {
      id: "singleton",
      confidenceThreshold: threshold,
      modelVersion,
      updatedById: auth.user.id,
    },
  });

  await writeAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "SETTINGS_UPDATE",
    targetType: "SystemSetting",
    targetId: "singleton",
    details: { confidenceThreshold: threshold, modelVersion },
    ipAddress: ip,
  });

  return NextResponse.json({ settings });
}
