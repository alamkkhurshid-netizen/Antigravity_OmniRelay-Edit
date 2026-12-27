import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMonthlyReportMetrics, type MonthlyReportMetrics } from "@/lib/reports/monthly-summary";

export type ReportGranularity = "weekly" | "monthly" | "quarterly";

export interface GeoAeoSnapshot {
  latestAudit: {
    id: string;
    shareCode: string;
    overallMentionRate: number;
    geminiScore: number | null;
    openaiScore: number | null;
    perplexityScore: number | null;
    readinessScore: number;
    factDriftAlertsCount: number;
    createdAt: string;
  } | null;
  auditsInPeriod: number;
  reviewInvitesSent: number;
  reviewGoogleTaps: number;
  qrScans: number;
  recentAudits: Array<{
    id: string;
    share_code: string;
    overall_mention_rate: number;
    readiness_score: number;
    created_at: string;
  }>;
  recentGeoGridScans: Array<{
    id: string;
    keyword: string;
    avg_rank: number | null;
    top3_share: number;
    solv_score: number;
    created_at: string;
  }>;
}

export interface PeriodReportPayload {
  granularity: ReportGranularity;
  periodLabel: string;
  startIso: string;
  endIso: string;
  metrics: MonthlyReportMetrics;
  geoAeo: GeoAeoSnapshot;
}

export function resolvePeriodBounds(granularity: ReportGranularity, param?: string | null): {
  label: string;
  start: Date;
  end: Date;
} {
  const now = new Date();
  if (granularity === "weekly") {
    const base = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? new Date(`${param}T00:00:00Z`) : now;
    const valid = !Number.isNaN(base.getTime()) ? base : now;
    const dayOfWeek = valid.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const start = new Date(Date.UTC(valid.getUTCFullYear(), valid.getUTCMonth(), valid.getUTCDate() + diffToMonday, 0, 0, 0));
    const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    const endDisplay = new Date(end.getTime() - 1000);
    return {
      label: `Week of ${fmt.format(start)} – ${fmt.format(endDisplay)}`,
      start,
      end,
    };
  }

  if (granularity === "quarterly") {
    let year = now.getUTCFullYear();
    let q = Math.floor(now.getUTCMonth() / 3) + 1;
    const match = param ? /^(\d{4})-Q([1-4])$/i.exec(param.trim()) : null;
    if (match) {
      year = Number(match[1]);
      q = Number(match[2]);
    }
    const startMonth = (q - 1) * 3;
    const start = new Date(Date.UTC(year, startMonth, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, startMonth + 3, 1, 0, 0, 0));
    return {
      label: `Q${q} ${year}`,
      start,
      end,
    };
  }

  // monthly
  let start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  if (param) {
    const candidate = param.includes(" ") ? `1 ${param}` : `${param}-01`;
    const parsed = new Date(Date.parse(candidate));
    if (!Number.isNaN(parsed.getTime())) {
      start = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), 1, 0, 0, 0));
    }
  }
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1, 0, 0, 0));
  const label = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(start);
  return { label, start, end };
}

