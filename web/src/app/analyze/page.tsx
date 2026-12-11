import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSkinLabels } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";
import { AnalyzeClient } from "@/components/AnalyzeClient";

export default async function DirectAnalyzePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role === "ADMIN") redirect("/admin");

  const patients = await prisma.patient.findMany({
    where: { doctorId: user.id, isArchived: false },
    orderBy: { updatedAt: "desc" },
    select: { id: true, fullName: true, mrn: true },
  });

  const setting = await prisma.systemSetting.findUnique({ where: { id: "singleton" } });

  return (
    <PortalShell user={user} title="New Skin Analysis">
      <AnalyzeClient
        patients={patients}
        labels={getSkinLabels()}
        confidenceThreshold={setting?.confidenceThreshold ?? 0.5}
      />
    </PortalShell>
  );
}
