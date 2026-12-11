import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/PortalShell";
import { AdminSettingsClient } from "@/components/AdminSettingsClient";

export default async function AdminSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");

  const setting = await prisma.systemSetting.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      confidenceThreshold: 0.5,
      modelVersion: process.env.MODEL_VERSION || "dinov2-31c-v1.0.0",
    },
  });

  let health: { status: string; numClasses?: number; modelVersion?: string } | null = null;
  try {
    const inferenceUrl = process.env.INFERENCE_URL || "http://localhost:8000";
    const res = await fetch(`${inferenceUrl}/health`, { cache: "no-store" });
    if (res.ok) {
      health = (await res.json()) as typeof health;
    }
  } catch {
    health = null;
  }

  return (
    <PortalShell user={user} title="Model & Threshold Settings">
      <AdminSettingsClient
        initialThreshold={setting.confidenceThreshold}
        initialModelVersion={setting.modelVersion}
        inferenceHealth={health}
      />
    </PortalShell>
  );
}
