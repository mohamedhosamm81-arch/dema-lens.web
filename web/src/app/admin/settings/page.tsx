import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { buildInferenceUrl } from "@/lib/inference";
import { getSystemSettings } from "@/lib/settings-cache";
import { PortalShell } from "@/components/PortalShell";
import { AdminSettingsClient } from "@/components/AdminSettingsClient";

export default async function AdminSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");

  const [setting, health] = await Promise.all([
    getSystemSettings(),
    (async () => {
      try {
        const res = await fetch(buildInferenceUrl("health"), {
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          return (await res.json()) as {
            status: string;
            numClasses?: number;
            modelVersion?: string;
          };
        }
      } catch {
        // ignore unreachable
      }
      return null;
    })(),
  ]);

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
