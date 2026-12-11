import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { enqueueAuditLog, extractClientIp } from "@/lib/audit";
import { invalidateCache } from "@/lib/cache";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;

  const doctors = await prisma.user.findMany({
    where: { role: Role.DOCTOR },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      name: true,
      specialty: true,
      isActive: true,
      mustChangePassword: true,
      createdAt: true,
      _count: {
        select: { patients: true, analyses: true },
      },
    },
  });

  return NextResponse.json({ doctors });
}

export async function POST(request: Request) {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;
  const ip = extractClientIp(request.headers);

  let body: { email?: string; name?: string; specialty?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const name = (body.name ?? "").trim();
  const specialty = (body.specialty ?? "Dermatology").trim();
  const password = body.password ?? "";

  if (!email || !name) {
    return NextResponse.json({ error: "Name and username/email are required." }, { status: 400 });
  }

  if (password.length < 4) {
    return NextResponse.json({ error: "Password must be at least 4 characters." }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "Username or email already exists." }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const doctor = await prisma.user.create({
    data: {
      email,
      name,
      specialty,
      role: Role.DOCTOR,
      passwordHash,
      isActive: true,
      mustChangePassword: false,
    },
    select: {
      id: true,
      email: true,
      name: true,
      specialty: true,
      isActive: true,
      mustChangePassword: true,
      createdAt: true,
    },
  });

  invalidateCache("admin:analytics");
  enqueueAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "DOCTOR_CREATE",
    targetType: "User",
    targetId: doctor.id,
    details: { email: doctor.email },
    ipAddress: ip,
  });

  return NextResponse.json({ doctor }, { status: 201 });
}
