import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { PatientsClient } from "@/components/PatientsClient";
import { PageSkeleton } from "@/components/Skeletons";

export default async function PatientsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");

  return (
    <PortalShell user={user} title="My Patients">
      <Suspense fallback={<PageSkeleton cards={3} />}>
        <PatientsClient />
      </Suspense>
    </PortalShell>
  );
}
