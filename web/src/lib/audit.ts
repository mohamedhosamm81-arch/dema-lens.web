import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export interface AuditEntryInput {
  actorId?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

export async function writeAuditLog(entry: AuditEntryInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      detailsJson: entry.details,
      ipAddress: entry.ipAddress ?? null,
    },
  });
}

/** Non-blocking audit log writer so response latency never waits on remote DB writes. */
export function enqueueAuditLog(entry: AuditEntryInput): void {
  const run = () => {
    void writeAuditLog(entry).catch(() => undefined);
  };
  try {
    after(run);
  } catch {
    run();
  }
}

export function extractClientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    return fwd.split(",")[0].trim();
  }
  return headers.get("x-real-ip") ?? "127.0.0.1";
}
