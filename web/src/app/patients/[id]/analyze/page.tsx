import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSkinLabels } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings-cache";
import { PortalShell } from "@/components/PortalShell";
import { AnalyzeClient } from "@/components/AnalyzeClient";

export default async function AnalyzePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");

  const { id } = await params;
  const [patient, setting] = await Promise.all([
    prisma.patient.findUnique({
      where: { id },
      select: { id: true, fullName: true, doctorId: true },
    }),
    getSystemSettings(),
  ]);

  if (!patient) notFound();
  if (user.role === "DOCTOR" && patient.doctorId !== user.id) {
    redirect("/patients");
  }

  return (
    <PortalShell user={user} title={`New Analysis · ${patient.fullName}`}>
      <AnalyzeClient
        patientId={patient.id}
        patientName={patient.fullName}
        labels={getSkinLabels()}
        confidenceThreshold={setting.confidenceThreshold}
      />
    </PortalShell>
  );
}
