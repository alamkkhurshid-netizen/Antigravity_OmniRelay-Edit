import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { PrintInvoiceButton } from "./print-button";

export const dynamic = "force-dynamic";

export default async function PatientBookingInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { ref } = await params;
  const { token = "" } = await searchParams;
  const reference = decodeURIComponent(ref || "").trim().toUpperCase();

  if (!reference || !token) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Invoice link incomplete</h1>
        <p className="mt-2 text-sm text-slate-600">Open the verified link from your booking or payment confirmation.</p>
      </main>
    );
  }

  const admin = createAdminClient();
  const { data: booking, error } = await admin.rpc("get_customer_booking", {
    p_booking_reference: reference,
    p_manage_token: token,
  });

  if (error || !booking) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Receipt not found</h1>
        <p className="mt-2 text-sm text-slate-600">This invoice link is invalid or has expired.</p>
      </main>
    );
  }

  const b = booking as Record<string, any>;
  const apptId = String(b.appointment_id || "");

  const [{ data: apptRow }, { data: payRow }] = apptId
    ? await Promise.all([
        admin
          .from("appointments")
          .select("organization_id, payment_status, service:organization_services(price_paise)")
          .eq("id", apptId)
          .maybeSingle(),
        admin
          .from("booking_payments")
          .select("amount_paise, payment_mode, provider, provider_payment_id, provider_order_id, status, paid_at")
          .eq("appointment_id", apptId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
    : [{ data: null }, { data: null }];

  const totalPaise = Number((apptRow as any)?.service?.price_paise ?? payRow?.amount_paise ?? 0);
  const paidPaise = payRow?.status === "paid" ? Number(payRow.amount_paise || 0) : 0;
  const balancePaise = Math.max(0, totalPaise - paidPaise);
  const fmtInr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
  const apptDate = b.starts_at
    ? new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      }).format(new Date(b.starts_at))
    : "";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Synthycon Care Consultation Receipt</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{String(b.business || "Clinic")}</h1>
            <p className="mt-1 text-sm text-slate-600">{String(b.location || "Chamber")}</p>
          </div>
          <div className="text-right">
            <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase text-emerald-700">
              {paidPaise > 0 ? "Payment Verified" : String((apptRow as any)?.payment_status || "Pending")}
            </span>
            <p className="mt-2 font-mono text-xs text-slate-500">Ref: {reference}</p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Patient</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{String(b.customer_name || "Patient")}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Consulting Doctor</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{String(b.provider || "Attending Doctor")}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Consultation / Service</dt>
            <dd className="mt-0.5 text-slate-800">{String(b.service || "OPD Consultation")}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Appointment Slot</dt>
            <dd className="mt-0.5 text-slate-800">{apptDate}</dd>
          </div>
        </dl>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="flex justify-between py-1">
            <span className="text-slate-600">Consultation Fee</span>
            <span className="font-semibold text-slate-900">{fmtInr(totalPaise)}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-slate-600">Paid Online ({String(payRow?.payment_mode || "online").replace("_", " ")})</span>
            <span className="font-bold text-emerald-700">{fmtInr(paidPaise)}</span>
          </div>
          <div className="mt-2 flex justify-between border-t border-slate-200 pt-2">
            <span className="font-semibold text-slate-900">Balance Due at Clinic</span>
            <span className="font-bold text-slate-900">{fmtInr(balancePaise)}</span>
          </div>
          {payRow?.provider_payment_id && (
            <p className="mt-3 font-mono text-xs text-slate-500">
              Payment ID: {payRow.provider_payment_id} {payRow.provider_order_id ? `· Order: ${payRow.provider_order_id}` : ""}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <PrintInvoiceButton />
          <Link
            href={`/booking/manage?ref=${encodeURIComponent(reference)}&token=${encodeURIComponent(token)}`}
            className="print:hidden text-xs font-semibold text-slate-600 underline"
          >
            Manage Booking
          </Link>
        </div>
      </div>
    </main>
  );
}
