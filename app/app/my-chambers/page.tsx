import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Calendar, Clock, ExternalLink, Stethoscope } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DoctorChambersInbox } from "@/components/network/doctor-chambers-inbox";
import { DoctorChambersReports } from "@/components/network/doctor-chambers-reports";
import { formatStatusLabel } from "@/lib/ui/format";

export const dynamic = "force-dynamic";

export default async function MyChambersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminClient();
  const { data: myDoc } = await admin
    .from("network_doctors")
    .select("id, doc_code, full_name, specialty")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!myDoc) {
    return (
      <main className="mx-auto max-w-4xl p-6 space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h1 className="text-lg font-extrabold text-slate-900">My Chambers Today</h1>
          <p className="text-sm text-slate-600">
            Generate or claim your <strong>DOC-ID</strong> in Settings to view appointments across all your linked clinics in one place.
          </p>
          <Link href="/app/settings" className="inline-flex items-center gap-2 rounded-xl bg-[#071426] px-4 py-2 text-xs font-bold text-white">
            Go to Settings
          </Link>
        </div>
      </main>
    );
  }

  const baseTime = new Date();
  const nowIso = new Date(baseTime.getTime() - 2 * 3600 * 1000).toISOString();
  const weekAheadIso = new Date(baseTime.getTime() + 7 * 24 * 3600 * 1000).toISOString();

  const [{ data: links }, { data: appointments }] = await Promise.all([
    admin
      .from("doctor_clinic_links")
      .select("id, organization_id, role, status, payment_mode, travel_buffer_mins, org:organizations(id, name, cln_code)")
      .eq("doctor_id", myDoc.id)
      .eq("status", "active")
      .order("role", { ascending: true }),
    admin
      .from("appointments")
      .select("id, organization_id, customer_name, customer_phone, starts_at, ends_at, status, reschedule_status, service:organization_services(name)")
      .eq("network_doctor_id", myDoc.id)
      .neq("status", "cancelled")
      .gte("starts_at", nowIso)
      .lte("starts_at", weekAheadIso)
      .order("starts_at", { ascending: true })
      .limit(100),
    admin
      .from("network_doctors")
      .update({ last_active_at: new Date().toISOString() })
      .eq("id", myDoc.id),
  ]);

  const linkByOrg = new Map<string, { clinicName: string; clnCode: string | null; role: string; paymentMode: string }>();
  for (const l of (links ?? []) as any[]) {
    const org = Array.isArray(l.org) ? l.org[0] : l.org;
    linkByOrg.set(String(l.organization_id), {
      clinicName: String(org?.name ?? "Clinic"),
      clnCode: org?.cln_code ? String(org.cln_code) : null,
      role: String(l.role ?? "visiting"),
      paymentMode: String(l.payment_mode ?? "pay_at_clinic"),
    });
  }

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6 space-y-5">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="grid size-11 place-items-center rounded-xl bg-[#EEF0FA] text-[#2E37A4]">
            <Stethoscope className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold bg-[#EEF0FA] text-[#2E37A4] px-2 py-0.5 rounded">
                {myDoc.doc_code}
              </span>
              <span className="text-xs font-medium text-slate-500">{myDoc.specialty || "Consultant"}</span>
            </div>
            <h1 className="text-lg font-bold text-slate-900 mt-0.5">Dr. {myDoc.full_name} · All Chambers Schedule</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/doc/${myDoc.doc_code}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E37A4] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#232a82] transition-colors"
          >
            Public Chamber Link <ExternalLink className="size-3.5" />
          </Link>
          <Link
            href="/app/settings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Network Settings
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from(linkByOrg.entries()).map(([orgId, info]) => (
          <div key={orgId} className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-2 shadow-sm">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Building2 className="size-3.5 text-[#2E37A4] shrink-0" />
                <span className="text-xs font-bold text-slate-900 truncate">{info.clinicName}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs">
                <span
                  className={`px-1.5 py-0.5 rounded font-bold uppercase ${
                    info.role === "owner" ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {info.role === "owner" ? "My Clinic" : "Visiting"}
                </span>
                {info.clnCode && <span className="font-mono text-slate-500">{info.clnCode}</span>}
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {info.paymentMode === "online_and_offline" ? "Online + Counter" : "Pay at Clinic"}
            </span>
          </div>
        ))}
      </section>

      <DoctorChambersInbox />

      <DoctorChambersReports />

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Calendar className="size-4 text-[#2E37A4]" /> Upcoming Appointments Across All Chambers (Next 7 Days)
          </h2>
          <span className="text-xs font-semibold text-slate-500">{(appointments ?? []).length} bookings</span>
        </div>

        {(appointments ?? []).length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No upcoming appointments scheduled across your linked chambers.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {(appointments ?? []).map((appt: any) => {
              const clinic = linkByOrg.get(String(appt.organization_id));
              return (
                <div key={appt.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{appt.customer_name || "Patient"}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-bold uppercase ${
                          clinic?.role === "owner" ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {clinic?.role === "owner" ? "My Clinic" : "Visiting"} · {clinic?.clinicName || "Clinic"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <Clock className="size-3" />
                      {new Date(appt.starts_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
                      {(() => {
                        const svc = Array.isArray(appt.service) ? appt.service[0] : appt.service;
                        return svc?.name ? ` · ${svc.name}` : "";
                      })()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {appt.reschedule_status === "awaiting_patient_choice" && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                        Leave · Awaiting Patient
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase">
                      {formatStatusLabel(appt.status)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
