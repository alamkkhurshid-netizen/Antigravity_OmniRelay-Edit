import { createClient } from "@/lib/supabase/server";
import { CreditCard, Flame, AlertCircle, Download, TrendingUp, Users, ShieldAlert } from "lucide-react";
import { RateCardManager, RateCardItem } from "@/components/oem/rate-card-manager";
import { ReconciliationDashboard } from "@/components/oem/reconciliation-dashboard";

export const dynamic = "force-dynamic";

export default async function OemBillingPage() {
  const supabase = await createClient();

  const [
    { data: wallets },
    { data: orgs },
    { data: usageEvents },
    { data: rateCards },
    { data: entitlements },
    { data: saasPlans },
    { data: saasOrders },
  ] = await Promise.all([
    supabase.schema("billing").from("tenant_wallets").select("organization_id, balance_paise, warning_threshold_paise"),
    supabase.from("organizations").select("id, name, extra"),
    supabase.from("operational_usage_events").select("estimated_total_paise"),
    supabase.from("whatsapp_rate_cards").select("id, channel, country_code, message_category, base_rate_paise, platform_fee_paise, active, verification_status"),
    supabase.from("entitlements").select("organization_id, plan_id, status, trial_ends_at, current_period_end, grace_ends_at, cancel_at_period_end, mandate_status, mandate_gateway"),
    supabase.from("saas_plans").select("id, name, monthly_price_paise"),
    supabase.from("saas_billing_orders").select("id, organization_id, plan_id, amount_paise, base_amount_paise, status, paid_at, created_at, provider_payment_id, metadata").order("created_at", { ascending: false }).limit(500),
  ]);

  const orgMap = new Map((orgs || []).map((o) => [o.id, o.name]));
  const planMap = new Map((saasPlans || []).map((p) => [p.id, p]));

  const latestPaidBaseByOrg = new Map<string, number>();
  for (const o of saasOrders || []) {
    const m = (o.metadata || {}) as Record<string, unknown>;
    if (o.status === "paid" && !(m.trial_mandate === true && !o.provider_payment_id) && !latestPaidBaseByOrg.has(o.organization_id)) {
      const base = Number(o.base_amount_paise ?? Math.round((o.amount_paise || 0) / 1.18));
      if (base > 0) latestPaidBaseByOrg.set(o.organization_id, base);
    }
  }

  const activePaidEnts = (entitlements || []).filter((e) => e.status === "active" && e.plan_id !== "free" && e.plan_id !== "launch");
  const triallingEnts = (entitlements || []).filter((e) => e.status === "trialing");
  const dunningEnts = (entitlements || []).filter((e) => e.status === "past_due" || e.status === "suspended" || e.status === "expired");
  const activeMrrPaise = activePaidEnts.reduce(
    (sum, e) => sum + (latestPaidBaseByOrg.get(e.organization_id) ?? Number(planMap.get(e.plan_id)?.monthly_price_paise || 0)),
    0
  );
  const collectedSaasPaise = (saasOrders || [])
    .filter((o) => {
      const m = (o.metadata || {}) as Record<string, unknown>;
      return o.status === "paid" && !(m.trial_mandate === true && !o.provider_payment_id);
    })
    .reduce((sum, o) => sum + Number(o.amount_paise || 0), 0);

  const totalRevenuePaise = (usageEvents || []).reduce(
    (acc: number, curr: { estimated_total_paise: number }) => acc + (curr.estimated_total_paise || 0),
    0
  );
  const totalRevenueINR = (totalRevenuePaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });

  const totalWalletBalancesPaise = (wallets || []).reduce(
    (acc: number, w: { balance_paise: number }) => acc + (Number(w.balance_paise) || 0),
    0
  );
  const totalWalletBalancesINR = (totalWalletBalancesPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });

  const lowBalanceCount = (wallets || []).filter(
    (w) => Number(w.balance_paise) < Number(w.warning_threshold_paise || 5000)
  ).length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold tracking-widest text-[#1bc5a8] uppercase">
            FINANCIAL OPERATIONS
          </span>
          <h1 className="text-3xl font-black tracking-tight text-white mt-1">Platform Billing & Ledgers</h1>
          <p className="mt-1 text-sm text-slate-400">
            Global operational spend, prepaid wallet balances, rate card management, and Meta Cloud reconciliation.
          </p>
        </div>
        <a
          href="/api/oem/export?type=billing"
          download
          className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors self-start sm:self-auto"
        >
          <Download className="size-3.5 text-teal-400" />
          Export Billing CSV
        </a>
      </header>

      {/* SaaS Subscription & Revenue Operations Overview */}
      <section className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
              <span>Active SaaS MRR (Excl. GST)</span>
              <TrendingUp className="size-4 text-emerald-400" />
            </div>
            <div className="mt-3 text-3xl font-black text-white">
              ₹{(activeMrrPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0 })}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {activePaidEnts.length} paid · ₹{(collectedSaasPaise / 100).toLocaleString("en-IN")} collected incl. GST
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
              <span>7-Day Trials Active</span>
              <Users className="size-4 text-indigo-400" />
            </div>
            <div className="mt-3 text-3xl font-black text-white">{triallingEnts.length}</div>
            <p className="mt-1 text-xs text-slate-500">
              {triallingEnts.filter((e) => e.mandate_status === "authorized").length} with authorized AutoPay mandate
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
              <span>Past-Due &amp; At-Risk</span>
              <ShieldAlert className="size-4 text-rose-400" />
            </div>
            <div className="mt-3 text-3xl font-black text-white">{dunningEnts.length}</div>
            <p className="mt-1 text-xs text-slate-500">
              {dunningEnts.filter((e) => e.status === "past_due").length} in grace · {dunningEnts.filter((e) => e.status === "suspended" || e.status === "expired").length} paused
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h2 className="text-base font-bold text-white">Tenant SaaS Subscriptions &amp; Dunning Queue</h2>
            <p className="mt-1 text-xs text-slate-400">
              Real-time subscription status, trial conversion readiness, and renewal/grace deadlines.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/40 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Clinic</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">AutoPay</th>
                  <th className="px-4 py-3 text-right">Next Date / End</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {(entitlements || []).slice(0, 25).map((e) => {
                  const dateIso = e.status === "trialing" ? e.trial_ends_at : e.status === "past_due" ? e.grace_ends_at : e.current_period_end;
                  return (
                    <tr key={e.organization_id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 font-semibold text-slate-100">{orgMap.get(e.organization_id) || e.organization_id.slice(0, 8)}</td>
                      <td className="px-4 py-3 text-slate-300">{planMap.get(e.plan_id)?.name || e.plan_id}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          e.status === "active" ? "bg-emerald-500/15 text-emerald-300" :
                          e.status === "trialing" ? "bg-indigo-500/15 text-indigo-300" :
                          e.status === "past_due" ? "bg-amber-500/15 text-amber-300" :
                          "bg-rose-500/15 text-rose-300"
                        }`}>
                          {e.status}{e.cancel_at_period_end ? " (cancelling)" : ""}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {e.mandate_gateway ? `${e.mandate_gateway.toUpperCase()} · ` : ""}{e.mandate_status || "none"}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-mono text-slate-300">
                        {dateIso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(dateIso)) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* KPI Cards Row (S5-08) */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Gross Platform Usage</span>
            <Flame className="size-4 text-amber-400" />
          </div>
          <div className="mt-3 text-3xl font-black text-white">₹{totalRevenueINR}</div>
          <p className="mt-1 text-xs text-slate-500">Across all WhatsApp Cloud dispatches</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Prepaid Float Balance</span>
            <CreditCard className="size-4 text-teal-400" />
          </div>
          <div className="mt-3 text-3xl font-black text-white">₹{totalWalletBalancesINR}</div>
          <p className="mt-1 text-xs text-slate-500">Held in tenant wallets</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Low Balance Alerts</span>
            <AlertCircle className="size-4 text-rose-400" />
          </div>
          <div className="mt-3 text-3xl font-black text-white">{lowBalanceCount}</div>
          <p className="mt-1 text-xs text-slate-500">Wallets below warning threshold</p>
        </div>
      </div>

      {/* Per-Tenant Wallet Breakdown */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-white">Tenant Prepaid Wallets</h2>
            <p className="mt-1 text-xs text-slate-400">
              Live balances and automated warning thresholds for each tenant clinic.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/40 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Clinic Organization</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">Warning Threshold</th>
                <th className="px-4 py-3 text-right">Wallet Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {(wallets || []).map((w) => {
                const balancePaise = Number(w.balance_paise) || 0;
                const thresholdPaise = Number(w.warning_threshold_paise) || 5000;
                const isLow = balancePaise < thresholdPaise;
                const clinicName = orgMap.get(w.organization_id) || "Demo Clinic";

                return (
                  <tr key={w.organization_id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3.5">
                      <b className="text-slate-100">{clinicName}</b>
                      <span className="text-[11px] text-slate-500 block">ID: {w.organization_id.slice(0, 8)}...</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-white">
                      ₹{(balancePaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-400">
                      ₹{(thresholdPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isLow
                            ? "bg-rose-500/10 text-rose-400 ring-1 ring-inset ring-rose-500/20"
                            : "bg-emerald-500/10 text-emerald-400 ring-1 ring-inset ring-emerald-500/20"
                        }`}
                      >
                        {isLow ? "Needs Top-Up" : "Healthy"}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {(!wallets || wallets.length === 0) && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500 text-xs">
                    No active prepaid wallets recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* S5-09: WhatsApp Rate Card Manager */}
      <RateCardManager initialRateCards={rateCards as RateCardItem[] | undefined} />

      {/* S5-10: Monthly Reconciliation Dashboard */}
      <ReconciliationDashboard />
    </div>
  );
}
