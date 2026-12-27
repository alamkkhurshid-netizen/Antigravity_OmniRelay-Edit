import { createAdminClient } from "@/lib/supabase/admin";
import { VoicePayCheckoutClient } from "./voice-pay-client";

export const dynamic = "force-dynamic";

export default async function VoiceHeldBookingPayPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ token?: string; handoff?: string }>;
}) {
  const { ref } = await params;
  const { token = "", handoff = "" } = await searchParams;
  const reference = decodeURIComponent(ref || "").trim().toUpperCase();
  const admin = createAdminClient();

  let apptId = "";
  if (token) {
    const { data: booking } = await admin.rpc("get_customer_booking", {
      p_booking_reference: reference,
      p_manage_token: token,
    });
    apptId = String((booking as any)?.appointment_id || "");
  } else if (handoff) {
    const { data: hRow } = await admin
      .from("whatsapp_booking_handoffs")
      .select("context, expires_at")
      .eq("token", handoff)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    apptId = String((hRow?.context as Record<string, unknown> | null)?.appointment_id ?? "");
  }

  if (!apptId) {
    return (
      <main className="mx-auto max-w-lg px-5 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Payment link unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">This reserved hold link is invalid or has expired.</p>
      </main>
    );
  }

  const { data: appt } = await admin
    .from("appointments")
    .select("id, status, starts_at, customer_name, customer_phone, metadata, organization:organizations(name), resource:booking_resources(name), service:organization_services(name, price_paise)")
    .eq("id", apptId)
    .maybeSingle();

  if (!appt) {
    return (
      <main className="mx-auto max-w-lg px-5 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Booking not found</h1>
      </main>
    );
  }

  const orgName = String((Array.isArray((appt as any).organization) ? (appt as any).organization[0] : (appt as any).organization)?.name || "Clinic");
  const docName = String((Array.isArray((appt as any).resource) ? (appt as any).resource[0] : (appt as any).resource)?.name || "Doctor");
  const svcObj = Array.isArray((appt as any).service) ? (appt as any).service[0] : (appt as any).service;
  const meta = ((appt as any).metadata || {}) as Record<string, unknown>;
  const feePaise = Number(meta.fee_paise ?? svcObj?.price_paise ?? 0);
  const depositPaise = Number(meta.deposit_paise ?? 0);
  const allowedModes = Array.isArray(meta.allowed_payment_modes) ? (meta.allowed_payment_modes as string[]) : ["full_online", "pay_at_location"];
  const slotLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(appt.starts_at));

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-700">{orgName} · {reference}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">Complete Your Reserved Booking</h1>
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 space-y-1">
          <p><strong>Patient:</strong> {appt.customer_name}</p>
          <p><strong>Doctor:</strong> {docName}</p>
          <p><strong>Service:</strong> {svcObj?.name || "Consultation"}</p>
          <p><strong>Time:</strong> {slotLabel}</p>
        </div>

        {appt.status === "confirmed" ? (
          <div className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            Your appointment is already confirmed! Check your WhatsApp message for your booking details & Care Pass link.
          </div>
        ) : appt.status !== "payment_pending" ? (
          <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
            This slot hold ({appt.status}) is no longer pending payment.
          </div>
        ) : (
          <VoicePayCheckoutClient
            reference={reference}
            clinicName={orgName}
            doctorName={docName}
            serviceName={svcObj?.name || "Consultation"}
            slotLabel={slotLabel}
            feePaise={feePaise}
            depositPaise={depositPaise}
            allowedModes={allowedModes}
            customerName={appt.customer_name || "Patient"}
            customerPhone={appt.customer_phone || ""}
            manageToken={token}
            handoffToken={handoff}
          />
        )}
      </div>
    </main>
  );
}
