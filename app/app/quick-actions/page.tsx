import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { getQuickActionsContext } from "@/lib/quick-actions/engine";
import { QuickActionsWorkspace, type QuickActionsInitialData } from "@/components/quick-actions/quick-actions-workspace";

export const dynamic = "force-dynamic";

export default async function QuickActionsPage() {
  const { organization, user, isVisitingDoctorOnly, doctorProfile, memberRole } = await getWorkspace();
  if (!organization || !user) {
    redirect("/onboarding");
  }
  if (!memberRole && !isVisitingDoctorOnly) {
    redirect("/app");
  }
  const ent = await checkFeatureEntitlement(organization.id, "quick_actions");
  if (!ent.allowed) {
    redirect("/app/billing?upgrade=quick_actions");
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
