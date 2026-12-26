import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { getQuickActionsContext } from "@/lib/quick-actions/engine";
import { QuickActionsWorkspace, type QuickActionsInitialData } from "@/components/quick-actions/quick-actions-workspace";

export const dynamic = "force-dynamic";

export default async function QuickActionsPage() {
  const { organization, user, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
  if (!organization || !user) {
    redirect("/onboarding");
  }

  const admin = createAdminClient();
  const initialData = await getQuickActionsContext({
    admin,
    organizationId: organization.id,
    organizationName: organization.name,
    isVisitingDoctorOnly,
    doctorProfileId: doctorProfile?.id ?? null,
  });

  return (
    <QuickActionsWorkspace
      initialData={initialData as unknown as QuickActionsInitialData}
      organizationName={organization.name}
    />
  );
}
