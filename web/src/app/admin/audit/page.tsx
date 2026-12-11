import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";
import { AdminAuditClient } from "@/components/AdminAuditClient";

export default async function AdminAuditPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");

  const [total, logs] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        actorEmail: true,
        actorRole: true,
        action: true,
        targetType: true,
        targetId: true,
        ipAddress: true,
        createdAt: true,
      },
    }),
  ]);

  return (
    <PortalShell user={user} title="Audit Log">
      <AdminAuditClient
        initialLogs={logs.map((l) => ({
          id: l.id,
          actorEmail: l.actorEmail,
          actorRole: l.actorRole,
          action: l.action,
          targetType: l.targetType,
          targetId: l.targetId,
          ipAddress: l.ipAddress,
          createdAt: l.createdAt.toISOString(),
        }))}
        initialTotal={total}
      />
    </PortalShell>
  );
}
