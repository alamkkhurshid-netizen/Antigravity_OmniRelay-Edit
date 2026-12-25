import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { fetchPeriodSummary } from "@/lib/reports/period-summary";
import { ReportsHubClient } from "./reports-hub-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reports & Updates | Synthycon",
  description: "Weekly briefs, monthly executive summaries, quarterly operational & GEO/AEO reviews.",
};

export default async function ReportsPage() {
  const { supabase, organization, user, isVisitingDoctorOnly } = await getWorkspace();
  if (isVisitingDoctorOnly) redirect("/app/my-chambers");
  if (!user || !organization) redirect("/login");

  const [weekly, monthly, quarterly] = await Promise.all([
    fetchPeriodSummary({
      supabase,
      organizationId: organization.id,
      organizationName: organization.name,
      granularity: "weekly",
    }).catch(() => null),
    fetchPeriodSummary({
      supabase,
      organizationId: organization.id,
      organizationName: organization.name,
      granularity: "monthly",
    }).catch(() => null),
    fetchPeriodSummary({
      supabase,
      organizationId: organization.id,
      organizationName: organization.name,
      granularity: "quarterly",
    }).catch(() => null),
  ]);

  return (
    <ReportsHubClient
      organizationName={organization.name}
      initialWeekly={weekly}
      initialMonthly={monthly}
      initialQuarterly={quarterly}
    />
  );
}
