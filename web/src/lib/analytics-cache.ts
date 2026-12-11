import { Role } from "@prisma/client";
import { getCached, setCached } from "./cache";
import { prisma } from "./prisma";

export interface AdminAnalyticsSummary {
  totalDoctors: number;
  activeDoctors: number;
  totalPatients: number;
  totalAnalyses: number;
  pendingReviews: number;
  confirmedReviews: number;
  overriddenReviews: number;
  aiAgreementRate: number;
  riskDistribution: {
    high: number;
    medium: number;
    low: number;
  };
}

const CACHE_KEY = "admin:analytics";
const TTL_MS = 15 * 1000;

export async function getAdminAnalytics(): Promise<AdminAnalyticsSummary> {
  const hit = getCached<AdminAnalyticsSummary>(CACHE_KEY);
  if (hit) return hit;

  const [doctorStats, totalPatients, reviewStats, riskStats] = await Promise.all([
    prisma.user.groupBy({
      by: ["isActive"],
      where: { role: Role.DOCTOR },
      _count: { _all: true },
    }),
    prisma.patient.count(),
    prisma.analysis.groupBy({
      by: ["reviewStatus"],
      _count: { _all: true },
    }),
    prisma.analysis.groupBy({
      by: ["aiRiskLevel"],
      _count: { _all: true },
    }),
  ]);

  let activeDoctors = 0;
  let totalDoctors = 0;
  for (const row of doctorStats) {
    totalDoctors += row._count._all;
    if (row.isActive) activeDoctors += row._count._all;
  }

  let pendingReviews = 0;
  let confirmedReviews = 0;
  let overriddenReviews = 0;
  for (const row of reviewStats) {
    if (row.reviewStatus === "PENDING") pendingReviews = row._count._all;
    if (row.reviewStatus === "CONFIRMED") confirmedReviews = row._count._all;
    if (row.reviewStatus === "OVERRIDDEN") overriddenReviews = row._count._all;
  }

  let high = 0;
  let medium = 0;
  let low = 0;
  for (const row of riskStats) {
    if (row.aiRiskLevel === "high") high = row._count._all;
    if (row.aiRiskLevel === "medium") medium = row._count._all;
    if (row.aiRiskLevel === "low") low = row._count._all;
  }

  const totalAnalyses = pendingReviews + confirmedReviews + overriddenReviews;
  const reviewedTotal = confirmedReviews + overriddenReviews;
  const aiAgreementRate = reviewedTotal > 0 ? confirmedReviews / reviewedTotal : 1;

  return setCached(
    CACHE_KEY,
    {
      totalDoctors,
      activeDoctors,
      totalPatients,
      totalAnalyses,
      pendingReviews,
      confirmedReviews,
      overriddenReviews,
      aiAgreementRate,
      riskDistribution: { high, medium, low },
    },
    TTL_MS,
  );
}
