import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { WorkspaceHero } from "@/components/workspace-hero";

export default async function ActivityPage() {
  const { supabase, organization } = await getWorkspace();
  if (!organization) redirect("/onboarding");

  const [{ data: locations }, { data: services }, { data: auditEvents }, { data: opErrors }] = await Promise.all([
    supabase.from("business_locations").select("id,name,created_at").eq("organization_id", organization.id).limit(20),
    supabase.from("organization_services").select("id,name,created_at").eq("organization_id", organization.id).limit(20),
    supabase
      .from("team_audit_events")
      .select("id,event_type,summary,created_at")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("operational_events")
      .select("id,event_source,severity,error_code,safe_message,created_at")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const events = [
    ...(auditEvents ?? []).map((item) => ({
      name: item.event_type.replaceAll("_", " "),
      detail: item.summary,
      date: item.created_at,
      tone: "audit" as const,
    })),
    ...(opErrors ?? []).map((item) => ({
      name: `Operational notice (${item.error_code})`,
      detail: `${item.event_source}: ${item.safe_message}`,
      date: item.created_at,
      tone: "warning" as const,
    })),
    { name: "Workspace created", detail: organization.name, date: organization.created_at, tone: "setup" as const },
    ...(locations ?? []).map((item) => ({ name: "Location configured", detail: item.name, date: item.created_at, tone: "setup" as const })),
    ...(services ?? []).map((item) => ({ name: "Service configured", detail: item.name, date: item.created_at, tone: "setup" as const })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <section className="mx-auto grid max-w-7xl gap-5 pb-12">
      <WorkspaceHero
        tag="AUDIT TRAIL"
        title="Workspace activity"
        subtitle="Real-time audit trail of team governance actions, channel diagnostics, and clinic workspace setup events."
      />
      <section className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-2xs">
        {events.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No workspace events recorded yet.</p>
        ) : (
          events.map((event, index) => (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5" key={`${event.name}-${index}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <b className="text-sm font-semibold capitalize text-slate-900">{event.name}</b>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      event.tone === "warning"
                        ? "bg-amber-50 text-amber-800"
                        : event.tone === "audit"
                          ? "bg-indigo-50 text-[#2E37A4]"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {event.tone}
                  </span>
                </div>
                <small className="block text-xs text-slate-600 mt-0.5">{event.detail}</small>
              </div>
              <span className="text-xs font-medium text-slate-500">
                {new Intl.DateTimeFormat("en-IN", {
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(event.date))}
              </span>
            </div>
          ))
        )}
      </section>
    </section>
  );
}
