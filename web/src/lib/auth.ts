import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { Role, User } from "@prisma/client";
import { enqueueAuditLog } from "./audit";
import { isTokenIssuedBeforeRevocation } from "./cache";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "dermalens_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || "dev-fallback-change-in-prod";
}

function signPayload(encoded: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
}

export type SessionUser = Pick<
  User,
  "id" | "email" | "name" | "specialty" | "role" | "isActive" | "mustChangePassword"
>;

interface SignedTokenPayload {
  id: string;
  email: string;
  name: string;
  specialty: string;
  role: Role;
  mustChangePassword: boolean;
  iat: number;
  exp: number;
}

export function createSignedSession(user: Omit<SessionUser, "isActive">): {
  rawToken: string;
  expiresAt: Date;
} {
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_TTL_MS);
  const payload: SignedTokenPayload = {
    id: user.id,
    email: user.email,
    name: user.name,
    specialty: user.specialty,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    iat: now,
    exp: expiresAt.getTime(),
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = signPayload(encoded);
  return { rawToken: `${encoded}.${sig}`, expiresAt };
}

export function verifySignedSession(rawToken: string | undefined): SessionUser | null {
  if (!rawToken) return null;
  const parts = rawToken.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = signPayload(encoded);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8"),
    ) as SignedTokenPayload;
    if (!parsed.id || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    if (isTokenIssuedBeforeRevocation(parsed.id, parsed.iat)) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name,
      specialty: parsed.specialty,
      role: parsed.role,
      isActive: true,
      mustChangePassword: parsed.mustChangePassword,
    };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySignedSession(rawToken);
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
    enqueueAuditLog({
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
