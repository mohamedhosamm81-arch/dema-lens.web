import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { AdminDoctorsClient } from "@/components/AdminDoctorsClient";

export default async function AdminDoctorsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");

  return (
    <PortalShell user={user} title="Manage Doctors">
      <AdminDoctorsClient />
    </PortalShell>
  );
}
