import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

function csvEscape(val: string | null | undefined): string {
  const s = (val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export async function GET(request: Request) {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;
  const ip = extractClientIp(request.headers);

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format");
  const actionFilter = (searchParams.get("action") ?? "").trim();

  const where = actionFilter ? { action: actionFilter } : {};

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: format === "csv" ? 5000 : 200,
  });

  if (format === "csv") {
    await writeAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "AUDIT_EXPORT",
      targetType: "AuditLog",
      details: { count: logs.length },
      ipAddress: ip,
    });

    const header = "id,createdAt,actorEmail,actorRole,action,targetType,targetId,ipAddress,details";
    const rows = logs.map((l) =>
      [
        csvEscape(l.id),
        csvEscape(l.createdAt.toISOString()),
        csvEscape(l.actorEmail),
        csvEscape(l.actorRole),
        csvEscape(l.action),
        csvEscape(l.targetType),
        csvEscape(l.targetId),
        csvEscape(l.ipAddress),
        csvEscape(l.detailsJson ? JSON.stringify(l.detailsJson) : ""),
      ].join(","),
    );
    const csv = [header, ...rows].join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="dermalens-audit-log.csv"`,
      },
    });
  }

  return NextResponse.json({ logs });
}
