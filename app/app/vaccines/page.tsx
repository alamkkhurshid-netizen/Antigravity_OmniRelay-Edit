import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { VaccineHubClient } from "./vaccine-hub-client";

export const dynamic = "force-dynamic";

export default async function VaccinesHubPage() {
  const { organization } = await getWorkspace();
  if (!organization) redirect("/onboarding");

  const siteBase =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://synthycon.com";

  return (
    <VaccineHubClient
      organizationName={organization.name}
      siteBase={siteBase}
    />
  );
}
