import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, Calendar, MessageCircle, ShieldCheck, Stethoscope } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function DoctorNetworkBookingPage({
  params,
}: {
  params: Promise<{ doc_code: string }>;
}) {
  const { doc_code } = await params;
  const code = decodeURIComponent(doc_code).trim().toUpperCase();
  const admin = createAdminClient();

  const { data: doctor } = await admin
    .from("network_doctors")
    .select("id, doc_code, full_name, specialty, phone_e164, personal_bot_active")
    .eq("doc_code", code)
    .maybeSingle();

  if (!doctor) {
    notFound();
  }

  const { data: links } = await admin
    .from("doctor_clinic_links")
    .select("id, organization_id, resource_id, role, status, payment_mode, travel_buffer_mins, org:organizations(id, name, cln_code)")
    .eq("doctor_id", doctor.id)
    .eq("status", "active")
    .order("role", { ascending: true });

  const activeLinks = (links ?? []) as Array<{
    id: string;
    organization_id: string;
    resource_id: string | null;
    role: "owner" | "visiting";
    payment_mode: "online_and_offline" | "pay_at_clinic";
    travel_buffer_mins: number;
    org: { id: string; name: string; cln_code: string | null } | Array<{ id: string; name: string; cln_code: string | null }> | null;
  }>;

  const orgIds = Array.from(new Set(activeLinks.map((l) => l.organization_id).filter(Boolean)));
  const { data: bookingPages } = orgIds.length
    ? await admin
        .from("booking_pages")
        .select("organization_id, slug, active")
        .in("organization_id", orgIds)
        .eq("active", true)
    : { data: [] as Array<{ organization_id: string; slug: string; active: boolean }> };

  const slugByOrg = new Map<string, string>();
  for (const bp of bookingPages ?? []) {
    if (!slugByOrg.has(bp.organization_id)) {
      slugByOrg.set(bp.organization_id, bp.slug);
    }
  }

  const waDigits = String(doctor.phone_e164 ?? "").replace(/\D/g, "");
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi Dr. ${doctor.full_name} (${doctor.doc_code}), I would like to book an appointment.`)}`
    : null;

  return (
    <main className="min-h-screen bg-[#F6F8FB] px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-3xl bg-gradient-to-br from-[#071426] to-[#0B2A4A] p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid size-12 place-items-center rounded-2xl bg-[#18bfc5]/20 border border-[#18bfc5]/40 text-[#18bfc5]">
                <Stethoscope className="size-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#18bfc5]/20 px-2 py-0.5 font-mono text-[11px] font-bold text-[#18bfc5]">
                    {doctor.doc_code}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-semibold">
                    <ShieldCheck className="size-3.5" /> Verified Synthycon Network
                  </span>
                </div>
                <h1 className="mt-1 text-xl font-extrabold tracking-tight">{doctor.full_name}</h1>
                <p className="text-xs text-slate-300">{doctor.specialty || "Consultant Physician"}</p>
              </div>
            </div>

            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition"
              >
                <MessageCircle className="size-4" /> WhatsApp Doctor
              </a>
            )}
          </div>
        </div>

        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-slate-900">Select Chamber to Book</h2>
            <span className="text-xs text-slate-500">{activeLinks.length} active location{activeLinks.length === 1 ? "" : "s"}</span>
          </div>

          {activeLinks.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No active chambers are linked to {doctor.doc_code} yet.
            </div>
          ) : (
            activeLinks.map((lnk) => {
              const org = Array.isArray(lnk.org) ? lnk.org[0] : lnk.org;
              const slug = slugByOrg.get(lnk.organization_id);
              const query = new URLSearchParams();
              if (lnk.resource_id) query.set("provider", lnk.resource_id);
              query.set("source", `doc_qr_${doctor.doc_code}`);
              const bookHref = slug ? `/book/${slug}?${query.toString()}` : null;

              return (
                <div
                  key={lnk.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Building2 className="size-4 text-[#087fb9]" />
                      <h3 className="text-sm font-bold text-slate-900">{org?.name || "Clinic Chamber"}</h3>
                      {org?.cln_code && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                          {org.cln_code}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span
                        className={`rounded-full px-2 py-0.5 font-bold ${
                          lnk.payment_mode === "online_and_offline"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {lnk.payment_mode === "online_and_offline" ? "Online & Pay at Clinic" : "Pay at Clinic Only"}
                      </span>
                      <span>· {lnk.travel_buffer_mins}m cross-chamber buffer</span>
                    </div>
                  </div>

                  {bookHref ? (
                    <Link
                      href={bookHref}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#071426] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B2A4A] transition shrink-0"
                    >
                      <Calendar className="size-3.5" /> Book Slot
                    </Link>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-400">Booking page inactive</span>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
}
