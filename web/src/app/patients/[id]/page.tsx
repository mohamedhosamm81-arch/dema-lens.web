import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSkinLabels } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";
import { PatientFileClient, type AnalysisItem } from "@/components/PatientFileClient";

export default async function PatientFilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");

  const { id } = await params;
  const patient = await prisma.patient.findUnique({ where: { id } });
  if (!patient) notFound();
  if (user.role === "DOCTOR" && patient.doctorId !== user.id) {
    redirect("/patients");
  }

  const analyses = await prisma.analysis.findMany({
    where: { patientId: id },
    orderBy: { createdAt: "desc" },
  });

  const serialized: AnalysisItem[] = analyses.map((a) => ({
    id: a.id,
    reportId: a.reportId,
    bodyLocation: a.bodyLocation,
    aiTopLabel: a.aiTopLabel,
    aiConfidence: a.aiConfidence,
    aiRiskLevel: a.aiRiskLevel,
    aiPredictionsJson: (a.aiPredictionsJson as AnalysisItem["aiPredictionsJson"]) ?? [],
    attentionMapJson: (a.attentionMapJson as number[] | null) ?? null,
    isUncertain: a.isUncertain,
    modelVersion: a.modelVersion,
    reviewStatus: a.reviewStatus,
    doctorDecisionLabel: a.doctorDecisionLabel,
    doctorNotes: a.doctorNotes,
    createdAt: a.createdAt.toISOString(),
  }));

  return (
    <PortalShell user={user} title={`Patient File · ${patient.fullName}`}>
      <PatientFileClient
        patient={{
          id: patient.id,
          mrn: patient.mrn,
          fullName: patient.fullName,
          age: patient.age,
          sex: patient.sex,
          skinToneIndex: patient.skinToneIndex,
          notes: patient.notes,
        }}
        initialAnalyses={serialized}
        labels={getSkinLabels()}
      />
    </PortalShell>
  );
}
