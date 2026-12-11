import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { ProfileClient } from "@/components/ProfileClient";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");

  return (
    <PortalShell user={user} title="Profile & Security">
      <ProfileClient user={user} />
    </PortalShell>
  );
}
