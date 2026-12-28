import { createAdminClient } from "@/lib/supabase/admin";
import { OemAuditTable, AuditEventRow } from "@/components/oem/oem-audit-table";

export const dynamic = "force-dynamic";

export default async function OemAuditPage() {
  const admin = createAdminClient();

  let auditEvents: AuditEventRow[] = [];

  try {
    const { data, error } = await admin
      .from("oem_audit_events")
      .select("id, actor_user_id, event_type, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (!error && data) {
      auditEvents = data as AuditEventRow[];
    }
  } catch {
    // Fallback if table not directly queryable
  }

  return (
    <div className="space-y-6">
      <header>
        <span className="text-[11px] font-bold tracking-widest text-teal-400 uppercase">
          COMPLIANCE & GOVERNANCE
        </span>
        <h1 className="text-3xl font-black tracking-tight text-white mt-1">Platform Audit Trail</h1>
        <p className="mt-1 text-sm text-slate-400">
          Append-only immutable record of all operator interventions, suspensions, trial extensions, and support sessions.
        </p>
      </header>

      <OemAuditTable initialEvents={auditEvents} />
    </div>
  );
}
