import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { CtoWorkspace } from "./workspace";

export default async function SuperCtoPage() {
  const { supabase, organization } = await getWorkspace();
  if (!organization) redirect("/onboarding");
  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) redirect("/app");

  return <CtoWorkspace />;
}