export async function fetchPeriodSummary(params: {
  supabase: SupabaseClient;
  organizationId: string;
  organizationName: string;
  granularity: ReportGranularity;
  periodParam?: string | null;
}): Promise<PeriodReportPayload> {
  const { supabase, organizationId, organizationName, granularity, periodParam } = params;
  const { label, start, end } = resolvePeriodBounds(granularity, periodParam);
  const startIso = start.toISOString();
  const endIso = end.toISOString();

  const [
    apptsRes,
    remindersRes,
    queueRes,
    auditsRes,
    reviewsRes,
    gridRes,
    feedbackRes,
  ] = await Promise.all([
    supabase
      .from("appointments")
      .select("id,status,payment:booking_payments(amount_paise,status,payment_mode)")
      .eq("organization_id", organizationId)
      .gte("starts_at", startIso)
      .lt("starts_at", endIso),
    supabase
      .from("reminder_events")
      .select("id,status,sent_at,delivered_at,read_at")
      .eq("organization_id", organizationId)
      .gte("created_at", startIso)
      .lt("created_at", endIso),
    supabase
      .from("appointment_queue_entries")
      .select("id,queue_status,created_at,updated_at")
      .eq("organization_id", organizationId)
      .gte("created_at", startIso)
      .lt("created_at", endIso),
    supabase
      .from("ai_visibility_audits")
      .select("id,share_code,overall_mention_rate,gemini_score,openai_score,perplexity_score,readiness_score,fact_drift_alerts,created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("review_requests")
      .select("channel,status,metadata")
      .eq("organization_id", organizationId)
      .gte("created_at", startIso)
      .lt("created_at", endIso),
    supabase
      .from("geo_grid_scans")
      .select("id,keyword,avg_rank,top3_share,solv_score,created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("patient_feedback")
      .select("doctor_name,sentiment,rating,category_tags,channel,action_note,google_review_sent,review_link_clicked_at")
      .eq("organization_id", organizationId)
      .gte("created_at", startIso)
      .lt("created_at", endIso),
  ]);

  if (apptsRes.error) throw new Error(`Appointments report query failed: ${apptsRes.error.message}`);
  if (remindersRes.error) throw new Error(`Reminders report query failed: ${remindersRes.error.message}`);
  if (queueRes.error) throw new Error(`Queue report query failed: ${queueRes.error.message}`);

  const apps = apptsRes.data ?? [];
  const booked = apps.length;
  let completed = 0;
  let noShow = 0;
  let cancelled = 0;
  let grossRevenuePaise = 0;
  let onlineRevenuePaise = 0;

  for (const a of apps as Array<{
    status: string;
    payment?: Array<{ amount_paise?: number; status?: string; payment_mode?: string }> | { amount_paise?: number; status?: string; payment_mode?: string } | null;
  }>) {
    if (a.status === "completed") completed++;
    else if (a.status === "no_show") noShow++;
    else if (a.status === "cancelled") cancelled++;

    const payments = Array.isArray(a.payment) ? a.payment : a.payment ? [a.payment] : [];
    for (const p of payments) {
      if (p?.status === "paid") {
        const amt = Number(p.amount_paise || 0);
        grossRevenuePaise += amt;
        if (p.payment_mode === "full_online" || p.payment_mode === "deposit_online") {
          onlineRevenuePaise += amt;
        }
      }
    }
  }

  const rems = (remindersRes.data ?? []) as Array<{
    status: string;
    sent_at: string | null;
    delivered_at: string | null;
    read_at: string | null;
  }>;
  const remindersDispatched = rems.filter((r) => r.status === "sent" || Boolean(r.sent_at) || Boolean(r.delivered_at)).length;
  const remindersDelivered = rems.filter((r) => Boolean(r.delivered_at) || r.status === "sent").length;
  const remindersRead = rems.filter((r) => Boolean(r.read_at)).length;

  const queues = (queueRes.data ?? []) as Array<{
    queue_status: string;
    created_at: string;
    updated_at: string;
  }>;
  let totalWait = 0;
  let waitCount = 0;
  for (const q of queues) {
    if (q.queue_status !== "waiting" && q.created_at && q.updated_at) {
      const waitMin = (new Date(q.updated_at).getTime() - new Date(q.created_at).getTime()) / 60000;
      if (Number.isFinite(waitMin) && waitMin > 0 && waitMin < 480) {
        totalWait += waitMin;
        waitCount++;
      }
    }
  }
  const avgWaitMinutes: number | null = waitCount > 0 ? Math.round(totalWait / waitCount) : null;

  const metrics = buildMonthlyReportMetrics({
    organizationId,
    organizationName,
    month: label,
    booked,
    completed,
    noShow,
    cancelled,
    remindersDispatched,
    remindersDelivered,
    remindersRead,
    avgWaitMinutes,
    grossRevenuePaise,
    onlineRevenuePaise,
    patientFeedbackRows: (feedbackRes.data ?? []) as Array<{
      doctor_name?: string | null;
      sentiment?: string | null;
      rating?: number | null;
      category_tags?: string[] | null;
      channel?: string | null;
      action_note?: string | null;
      google_review_sent?: boolean | null;
      review_link_clicked_at?: string | null;
    }>,
  });

  const auditRows = (auditsRes.data ?? []) as Array<{
    id: string;
    share_code: string;
    overall_mention_rate: number;
    gemini_score: number | null;
    openai_score: number | null;
    perplexity_score: number | null;
    readiness_score: number;
    fact_drift_alerts: unknown;
    created_at: string;
  }>;
  const auditsInPeriod = auditRows.filter((a) => a.created_at >= startIso && a.created_at < endIso).length;
  const latest = auditRows[0] ?? null;

  const revRows = (reviewsRes.data ?? []) as Array<{
    channel: string;
    status: string;
    metadata?: { google_cta_clicked_at?: string } | null;
  }>;
  const reviewInvitesSent = revRows.filter((r) => ["sent", "clicked", "feedback_submitted"].includes(r.status)).length;
  const reviewGoogleTaps = revRows.filter((r) => Boolean(r.metadata?.google_cta_clicked_at)).length;
  const qrScans = revRows.filter((r) => r.channel === "qr").length;

  return {
    granularity,
    periodLabel: label,
    startIso,
    endIso,
    metrics,
    geoAeo: {
      latestAudit: latest
        ? {
            id: latest.id,
            shareCode: latest.share_code,
            overallMentionRate: Number(latest.overall_mention_rate ?? 0),
            geminiScore: latest.gemini_score,
            openaiScore: latest.openai_score,
            perplexityScore: latest.perplexity_score,
            readinessScore: Number(latest.readiness_score ?? 0),
            factDriftAlertsCount: Array.isArray(latest.fact_drift_alerts) ? latest.fact_drift_alerts.length : 0,
            createdAt: latest.created_at,
          }
        : null,
      auditsInPeriod,
      reviewInvitesSent,
      reviewGoogleTaps,
      qrScans,
      recentAudits: auditRows.slice(0, 5).map((a) => ({
        id: a.id,
        share_code: a.share_code,
        overall_mention_rate: Number(a.overall_mention_rate ?? 0),
        readiness_score: Number(a.readiness_score ?? 0),
        created_at: a.created_at,
      })),
      recentGeoGridScans: ((gridRes.data ?? []) as Array<{
        id: string;
        keyword: string;
        avg_rank: number | null;
        top3_share: number;
        solv_score: number;
        created_at: string;
      }>).slice(0, 5),
    },
  };
}
