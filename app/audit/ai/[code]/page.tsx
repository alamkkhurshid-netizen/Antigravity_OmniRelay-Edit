import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { PrintAuditButton } from "@/components/geo/print-audit-button";
import { AlertTriangle, CheckCircle2, Globe, ShieldCheck, XCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
  title: "AI Search & Google Maps Gap Report | Synthycon",
};

export default async function PublicAiAuditReportPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const cleanCode = decodeURIComponent(code).trim().toUpperCase();
  if (!/^GEO-[A-Z0-9]{6,16}$/.test(cleanCode)) notFound();

  const admin = createAdminClient();
  const { data: audit } = await admin
    .from("ai_visibility_audits")
    .select(
      "share_code, clinic_name, city, locality, specialty, competitors, overall_mention_rate, gemini_score, openai_score, perplexity_score, readiness_score, technical_checks, citations, fact_drift_alerts, engine_status, summary_text, prompts_run, created_at"
    )
    .eq("share_code", cleanCode)
    .maybeSingle();

  if (!audit) notFound();

  const competitors = Array.isArray(audit.competitors) ? (audit.competitors as string[]) : [];
  const techChecks = Array.isArray(audit.technical_checks) ? (audit.technical_checks as any[]) : [];
  const citations = Array.isArray(audit.citations) ? (audit.citations as any[]) : [];
  const driftAlerts = Array.isArray(audit.fact_drift_alerts) ? (audit.fact_drift_alerts as any[]) : [];
  const prompts = Array.isArray(audit.prompts_run) ? (audit.prompts_run as any[]) : [];

  return (
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-8 text-[#0B1F3A]">
      <div className="mx-auto max-w-4xl space-y-6 bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm print:shadow-none print:border-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#199A8E]">
              <Globe className="size-3.5" /> SYNTHYCON AI SEARCH &amp; MAPS READINESS AUDIT
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0B1F3A]">{audit.clinic_name}</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              {audit.specialty} · {[audit.locality, audit.city].filter(Boolean).join(", ")} · Report ID:{" "}
              <code className="font-mono font-bold">{audit.share_code}</code>
            </p>
          </div>
          <PrintAuditButton />
        </header>

        {/* Executive Scorecards */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">AI Mention Rate</span>
            <strong className="mt-1 text-2xl font-extrabold text-[#0B1F3A] block">
              {Number(audit.overall_mention_rate ?? 0)}%
            </strong>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">Gemini + Maps</span>
            <strong className="mt-1 text-2xl font-extrabold text-[#199A8E] block">
              {audit.gemini_score != null ? `${audit.gemini_score}%` : "N/A"}
            </strong>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500 block">ChatGPT / Perplexity</span>
            <strong className="mt-1 text-lg font-extrabold text-[#0B1F3A] block">
              {audit.openai_score != null ? `${audit.openai_score}%` : "—"} /{" "}
              {audit.perplexity_score != null ? `${audit.perplexity_score}%` : "—"}
            </strong>
          </div>
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
            <span className="text-[11px] font-bold uppercase text-teal-800 block">Entity Readiness</span>
            <strong className="mt-1 text-2xl font-extrabold text-teal-900 block">
              {audit.readiness_score}/100
            </strong>
          </div>
        </section>

        {audit.summary_text && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800 leading-relaxed">
            {audit.summary_text}
          </div>
        )}

        {/* Fact-Drift Alerts */}
        {driftAlerts.length > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-amber-950">
              <AlertTriangle className="size-4 text-amber-600" /> AI Fact-Drift &amp; Discrepancy Alerts
            </div>
            <ul className="space-y-1 text-xs text-amber-900">
              {driftAlerts.map((a, idx) => (
                <li key={idx}>• <strong>{String(a.engine).toUpperCase()}:</strong> {a.message}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Prompt-by-Prompt Live Evidence & Technical Checklist */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Observed AI Search Queries ({prompts.length})
            </h2>
            <div className="space-y-2">
              {prompts.map((p: any, idx: number) => {
                const hit = Array.isArray(p.engines) && p.engines.some((e: any) => e.mentionedTarget);
                return (
                  <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{p.intent}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${hit ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                        {hit ? "Cited" : "Not Mentioned"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">&ldquo;{p.prompt}&rdquo;</p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-4">
            <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Technical Entity Readiness ({audit.readiness_score}/100)
              </h2>
              {techChecks.length === 0 ? (
                <p className="text-xs text-slate-500">Run inside Clinic Cloud once onboarded to verify Schema, NAP, &amp; Review velocity.</p>
              ) : (
                <div className="space-y-1.5">
                  {techChecks.map((c: any, idx: number) => (
                    <div key={idx} className="flex items-start gap-2 text-xs">
                      {c.passed ? (
                        <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="size-4 text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <strong className="text-slate-900 block">{c.label}</strong>
                        <span className="text-[11px] text-slate-500">{c.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Top Cited Sources &amp; Competitors Benchmarked
              </h2>
              {competitors.length > 0 && (
                <p className="text-xs text-slate-600">
                  <strong>Tracked Rivals:</strong> {competitors.join(", ")}
                </p>
              )}
              {citations.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {citations.map((c: any, idx: number) => (
                    <span key={idx} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {c.domain} ({c.count})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No external domain citations returned in this snapshot.</p>
              )}
            </div>
          </section>
        </div>

        <footer className="border-t border-slate-200 pt-4 text-[11px] text-slate-500 flex items-center gap-2">
          <ShieldCheck className="size-4 text-[#199A8E] shrink-0" />
          <span>
            Snapshot generated from public search-grounded AI answers on {new Date(audit.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}. Measurements reflect probabilistic AI readiness, fact accuracy, and observed citations—not guaranteed search rankings.
          </span>
        </footer>
      </div>
    </main>
  );
}
