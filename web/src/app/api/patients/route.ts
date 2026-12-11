import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { generateMrn } from "@/lib/report-id";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const status = searchParams.get("status") ?? "active"; // active | archived | needs_review | all

  const where: Record<string, unknown> = {};
  if (auth.user.role === "DOCTOR") {
    where.doctorId = auth.user.id;
  }

  if (status === "active") {
    where.isArchived = false;
  } else if (status === "archived") {
    where.isArchived = true;
  } else if (status === "needs_review") {
    where.isArchived = false;
    where.analyses = { some: { reviewStatus: "PENDING" } };
  }

  if (q) {
    where.OR = [
      { fullName: { contains: q, mode: "insensitive" } },
      { mrn: { contains: q, mode: "insensitive" } },
    ];
  }

  const patients = await prisma.patient.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: {
      doctor: { select: { id: true, name: true, email: true } },
      analyses: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          reportId: true,
          aiTopLabel: true,
          aiConfidence: true,
          aiRiskLevel: true,
          reviewStatus: true,
          createdAt: true,
        },
      },
      _count: { select: { analyses: true } },
    },
  });

  return NextResponse.json({ patients });
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["DOCTOR", "ADMIN"]);
  if ("error" in auth) return auth.error;
  const ip = extractClientIp(request.headers);

  let body: {
    fullName?: string;
    mrn?: string;
    age?: number | null;
    sex?: string | null;
    skinToneIndex?: number;
    notes?: string;
    doctorId?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const fullName = (body.fullName ?? "").trim();
  if (!fullName) {
    return NextResponse.json({ error: "Patient full name is required." }, { status: 400 });
  }

  const targetDoctorId =
    auth.user.role === "ADMIN" && body.doctorId ? body.doctorId : auth.user.id;

  const mrn = (body.mrn ?? "").trim() || generateMrn();
  const skinToneIndex = Math.min(6, Math.max(1, Number(body.skinToneIndex ?? 2)));

  try {
    const patient = await prisma.patient.create({
      data: {
        fullName,
        mrn,
        age: body.age ?? null,
        sex: body.sex ?? null,
        skinToneIndex,
        notes: body.notes?.trim() || null,
        doctorId: targetDoctorId,
      },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "PATIENT_CREATE",
      targetType: "Patient",
      targetId: patient.id,
      details: { mrn: patient.mrn },
      ipAddress: ip,
    });

    return NextResponse.json({ patient }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "MRN already exists or invalid doctor." }, { status: 409 });
  }
}
