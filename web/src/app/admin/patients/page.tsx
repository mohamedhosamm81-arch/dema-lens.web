import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";
import { AdminPatientsClient } from "@/components/AdminPatientsClient";

export default async function AdminPatientsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");

  const [patients, doctors] = await Promise.all([
    prisma.patient.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        doctor: { select: { id: true, name: true } },
        _count: { select: { analyses: true } },
      },
    }),
    prisma.user.findMany({
      where: { role: "DOCTOR", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);

  return (
    <PortalShell user={user} title="All Patients & Reassignment">
      <AdminPatientsClient
        patients={patients.map((p) => ({
          id: p.id,
          mrn: p.mrn,
          fullName: p.fullName,
          doctorId: p.doctorId,
          doctorName: p.doctor.name,
          analysesCount: p._count.analyses,
        }))}
        doctors={doctors}
      />
    </PortalShell>
  );
}
