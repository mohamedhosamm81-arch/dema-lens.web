import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { Role, User } from "@prisma/client";
import { prisma } from "./prisma";
import { writeAuditLog } from "./audit";

export const SESSION_COOKIE_NAME = "dermalens_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function hashToken(rawToken: string): string {
  const secret = process.env.SESSION_SECRET || "dev-fallback-change-in-prod";
  return crypto.createHmac("sha256", secret).update(rawToken).digest("hex");
}

export async function createSession(userId: string): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: { userId, tokenHash, expiresAt },
  });

  return { rawToken, expiresAt };
}

export async function destroySessionByToken(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export type SessionUser = Pick<
  User,
  "id" | "email" | "name" | "specialty" | "role" | "isActive" | "mustChangePassword"
>;

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          specialty: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || !session.user.isActive) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    }
    return null;
  }

  return session.user;
}

export async function requireApiSession(
  allowedRoles?: Role[],
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

export async function requirePatientAccess(
  patientId: string,
  user: SessionUser,
  ipAddress?: string,
) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      doctor: { select: { id: true, name: true, email: true } },
    },
  });

  if (!patient) {
    return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) };
  }

  if (user.role === "DOCTOR" && patient.doctorId !== user.id) {
    await writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "UNAUTHORIZED_PATIENT_ACCESS",
      targetType: "Patient",
      targetId: patientId,
      ipAddress,
    });
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { patient };
}
