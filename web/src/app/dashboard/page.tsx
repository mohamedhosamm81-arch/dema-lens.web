import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Clock, FileCheck2, ScanLine, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getCached, setCached } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";
import { MedicalDisclaimerBanner, RiskBadge } from "@/components/DermaUi";

interface DashboardData {
  myPatientsCount: number;
  pendingReviews: Array<{
    id: string;
    bodyLocation: string;
    aiTopLabel: string;
    aiConfidence: number;
    aiRiskLevel: string;
    patient: { id: string; fullName: string; mrn: string };
  }>;
  recentAnalyses: Array<{
    id: string;
    bodyLocation: string;
    aiTopLabel: string;
    aiConfidence: number;
    reviewStatus: string;
    patient: { id: string; fullName: string; mrn: string };
  }>;
}

async function getDoctorDashboard(doctorId: string): Promise<DashboardData> {
  const key = `doctor:dash:${doctorId}`;
  const hit = getCached<DashboardData>(key);
  if (hit) return hit;

  const [myPatientsCount, pendingReviews, recentAnalyses] = await Promise.all([
    prisma.patient.count({ where: { doctorId, isArchived: false } }),
    prisma.analysis.findMany({
      where: { doctorId, reviewStatus: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        bodyLocation: true,
        aiTopLabel: true,
        aiConfidence: true,
        aiRiskLevel: true,
        patient: { select: { id: true, fullName: true, mrn: true } },
      },
    }),
    prisma.analysis.findMany({
      where: { doctorId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        bodyLocation: true,
        aiTopLabel: true,
        aiConfidence: true,
        reviewStatus: true,
        patient: { select: { id: true, fullName: true, mrn: true } },
      },
    }),
  ]);

  return setCached(key, { myPatientsCount, pendingReviews, recentAnalyses }, 15 * 1000);
}

export default async function DoctorDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role === "ADMIN") redirect("/admin");

  const { myPatientsCount, pendingReviews, recentAnalyses } = await getDoctorDashboard(user.id);

  return (
    <PortalShell user={user} title="Clinician Dashboard">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--text)]">Quick Skin Screening</h2>
            <p className="text-sm text-[var(--muted)]">
              Upload a lesion photo to run the 31-class DINOv2 model and view clinical criteria.
            </p>
          </div>
          <Link
            href="/analyze"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
          >
            <ScanLine className="h-4 w-4" />
            Upload Photo & Analyze
          </Link>
        </div>

        <MedicalDisclaimerBanner />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>My Active Patients</span>
              <Users className="h-4 w-4 text-[var(--teal)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">{myPatientsCount}</div>
            <Link
              href="/patients"
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[var(--teal)] hover:underline"
            >
              Manage patients <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>Needs Review</span>
              <Clock className="h-4 w-4 text-[var(--amber)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">{pendingReviews.length}</div>
            <div className="mt-3 text-xs text-[var(--muted)]">
              Analyses awaiting clinician confirm/override
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--muted)]">
              <span>Recent Analyses</span>
              <ScanLine className="h-4 w-4 text-[var(--teal)]" />
            </div>
            <div className="mt-2 text-3xl font-bold text-[var(--text)]">{recentAnalyses.length}</div>
            <div className="mt-3 text-xs text-[var(--muted)]">31-class DINOv2 on-premise</div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text)]">Items Needing Review</h2>
              <span className="rounded-full bg-[var(--amber-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--amber)]">
                {pendingReviews.length} pending
              </span>
            </div>
            {pendingReviews.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">All analyses have been reviewed.</p>
            ) : (
              <div className="space-y-3">
                {pendingReviews.map((a) => (
                  <Link
                    key={a.id}
                    href={`/patients/${a.patient.id}`}
                    className="flex items-center justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 hover:border-[var(--teal)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[var(--text)]">
                        {a.patient.fullName} · {a.bodyLocation}
                      </div>
                      <div className="truncate text-xs text-[var(--muted)]">
                        AI: {a.aiTopLabel} ({Math.round(a.aiConfidence * 100)}%)
                      </div>
                    </div>
                    <RiskBadge riskLevel={a.aiRiskLevel} />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text)]">Recent Analyses</h2>
              <FileCheck2 className="h-4 w-4 text-[var(--teal)]" />
            </div>
            {recentAnalyses.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                No analyses yet. Open a patient file to upload a lesion photo.
              </p>
            ) : (
              <div className="space-y-3">
                {recentAnalyses.map((a) => (
                  <Link
                    key={a.id}
                    href={`/patients/${a.patient.id}`}
                    className="flex items-center justify-between rounded-2xl border border-[var(--line)] p-3.5 hover:border-[var(--teal)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[var(--text)]">
                        {a.patient.fullName} ({a.patient.mrn})
                      </div>
                      <div className="truncate text-xs text-[var(--muted)]">
                        {a.bodyLocation} · {a.aiTopLabel} · Status: {a.reviewStatus}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[var(--teal)]">
                      {Math.round(a.aiConfidence * 100)}%
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </PortalShell>
  );
}
