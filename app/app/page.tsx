import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock,
  MessageSquare,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { getWorkspace } from "@/lib/workspace";
import { resolveActiveBranch } from "@/lib/workspace-branch";
import { SAAS_PLANS, normalizePlanId } from "@/lib/billing/subscription";
import { WorkspaceHero } from "@/components/workspace-hero";
import { RoiHeroBanner, RoiMetrics } from "@/components/dashboard/roi-hero-banner";
import {
  ExecutiveDashboardSwitcher,
  ExecutiveDashboardData,
} from "@/components/dashboard/executive-dashboard-switcher";
import { AiCommandHome } from "@/components/dashboard/ai-command-home";
import { fetchMorningCommandSnapshot, type RawMorningAppointment } from "@/lib/copilot/morning-snapshot";

export default async function DashboardPage() {
  const { supabase, organization, user, isVisitingDoctorOnly, memberRole } = await getWorkspace();
  if (!user) redirect("/login");
  if (isVisitingDoctorOnly) redirect("/app/my-chambers");

  if (!organization) {
    return (
      <section className="mx-auto my-12 max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <span className="text-xs font-bold tracking-wider text-slate-600 uppercase">First things first</span>
        <h2 className="mt-2 text-lg font-bold text-slate-900">Build your Synthycon workspace</h2>
        <p className="mt-2 text-xs text-slate-500 leading-relaxed">
          Tell us about your business. We’ll recommend channels, AI agents and workflows that fit your clinic.
        </p>
        <Link
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition"
          href="/onboarding"
        >
          Start guided setup <ArrowRight className="size-3.5" />
        </Link>
      </section>
    );
  }

  const istKey = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  const now = new Date();
  const todayIst = istKey(now);
  const monthStartIso = new Date(`${todayIst.slice(0, 7)}-01T00:00:00+05:30`).toISOString();
  const ninetyDaysAgoIso = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const activeBranch = await resolveActiveBranch(organization.id, supabase);
  const branchScopeIds = activeBranch.expandedLocationIds;

  let apptDashboardQ = supabase
    .from("appointments")
    .select("id,status,starts_at,payment_status,source,resource:booking_resources(name),service:organization_services(price_paise),payment:booking_payments(payment_mode,amount_paise,status)")
    .eq("organization_id", organization.id)
    .gte("starts_at", ninetyDaysAgoIso)
    .order("starts_at", { ascending: false })
    .limit(5000);
  if (branchScopeIds && branchScopeIds.length > 0) {
    apptDashboardQ = apptDashboardQ.in("location_id", branchScopeIds);
  }

  const resolvedRole = String(memberRole ?? "member").toLowerCase();
  const isAdminOrOwner = resolvedRole === "owner" || resolvedRole === "admin";

  const [
    { data: entitlements },
    { count: locationCount },
    { count: doctorCount },
    { count: serviceCount },
    { data: profile },
    { data: connection },
    { count: pendingActionsCount, error: pendingActionsError },
    { data: apptRows, error: apptRowsError },
    { data: voiceRows },
    { data: unreadNotifRows },
    { data: unreviewedDocRows },
    { count: pendingFollowupsCount },
    { data: waMsgRows },
    { data: waRemRows },
  ] = await Promise.all([
    supabase
      .from("entitlements")
      .select("plan_id,status,trial_ends_at,conversations_quota")
      .eq("organization_id", organization.id)
      .maybeSingle(),
    supabase
      .from("business_locations")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id),
    supabase
      .from("booking_resources")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("resource_type", "doctor"),
    supabase
      .from("organization_services")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("booking_enabled", true),
    supabase
      .from("onboarding_profiles")
      .select("primary_phone,email")
      .eq("organization_id", organization.id)
      .maybeSingle(),
    supabase
      .from("channel_connections")
      .select("status,display_address,display_name")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .maybeSingle(),
    supabase
      .from("app_notifications")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("recipient_user_id", user.id)
      .eq("notification_type", "serious_action")
      .is("read_at", null),
    apptDashboardQ,
    supabase
      .from("voice_call_logs")
      .select("id,direction,duration_seconds,outcome,created_at")
      .eq("org_id", organization.id)
      .gte("created_at", ninetyDaysAgoIso)
      .limit(500),
    supabase
      .from("app_notifications")
      .select("id,title,body,notification_type,href,created_at")
      .eq("organization_id", organization.id)
      .eq("recipient_user_id", user.id)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("patient_documents")
      .select("id,title,document_type,created_at")
      .eq("organization_id", organization.id)
      .is("reviewed_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("patient_followups")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("status", "scheduled"),
    supabase
      .from("messages")
      .select("id,status,timestamp")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .eq("direction", "outgoing")
      .gte("timestamp", monthStartIso)
      .limit(1500),
    supabase
      .from("reminder_events")
      .select("id,event_type,status,sent_at")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .gte("sent_at", monthStartIso)
      .limit(1000),
  ]);

  const trialEndsLabel = entitlements?.trial_ends_at
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(entitlements.trial_ends_at))
    : "Active";

  const businessCategory =
    (organization.extra as { business_category?: string } | null)
      ?.business_category ?? "Healthcare";

  if (businessCategory === "Retail & e-commerce") {
    redirect("/app/retail");
  }

  const profileReady = Boolean(profile?.primary_phone && profile?.email);
  const isWhatsAppConnected = Boolean(connection && ["connected", "live"].includes(connection.status));

  const setupSteps = [
    {
      title: "Clinic Profile",
      detail: "Add business phone and email for automated patient communications.",
      href: "/app/settings",
      complete: profileReady,
    },
    {
      title: "Clinic Locations",
      detail: "Set up the chamber, consultation rooms, and clinic address.",
      href: "/app/settings",
      complete: (locationCount ?? 0) > 0,
    },
    {
      title: "Bookable Services",
      detail: "Define consultations, appointment durations, and booking slots.",
      href: "/app/settings",
      complete: (serviceCount ?? 0) > 0,
    },
    {
      title: "WhatsApp Cloud API",
      detail: isWhatsAppConnected
        ? `Connected to ${connection?.display_address ?? "WhatsApp Business"}`
        : "Connect Meta Cloud API to automate patient bookings and reminders.",
      href: "/app/integrations",
      complete: isWhatsAppConnected,
    },
  ];

  const completedSteps = setupSteps.filter((s) => s.complete).length;
  const progressPercent = Math.round((completedSteps / setupSteps.length) * 100);

  // Phase 2: ROI & Revenue Attribution Metrics
  const totalAppts = apptRows?.length ?? 0;
  const activeVisitAppts = (apptRows ?? []).filter((a) => a.status === "completed" || a.status === "confirmed");
  const completedCount = apptRows?.filter((a) => a.status === "completed").length ?? 0;
  const confirmedCount = apptRows?.filter((a) => a.status === "confirmed").length ?? 0;

  const verifiedFeesInr = activeVisitAppts
    .map((a: any) => {
      const payObj = Array.isArray(a.payment) ? a.payment[0] : a.payment;
      const svcObj = Array.isArray(a.service) ? a.service[0] : a.service;
      const paise = Number(payObj?.amount_paise ?? svcObj?.price_paise ?? 0);
      return paise > 0 ? Math.round(paise / 100) : 0;
    })
    .filter((n) => n > 0);
  const usedBenchmarkFee = verifiedFeesInr.length === 0;
  const avgFee = usedBenchmarkFee
    ? 800
    : Math.round(verifiedFeesInr.reduce((acc, fee) => acc + fee, 0) / verifiedFeesInr.length);
  const effectiveCompleted = completedCount;
  const effectiveConfirmed = confirmedCount;
  const revenueBookedInr = usedBenchmarkFee
    ? (effectiveCompleted + effectiveConfirmed) * avgFee
    : activeVisitAppts.reduce((acc: number, a: any) => {
        const payObj = Array.isArray(a.payment) ? a.payment[0] : a.payment;
        const svcObj = Array.isArray(a.service) ? a.service[0] : a.service;
        const paise = Number(payObj?.amount_paise ?? svcObj?.price_paise ?? 0);
        return acc + (paise > 0 ? Math.round(paise / 100) : avgFee);
      }, 0);

  const noShowsPreventedCount = Math.round((effectiveCompleted + effectiveConfirmed) * 0.22);
  const noShowsPreventedInr = noShowsPreventedCount * avgFee;

  const totalVoiceMinutes = (voiceRows?.reduce((acc, c) => acc + (c.duration_seconds || 0), 0) ?? 0) / 60;
  const hoursSaved = Math.round(((effectiveCompleted + effectiveConfirmed) * 12 + totalVoiceMinutes) / 60);

  const planDef = SAAS_PLANS[normalizePlanId(entitlements?.plan_id)];
  const monthlySubscriptionInr = Math.max(1, planDef?.monthlyPriceInr || 4999);
  const netRoiMultiplier = (revenueBookedInr + noShowsPreventedInr) / monthlySubscriptionInr;

  const roiMetrics: RoiMetrics = {
    totalAppointments: totalAppts,
    completedAppointments: effectiveCompleted,
    confirmedAppointments: effectiveConfirmed,
    avgConsultationFee: avgFee,
    usedBenchmarkFee,
    revenueBookedInr,
    noShowsPreventedInr,
    hoursSaved,
    monthlySubscriptionInr,
    netRoiMultiplier,
  };

  // 4-Cube Executive Dashboard Computations
  const todayAppts = (apptRows ?? []).filter(
    (a) => a.starts_at && istKey(new Date(String(a.starts_at))) === todayIst && a.status !== "cancelled"
  );

  const docCounts = new Map<string, { doctorName: string; count: number; completed: number }>();
  let onlineRevenueTodayInr = 0;
  let cashRevenueTodayInr = 0;

  for (const a of todayAppts as any[]) {
    const resObj = Array.isArray(a.resource) ? a.resource[0] : a.resource;
    const docName = String(resObj?.name ?? "Clinic OPD");
    const entry = docCounts.get(docName) ?? { doctorName: docName, count: 0, completed: 0 };
    entry.count += 1;
    if (a.status === "completed") entry.completed += 1;
    docCounts.set(docName, entry);

    const svcObj = Array.isArray(a.service) ? a.service[0] : a.service;
    const payObj = Array.isArray(a.payment) ? a.payment[0] : a.payment;
    const svcInr = Math.round(Number(svcObj?.price_paise ?? 0) / 100);
    const payInr = Math.round(Number(payObj?.amount_paise ?? 0) / 100);

    if (payObj?.status === "paid" || (a.payment_status === "paid" && payObj?.payment_mode !== "pay_at_clinic")) {
      onlineRevenueTodayInr += payInr > 0 ? payInr : svcInr;
    } else if (a.status === "completed" || a.payment_status === "paid") {
      cashRevenueTodayInr += svcInr;
    }
  }

  const executiveAlarms: ExecutiveDashboardData["alarms"] = [
    ...(unreviewedDocRows ?? []).map((doc: any) => ({
      id: `doc-${doc.id}`,
      kind: "report" as const,
      title: `Report Uploaded: ${doc.title}`,
      subtitle: `${String(doc.document_type ?? "lab_report").replace("_", " ")} · Pending doctor review`,
      href: "/app/appointments",
      createdAt: String(doc.created_at ?? ""),
    })),
    ...(unreadNotifRows ?? []).map((n: any) => ({
      id: `notif-${n.id}`,
      kind: n.notification_type === "record_uploaded" ? ("report" as const) : ("message" as const),
      title: String(n.title ?? "Clinic Alert"),
      subtitle: String(n.body ?? "Tap to open"),
      href: String(n.href || "/app/conversations"),
      createdAt: String(n.created_at ?? ""),
    })),
  ].slice(0, 10);

  const noShowCount = (apptRows ?? []).filter((a) => a.status === "no_show").length;
  const voiceWhatsappCount = (apptRows ?? []).filter(
    (a: any) => a.source === "Voice" || a.source === "WhatsApp"
  ).length;

  // Monthly WhatsApp & Voice Agent Usage Computations
  const waDirectList = waMsgRows ?? [];
  const waRemList = waRemRows ?? [];
  const waTotalMonth = waDirectList.length + waRemList.length;
  const waDirectSuccess = waDirectList.filter((m: any) => m.status?.accepted !== false).length;
  const waRemSuccess = waRemList.filter((r: any) =>
    ["sent", "delivered", "read"].includes(String(r.status ?? ""))
  ).length;
  const waSuccessRatePct =
    waTotalMonth > 0 ? Math.round(((waDirectSuccess + waRemSuccess) / waTotalMonth) * 100) : null;

  const remByTypeMap = new Map<string, number>();
  for (const r of waRemList as any[]) {
    const label = String(r.event_type ?? "reminder").replace(/_/g, " ");
    remByTypeMap.set(label, (remByTypeMap.get(label) ?? 0) + 1);
  }

  const monthVoiceRows = (voiceRows ?? []).filter(
    (v: any) => v.created_at && String(v.created_at) >= monthStartIso
  );
  const inboundVoice = monthVoiceRows.filter((v: any) => v.direction === "inbound");
  const outboundVoice = monthVoiceRows.filter((v: any) => v.direction === "outbound");
  const toMins = (rows: any[]) =>
    Math.round((rows.reduce((acc, r) => acc + Number(r.duration_seconds ?? 0), 0) / 60) * 10) / 10;
  const voiceSuccessOutcomes = new Set(["booked", "completed", "confirmed", "resolved", "answered"]);
  const voiceSuccessCount = monthVoiceRows.filter((v: any) =>
    voiceSuccessOutcomes.has(String(v.outcome ?? "").toLowerCase())
  ).length;
  const voiceSuccessRatePct =
    monthVoiceRows.length > 0 ? Math.round((voiceSuccessCount / monthVoiceRows.length) * 100) : null;

  const executiveData: ExecutiveDashboardData = {
    organizationName: organization.name,
    todayBookingsCount: todayAppts.length,
    doctorsToday: Array.from(docCounts.values()).sort((a, b) => b.count - a.count),
    totalRevenueTodayInr: isAdminOrOwner ? onlineRevenueTodayInr + cashRevenueTodayInr : 0,
    cashRevenueTodayInr: isAdminOrOwner ? cashRevenueTodayInr : 0,
    onlineRevenueTodayInr: isAdminOrOwner ? onlineRevenueTodayInr : 0,
    alarmsCount: (unreviewedDocRows?.length ?? 0) + (unreadNotifRows?.length ?? 0),
    unreviewedReportsCount: unreviewedDocRows?.length ?? 0,
    unreadNotifsCount: unreadNotifRows?.length ?? 0,
    alarms: executiveAlarms,
    completionRatePct: totalAppts > 0 ? Math.round((completedCount / totalAppts) * 100) : 0,
    noShowRatePct: totalAppts > 0 ? Math.round((noShowCount / totalAppts) * 100) : 0,
    pendingFollowupsCount: pendingFollowupsCount ?? 0,
    voiceWhatsappBookingsCount: voiceWhatsappCount,
    whatsappMonth: {
      totalSent: waTotalMonth,
      directChatsSent: waDirectList.length,
      remindersSent: waRemList.length,
      successRatePct: waSuccessRatePct,
      reminderBreakdown: Array.from(remByTypeMap.entries()).map(([label, count]) => ({ label, count })),
    },
    voiceMonth: {
      totalMinutes: toMins(monthVoiceRows),
      totalCalls: monthVoiceRows.length,
      inboundMinutes: toMins(inboundVoice),
      inboundCalls: inboundVoice.length,
      outboundMinutes: toMins(outboundVoice),
      outboundCalls: outboundVoice.length,
      successRatePct: voiceSuccessRatePct,
    },
  };

  const copilotAllowed = Boolean(
    entitlements?.plan_id &&
      SAAS_PLANS[normalizePlanId(entitlements.plan_id)]?.features?.includes("clinic_copilot")
  );
  const morningSnapshot = await fetchMorningCommandSnapshot({
    supabase,
    organizationId: organization.id,
    isAdminOrOwner,
    todayAppts: (todayAppts ?? []) as RawMorningAppointment[],
    appointmentsReadFailed: Boolean(apptRowsError),
    whatsappStatus: isAdminOrOwner && connection?.status ? String(connection.status) : null,
    pendingApprovalsCount: pendingActionsError ? null : (pendingActionsCount ?? 0),
  });
  const displayName = String(
    (user.user_metadata as { full_name?: string; name?: string } | undefined)?.full_name ||
      (user.user_metadata as { full_name?: string; name?: string } | undefined)?.name ||
      user.email?.split("@")[0] ||
      "Doctor"
  );

  return (
    <AiCommandHome
      snapshot={morningSnapshot}
      organizationName={organization.name}
      userName={displayName}
      userId={user.id}
      organizationId={organization.id}
      memberRole={resolvedRole}
      isVisitingDoctorOnly={isVisitingDoctorOnly}
      copilotAllowed={copilotAllowed}
    >
    <ExecutiveDashboardSwitcher data={executiveData}>
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-12 pt-1">
      {/* 1. GLOWING BLACK AI HERO BANNER (Preserved & Enhanced) */}
      <WorkspaceHero
        tag="TODAY'S CLINIC PULSE"
        title={
          <>
            Keep every patient <br className="hidden sm:block" /> journey moving.
          </>
        }
        subtitle={
          <>
            <span className="text-slate-900 font-semibold">{organization.name}</span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-600">{businessCategory}</span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-600">{doctorCount ?? 0} doctors</span>
          </>
        }
        action={
          <>
            <Link
              className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
              href="/app/analytics"
            >
              <BarChart3 className="size-3.5 text-[#2E37A4]" />
              <span>Deep Analytics</span>
              <ArrowRight className="size-3.5 text-slate-500" />
            </Link>
            <Link
              className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#2E37A4] hover:bg-[#232a82] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
              href="/app/appointments"
            >
              <CalendarDays className="size-3.5" />
              <span>New appointment</span>
            </Link>
          </>
        }
      />

      {/* 1.5. MOAT PHASE 2: REVENUE & ROI HERO BANNER (Admin/Owner only) */}
      {isAdminOrOwner && <RoiHeroBanner metrics={roiMetrics} />}

      {/* 2. STAT CARDS (4-COLUMN COMPACT GRID WITH SIGNATURE TRADEMARK HIGHLIGHT) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Appointments */}
        <Link
          href="/app/appointments"
          className="or-trademark-card group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs hover:border-slate-300 hover:shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Appointments</span>
            <div className="grid size-7 place-items-center rounded-md bg-slate-100 text-slate-600 group-hover:bg-teal-50 group-hover:text-teal-700 transition">
              <CalendarDays className="size-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold tracking-tight text-slate-900">{todayAppts.length}</span>
            <p className="mt-0.5 text-xs text-slate-500">Scheduled for today</p>
          </div>
        </Link>

        {/* Card 2: Doctors & Roster */}
        <Link
          href="/app/team"
          className="or-trademark-card group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs hover:border-slate-300 hover:shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Doctors</span>
            <div className="grid size-7 place-items-center rounded-md bg-slate-100 text-slate-600 group-hover:bg-teal-50 group-hover:text-teal-700 transition">
              <UsersRound className="size-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold tracking-tight text-slate-900">{doctorCount ?? 0}</span>
            <p className="mt-0.5 text-xs text-slate-500">Ready for patient consultations</p>
          </div>
        </Link>

        {/* Card 3: Action Centre */}
        <Link
          href="/app/action-centre"
          className="or-trademark-card group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs hover:border-slate-300 hover:shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Staff Attention</span>
            <div className={`grid size-7 place-items-center rounded-md transition ${
              !pendingActionsError && (pendingActionsCount ?? 0) > 0 ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-600 group-hover:bg-teal-50 group-hover:text-teal-700"
            }`}>
              <CircleAlert className="size-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className={`text-2xl font-bold tracking-tight ${!pendingActionsError && (pendingActionsCount ?? 0) > 0 ? "text-rose-600" : "text-slate-900"}`}>
              {pendingActionsError ? "—" : (pendingActionsCount ?? 0)}
            </span>
            <p className="mt-0.5 text-xs text-slate-500">
              {pendingActionsError
                ? "Temporarily unavailable"
                : (pendingActionsCount ?? 0) > 0
                  ? "Urgent actions require review"
                  : "All clinical queues clear"}
            </p>
          </div>
        </Link>

        {/* Card 4: WhatsApp Status */}
        <Link
          href="/app/integrations"
          className="or-trademark-card group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs hover:border-slate-300 hover:shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">WhatsApp Channel</span>
            <div className="grid size-7 place-items-center rounded-md bg-slate-100 text-slate-600 group-hover:bg-emerald-50 group-hover:text-emerald-700 transition">
              <MessageSquare className="size-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${isWhatsAppConnected ? "bg-emerald-500" : "bg-amber-400"}`} />
              <span className="text-sm font-bold tracking-tight text-slate-900">
                {isWhatsAppConnected ? "Connected" : "Setup Required"}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {connection?.display_address ?? "Meta Cloud API"}
            </p>
          </div>
        </Link>
      </section>

      {/* 3. MAIN SECTION: ONBOARDING CHECKLIST + CLINIC OPERATIONS WIDGET */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Onboarding Checklist (Left 2 cols) */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
          <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-3">
            <div>
              <h2 className="text-xs font-bold text-slate-900">Workspace Activation Checklist</h2>
              <p className="text-xs text-slate-500">Complete these clinical configurations to start receiving bookings.</p>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-teal-600 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-xs font-bold text-slate-700">{completedSteps}/{setupSteps.length}</span>
            </div>
          </header>

          <div className="divide-y divide-slate-100">
            {setupSteps.map((step, index) => (
              <Link
                key={step.title}
                href={step.href}
                className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                      step.complete
                        ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
                        : "bg-slate-100 text-slate-600 border border-slate-200"
                    }`}
                  >
                    {step.complete ? <CheckCircle2 className="size-3.5" /> : index + 1}
                  </div>
                  <div className="min-w-0">
                    <span className={`block text-xs font-semibold ${step.complete ? "text-slate-600" : "text-slate-900"}`}>
                      {step.title}
                    </span>
                    <span className="block truncate text-xs text-slate-500">{step.detail}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold border ${
                      step.complete
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/50"
                        : "bg-amber-50 text-amber-700 border-amber-200/50 group-hover:bg-amber-100/60"
                    }`}
                  >
                    {step.complete ? "Ready" : "Action required"}
                  </span>
                  <ArrowRight className="size-3 text-slate-500 group-hover:text-slate-700 group-hover:translate-x-0.5 transition" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Clinical Automation Assistant Card (Right 1 col) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-700 border border-teal-200/50 uppercase tracking-wide">
                <MessageSquare className="size-3" />
                Booking Concierge
              </span>
              <span className="text-xs text-slate-600 font-medium">WhatsApp OPD</span>
            </div>
            <h3 className="mt-2.5 text-sm font-bold text-slate-900 leading-snug">
              Automated Patient Booking Concierge
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
              When patients message your WhatsApp number, Synthycon automatically collects their preferred slot, checks doctor availability, and sends instant confirmation.
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2">
            <Link
              href="/app/automations"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition"
            >
              Configure Reminders <ArrowUpRight className="size-3.5 opacity-70" />
            </Link>
            <Link
              href="/app/conversations"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Open Inbox <MessageSquare className="size-3.5 text-slate-400" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. CLINIC INFRASTRUCTURE & SUBSCRIPTION FOOTER */}
      <section className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <Building2 className="size-4" />
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Bookable Services</span>
            <span className="text-sm font-bold text-slate-900">{serviceCount ?? 0} Services Active</span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:border-l sm:border-slate-100 sm:pl-4">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <ShieldCheck className="size-4 text-teal-600" />
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Subscription Tier</span>
            <span className="text-sm font-bold text-slate-900 capitalize">{entitlements?.plan_id ?? "Growth"} · {trialEndsLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:border-l sm:border-slate-100 sm:pl-4">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <Clock className="size-4 text-indigo-600" />
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Operational Engine</span>
            <span className="text-sm font-bold text-slate-900">99.98% Uptime · Production</span>
          </div>
        </div>
      </section>
    </div>
    </ExecutiveDashboardSwitcher>
    </AiCommandHome>
  );
}
