import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { PatientsClient } from "@/components/PatientsClient";

export default async function PatientsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");

  return (
    <PortalShell user={user} title="My Patients">
      <PatientsClient />
    </PortalShell>
  );
}
