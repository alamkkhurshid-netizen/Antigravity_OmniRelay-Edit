import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { AnalyticsWorkspace } from "./analytics-workspace";
import {
  calculateClinicAnalytics,
  buildSanitizedAiPromptPayload,
  RawAppointmentRecord,
  RawQueueEntry,
  RawReminderRecord,
  RawCareTaskRecord,
  DoctorResource,
} from "@/lib/analytics-engine";

export const metadata = {
  title: "Analytics & Value Insights | Synthycon",
  description:
    "Clinic operational analytics, doctor capacity utilization, queue delay tracking, and AI-powered operations copilot.",
};

export default async function AnalyticsPage() {
  const { supabase, organization, user, isVisitingDoctorOnly } = await getWorkspace();
  if (isVisitingDoctorOnly) redirect("/app/my-chambers");

  if (!user || !organization) {
    redirect("/login");
  }

  // Fetch initial 7d dataset for current organization
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const ninetyDaysAgo = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const [
    { data: appointments },
    { data: queueEntries },
    { data: reminders },
    { data: careTasks },
    { data: resources },
    { data: usageEvents },
    { data: reviewRequests },
  ] = await Promise.all([
    supabase
      .from("appointments")
      .select("id,patient_id,location_id,resource_id,starts_at,status,service_id,payment:booking_payments(payment_mode,amount_paise,status)")
      .eq("organization_id", organization.id)
      .gte("starts_at", ninetyDaysAgo)
      .order("starts_at", { ascending: false })
      .limit(1500),
    supabase
      .from("appointment_queue_entries")
      .select("appointment_id,token_number,queue_status,created_at,updated_at")
      .eq("organization_id", organization.id)
      .limit(1000),
    supabase
      .from("reminder_events")
      .select("id,appointment_id,status,scheduled_for,sent_at")
      .eq("organization_id", organization.id)
      .gte("scheduled_for", ninetyDaysAgo)
      .limit(1500),
    supabase
      .from("patient_care_tasks")
      .select("id,appointment_id,status,priority,due_at")
      .eq("organization_id", organization.id)
      .limit(1000),
    supabase
      .from("booking_resources")
      .select("id,name,location_id")
      .eq("organization_id", organization.id),
    supabase
      .from("operational_usage_events")
      .select("estimated_total_paise")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .gte("occurred_at", today.toISOString()),
    supabase
      .from("review_requests")
      .select("channel,status,clicked_at,metadata")
      .eq("organization_id", organization.id)
      .gte("created_at", thirtyDaysAgo),
  ]);

  const revList = reviewRequests || [];
  const reviewSent30d = revList.filter((r: any) => ["sent", "clicked", "feedback_submitted"].includes(r.status)).length;
  const reviewLinkOpens30d = revList.filter((r: any) => Boolean(r.clicked_at) && r.channel !== "qr").length;
  const reviewGoogleTaps30d = revList.filter((r: any) => Boolean(r.metadata?.google_cta_clicked_at)).length;
  const reviewQrScans30d = revList.filter((r: any) => r.channel === "qr").length;
  const reviewCtr30d = reviewSent30d > 0 ? Math.round((reviewLinkOpens30d / reviewSent30d) * 100) : 0;

  const initialWhatsappCounts = {
    messages: usageEvents?.length || 0,
    estimatedCostPaise: (usageEvents || []).reduce((acc: number, curr: any) => acc + (curr.estimated_total_paise || 0), 0),
  };

  const rawAppointments: RawAppointmentRecord[] = (appointments || []).map((a: any) => ({
    id: a.id,
    patient_id: a.patient_id,
    location_id: a.location_id,
    resource_id: a.resource_id,
    starts_at: a.starts_at,
    status: a.status,
    service_id: a.service_id,
    payment: Array.isArray(a.payment) && a.payment.length > 0 ? a.payment[0] : a.payment || null,
  }));

  const rawQueue: RawQueueEntry[] = (queueEntries || []).map((q: any) => ({
    appointment_id: q.appointment_id,
    token_number: q.token_number,
    queue_status: q.queue_status,
    arrived_at: q.created_at ?? null,
    called_at: q.queue_status !== "waiting" ? q.updated_at ?? null : null,
    completed_at: q.queue_status === "served" ? q.updated_at ?? null : null,
  }));

  const rawReminders: RawReminderRecord[] = (reminders || []).map((r: any) => ({
    id: r.id,
    appointment_id: r.appointment_id,
    status: r.status,
    scheduled_for: r.scheduled_for,
    sent_at: r.sent_at,
  }));

  const rawTasks: RawCareTaskRecord[] = (careTasks || []).map((t: any) => ({
    id: t.id,
    appointment_id: t.appointment_id,
    status: t.status,
    priority: t.priority,
    due_at: t.due_at,
  }));

  const doctorResources: DoctorResource[] = (resources || []).map((r: any) => ({
    id: r.id,
    name: r.name,
    location_id: r.location_id,
  }));

  const initialAnalytics = calculateClinicAnalytics({
    appointments: rawAppointments,
    queueEntries: rawQueue,
    reminders: rawReminders,
    careTasks: rawTasks,
    resources: doctorResources,
    range: "7d",
    doctorId: "all",
  });

  const initialAiPayload = buildSanitizedAiPromptPayload(
    initialAnalytics,
    organization.name
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Google Reviews &amp; Local Growth (30d)</h2>
            <p className="text-xs text-slate-500">Post-visit review invites, link opens, Google button taps, and reception QR scans.</p>
          </div>
          <Link href="/app/reviews" className="text-xs font-semibold text-teal-700 hover:underline">
            Open Reviews Dashboard →
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Invites Sent</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{reviewSent30d}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Link Opens (CTR)</div>
            <div className="mt-1 text-xl font-bold text-teal-700">{reviewLinkOpens30d} <span className="text-xs font-medium text-slate-500">({reviewCtr30d}%)</span></div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Google Button Taps</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{reviewGoogleTaps30d}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Reception QR Scans</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{reviewQrScans30d}</div>
          </div>
        </div>
      </section>
      <AnalyticsWorkspace
        initialAnalytics={initialAnalytics}
        initialAiPayload={initialAiPayload}
        clinicName={organization.name}
        doctors={doctorResources}
        organizationId={organization.id}
        initialWhatsappCounts={initialWhatsappCounts}
      />
    </div>
  );
}
