import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { CustomersClient, type RetailCustomerRow } from "./customers-client";

export default async function CustomersPage() {
  const { supabase, organization } = await getWorkspace();
  if (!organization) redirect("/onboarding");
  const businessCategory = (organization.extra as Record<string, unknown>)?.business_category;
  if (businessCategory !== "Retail & e-commerce") {
    redirect("/app");
  }

  const { data: customers } = await supabase
    .from("retail_customers_view")
    .select("*")
    .eq("organization_id", organization.id)
    .order("last_order_date", { ascending: false });

  return <CustomersClient customers={(customers ?? []) as RetailCustomerRow[]} />;
}
