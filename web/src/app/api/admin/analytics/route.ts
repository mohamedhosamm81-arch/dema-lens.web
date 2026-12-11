import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireApiSession([Role.ADMIN]);
  if ("error" in auth) return auth.error;

  const [
    totalDoctors,
    activeDoctors,
    totalPatients,
    totalAnalyses,
    pendingReviews,
    confirmedReviews,
    overriddenReviews,
    highRiskCount,
    mediumRiskCount,
    lowRiskCount,
  ] = await Promise.all([
    prisma.user.count({ where: { role: Role.DOCTOR } }),
    prisma.user.count({ where: { role: Role.DOCTOR, isActive: true } }),
    prisma.patient.count(),
    prisma.analysis.count(),
    prisma.analysis.count({ where: { reviewStatus: "PENDING" } }),
    prisma.analysis.count({ where: { reviewStatus: "CONFIRMED" } }),
    prisma.analysis.count({ where: { reviewStatus: "OVERRIDDEN" } }),
    prisma.analysis.count({ where: { aiRiskLevel: "high" } }),
    prisma.analysis.count({ where: { aiRiskLevel: "medium" } }),
    prisma.analysis.count({ where: { aiRiskLevel: "low" } }),
  ]);

  const reviewedTotal = confirmedReviews + overriddenReviews;
  const aiAgreementRate = reviewedTotal > 0 ? confirmedReviews / reviewedTotal : 1;

  return NextResponse.json({
    analytics: {
      totalDoctors,
      activeDoctors,
      totalPatients,
      totalAnalyses,
      pendingReviews,
      confirmedReviews,
      overriddenReviews,
      aiAgreementRate,
      riskDistribution: {
        high: highRiskCount,
        medium: mediumRiskCount,
        low: lowRiskCount,
      },
    },
  });
}
