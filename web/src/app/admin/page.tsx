import { redirect } from "next/navigation";
import { Activity, ShieldAlert, UserCheck, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";

export default async function AdminOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");

  const [
    totalDoctors,
    activeDoctors,
    totalPatients,
    totalAnalyses,
    pendingReviews,
    confirmedReviews,
    overriddenReviews,
    highRisk,
    mediumRisk,
    lowRisk,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "DOCTOR" } }),
    prisma.user.count({ where: { role: "DOCTOR", isActive: true } }),
    prisma.patient.count(),
    prisma.analysis.count(),
    prisma.analysis.count({ where: { reviewStatus: "PENDING" } }),
    prisma.analysis.count({ where: { reviewStatus: "CONFIRMED" } }),
    prisma.analysis.count({ where: { reviewStatus: "OVERRIDDEN" } }),
    prisma.analysis.count({ where: { aiRiskLevel: "high" } }),
    prisma.analysis.count({ where: { aiRiskLevel: "medium" } }),
    prisma.analysis.count({ where: { aiRiskLevel: "low" } }),
  ]);

  const reviewed = confirmedReviews + overriddenReviews;
  const agreementPct = reviewed > 0 ? Math.round((confirmedReviews / reviewed) * 100) : 100;

  return (
    <PortalShell user={user} title="Clinic Analytics">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>Doctors</span>
              <UserCheck className="h-4 w-4 text-[var(--teal)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">
              {activeDoctors} / {totalDoctors}
            </div>
            <div className="mt-1 text-xs text-[var(--muted)]">Active clinicians</div>
          </div>

          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>All Patients</span>
              <Users className="h-4 w-4 text-[var(--teal)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">{totalPatients}</div>
            <div className="mt-1 text-xs text-[var(--muted)]">Across all doctors</div>
          </div>

          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>Total Analyses</span>
              <Activity className="h-4 w-4 text-[var(--teal)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">{totalAnalyses}</div>
            <div className="mt-1 text-xs text-[var(--muted)]">{pendingReviews} pending review</div>
          </div>

          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>AI Agreement</span>
              <ShieldAlert className="h-4 w-4 text-[var(--green)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">{agreementPct}%</div>
            <div className="mt-1 text-xs text-[var(--muted)]">
              {confirmedReviews} confirmed · {overriddenReviews} overridden
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2 className="mb-4 text-base font-bold text-[var(--text)]">
            AI Risk Distribution (31-Class Screening)
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-[var(--red-bg)] p-4 text-[var(--red)]">
              <div className="text-xs font-bold uppercase">High Risk</div>
              <div className="mt-1 text-2xl font-bold">{highRisk}</div>
            </div>
            <div className="rounded-2xl bg-[var(--amber-bg)] p-4 text-[var(--amber)]">
              <div className="text-xs font-bold uppercase">Medium / Monitor</div>
              <div className="mt-1 text-2xl font-bold">{mediumRisk}</div>
            </div>
            <div className="rounded-2xl bg-[var(--green-bg)] p-4 text-[var(--green)]">
              <div className="text-xs font-bold uppercase">Low Concern</div>
              <div className="mt-1 text-2xl font-bold">{lowRisk}</div>
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
