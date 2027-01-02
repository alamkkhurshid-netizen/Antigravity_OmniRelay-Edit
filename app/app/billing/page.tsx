import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { isCashfreeConfigured } from "@/lib/billing/cashfree";
import { BillingWorkspace } from "./billing-workspace";
import { OperationalWallet } from "./operational-wallet";
import { BillingControls } from "./billing-controls";
import { ActiveWallet } from "./active-wallet";
import { BillingTabs } from "./billing-tabs";
import { CancelMandateCard } from "./cancel-mandate-card";
import { GstProfileCard } from "./gst-profile-card";

export default async function BillingPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = (await searchParams) ?? {};
  const initialPlan = typeof query.plan === "string" ? query.plan : undefined;
  const initialGeoAddon = query.geo === "1" || query.geo === "true";
  const initialBranchCount = typeof query.branches === "string" ? Math.max(1, Math.min(25, Number(query.branches) || 1)) : 1;
  const isTopupDeepLink = query.action === "topup";
  const requestedTopupAmount = typeof query.amount === "string" ? Number(query.amount) : undefined;
  const topupSource = typeof query.source === "string" ? query.source : undefined;

  const { supabase, organization, isVisitingDoctorOnly, memberRole } = await getWorkspace();
  if (isVisitingDoctorOnly) redirect("/app/my-chambers");
  if (!organization) redirect("/onboarding");
  const normalizedRole = String(memberRole ?? "member").toLowerCase();
  if (normalizedRole !== "owner" && normalizedRole !== "admin") {
    return (
      <section className="mx-auto my-12 max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Owner or admin access required</h2>
        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
          Plans, invoices, and wallet top-ups can only be viewed or managed by clinic owners and admins.
        </p>
      </section>
    );
  }
  const [
    { data: entitlement }, 
    { data: plans }, 
    { data: orders }, 
    { data: notices }, 
    { data: invoices }, 
    { data: usage }, 
    { data: rates },
    { data: wallet },
    { data: tier },
    { data: orgProfile }
  ] = await Promise.all([
    supabase.from("entitlements").select("plan_id,status,trial_started_at,trial_ends_at,current_period_end,conversations_quota,mandate_status,mandate_gateway,cancel_at_period_end").eq("organization_id", organization.id).maybeSingle(),
    supabase.from("saas_plans").select("id,name,monthly_price_paise,max_locations,max_seats,conversations_quota,voice_minutes_quota,overage_rate_paise,features").eq("active",true).order("display_order"),
    supabase.from("saas_billing_orders").select("id,plan_id,amount_paise,status,paid_at,created_at,period_end,provider_payment_id,metadata").eq("organization_id",organization.id).order("created_at",{ascending:false}).limit(8),
    supabase.from("billing_notice_events").select("id,notice_type,status,scheduled_for").eq("organization_id",organization.id).lte("scheduled_for",new Date().toISOString()).order("scheduled_for",{ascending:false}).limit(5),
    supabase.from("saas_invoices").select("id,billing_order_id,invoice_number,plan_id,total_paise,status,issued_at,period_start,period_end").eq("organization_id",organization.id).order("issued_at",{ascending:false}).limit(8),
    supabase.from("operational_usage_events").select("id,source_type,message_category,delivery_status,estimated_total_paise,occurred_at,metadata").eq("organization_id",organization.id).order("occurred_at",{ascending:false}).limit(30),
    supabase.from("whatsapp_rate_cards").select("message_category,base_rate_paise,platform_fee_paise,source_version,verification_status").eq("channel","whatsapp").eq("country_code","IN").in("verification_status",["draft","verified"]),
    supabase.schema("billing").from("tenant_wallets").select("balance_paise,warning_threshold_paise").eq("organization_id",organization.id).maybeSingle(),
    supabase.schema("billing").from("tenant_pricing_tiers").select("tier_name,markup_percentage").eq("organization_id",organization.id).maybeSingle(),
    supabase.from("onboarding_profiles").select("email,primary_phone").eq("organization_id",organization.id).maybeSingle()
  ]);
  const orgBillingMeta = ((organization.extra as { billing?: Record<string, string> } | null)?.billing) || {};
  const realPaidOrders = (orders ?? []).filter((o) => {
    const meta = (o.metadata || {}) as Record<string, unknown>;
    const isTrialAuthOnly = meta.trial_mandate === true && !o.provider_payment_id;
    return !isTrialAuthOnly && o.status === "paid";
  });
  const accessEnd=entitlement?.status==="active"?entitlement.current_period_end:entitlement?.trial_ends_at;
  const endLabel=accessEnd?new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"long",year:"numeric"}).format(new Date(accessEnd)):null;
  const activePlanObj=(plans??[]).find((p)=>p.id===entitlement?.plan_id);
  const activePlanName=activePlanObj?.name??(entitlement?.plan_id?entitlement.plan_id.replaceAll("_"," "):"Launch Plan");
  const accessTitle=endLabel
    ? `${entitlement?.status==="active"?"Active plan":"Trial access"} until ${endLabel}`
    : entitlement?.status==="active"
      ? `${activePlanName} · Active subscription`
      : `${activePlanName} · Setup & trial`;
  const accessSubtitle=endLabel
    ? `${activePlanName} plan · automatic invoicing and workspace controls are active.`
    : `${activePlanName} plan · renewal cycle will reflect here once automatic checkout or tax invoicing is scheduled.`;
  const defaultTab = isTopupDeepLink
    ? "overview"
    : (initialPlan || initialGeoAddon)
      ? "plans"
      : query.tab === "usage"
        ? "usage"
        : query.tab === "invoices"
          ? "invoices"
          : "overview";
  const activeGateway = (process.env.PAYMENT_GATEWAY || (isCashfreeConfigured() ? "cashfree" : "razorpay")).toLowerCase();
  const isTestGateway = activeGateway === "cashfree"
    ? (process.env.CASHFREE_MODE || "production").toLowerCase() === "sandbox"
    : (process.env.RAZORPAY_KEY_ID ?? "").startsWith("rzp_test_");

  return <section className="mx-auto grid max-w-7xl gap-5 pb-12">
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#2E37A4] uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
          CURRENT ACCESS
        </span>
        <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {accessTitle}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 font-medium">
          {accessSubtitle}
        </p>
      </div>
      
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700">
          <div className="flex flex-col text-left">
            <span className="text-slate-500">Plan</span>
            <span className="font-bold text-slate-900">{activePlanName}</span>
          </div>
          <span className="h-6 w-px bg-slate-200" />
          <div className="flex flex-col text-right">
            <span className="text-slate-500">Status</span>
            <span className={entitlement?.status === "active" ? "text-[#0F766E] uppercase font-bold" : "text-amber-700 uppercase font-bold"}>{entitlement?.status ?? "pending"}</span>
          </div>
        </div>
      </div>
      <CancelMandateCard
        status={entitlement?.status ?? "trialing"}
        mandateStatus={entitlement?.mandate_status ?? "none"}
        mandateGateway={entitlement?.mandate_gateway ?? null}
        cancelAtPeriodEnd={Boolean(entitlement?.cancel_at_period_end)}
        trialEndsAt={entitlement?.trial_ends_at ?? null}
        currentPeriodEnd={entitlement?.current_period_end ?? null}
      />
    </div>

    <BillingTabs
      defaultTab={defaultTab}
      plansCount={(plans ?? []).length}
      invoicesCount={invoices?.length ?? realPaidOrders.length ?? 0}
      overviewContent={
        <ActiveWallet
          wallet={wallet ?? null}
          tier={tier ?? null}
          organizationId={organization.id}
          isTest={isTestGateway}
          initialAmount={requestedTopupAmount}
          highlightTopup={isTopupDeepLink}
          topupSource={topupSource}
        />
      }
      plansContent={
        <BillingWorkspace
          plans={plans??[]}
          currentPlan={entitlement?.plan_id??null}
          status={entitlement?.status??"pending"}
          isTest={isTestGateway}
          business={organization.name}
          initialIncludeGeo={initialGeoAddon}
          initialBranches={initialBranchCount}
          highlightedPlan={initialPlan}
        />
      }
      usageContent={
        <>
          <OperationalWallet business={organization.name} usage={usage??[]} rates={rates??[]}/>
          <BillingControls usage={usage??[]} rates={rates??[]}/>
        </>
      }
      invoicesContent={
        <div className="space-y-5">
          <GstProfileCard
            initialGstin={orgBillingMeta.gstin || ""}
            initialStateCode={orgBillingMeta.state_code || "19"}
            initialEmail={orgBillingMeta.email || orgProfile?.email || ""}
            initialAddress={orgBillingMeta.address || ""}
            initialPhone={orgBillingMeta.phone || orgProfile?.primary_phone || ""}
          />
          <div className="grid gap-5 md:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">INVOICES &amp; PAYMENTS</span>
              <h3 className="text-lg font-bold text-slate-900">{invoices?.length ?? realPaidOrders.length} paid invoices</h3>
              {invoices?.length ? invoices.map((invoice) => (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3" key={invoice.id}>
                  <div className="min-w-0">
                    <b className="text-sm text-slate-900">{invoice.invoice_number}</b>
                    <small className="block text-xs text-slate-500">
                      {invoice.plan_id.replaceAll("_", " ")} · {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(invoice.issued_at))}
                    </small>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-slate-900">₹{(invoice.total_paise / 100).toLocaleString("en-IN")}</span>
                    <a
                      href={`/api/billing/invoices/${encodeURIComponent(invoice.billing_order_id)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2E37A4] hover:bg-[#EEF0FA]"
                    >
                      Print / PDF
                    </a>
                  </div>
                </div>
              )) : realPaidOrders.length ? realPaidOrders.map((order) => (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3" key={order.id}>
                  <div className="min-w-0">
                    <b className="text-sm text-slate-900">{order.plan_id.replaceAll("_", " ")}</b>
                    <small className="block text-xs text-slate-500">
                      {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(order.paid_at || order.created_at))}
                    </small>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-slate-900">₹{(order.amount_paise / 100).toLocaleString("en-IN")}</span>
                    <a
                      href={`/api/billing/invoices/${encodeURIComponent(order.id)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2E37A4] hover:bg-[#EEF0FA]"
                    >
                      Print / PDF
                    </a>
                  </div>
                </div>
              )) : (
                <p className="text-sm text-slate-500">
                  {entitlement?.status === "trialing"
                    ? "Your 7-day free trial is active (₹0 billed). Your first GST Tax Invoice will appear here after Day 7."
                    : "No subscription payments recorded yet."}
                </p>
              )}
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">REMINDER CENTRE</span>
              <h3 className="text-lg font-bold text-slate-900">{notices?.length ?? 0} billing notices</h3>
              {notices?.length ? notices.map((notice) => (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3" key={notice.id}>
                  <div className="min-w-0">
                    <b className="text-sm text-slate-900">{notice.notice_type.replaceAll("_", " ")}</b>
                    <small className="block text-xs text-slate-500">{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(notice.scheduled_for))}</small>
                  </div>
                  <i className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold not-italic uppercase text-slate-700">{notice.status}</i>
                </div>
              )) : <p className="text-sm text-slate-500">Nothing needs your attention.</p>}
            </article>
          </div>
        </div>
      }
    />
  </section>;
}
