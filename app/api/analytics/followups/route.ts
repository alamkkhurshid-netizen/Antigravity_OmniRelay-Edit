import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !organization) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const horizonDays = Math.min(90, Math.max(7, Number(searchParams.get("days") || "30")));
  const doctorFilter = String(searchParams.get("doctor") || "all").trim();

  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(startDate.getTime() + horizonDays * 24 * 60 * 60 * 1000);

  const [{ data: followups, error: fuErr }, { data: resources }, { data: assignments }, { data: services }] =
    await Promise.all([
      supabase
        .from("patient_followups")
        .select("*")
        .eq("organization_id", organization.id)
        .in("status", ["pending", "notified", "booked"])
        .gte("due_at", startDate.toISOString())
        .lte("due_at", endDate.toISOString())
        .order("due_at", { ascending: true }),
      supabase
        .from("booking_resources")
        .select("id,name")
        .eq("organization_id", organization.id)
        .eq("active", true),
      supabase
        .from("provider_location_assignments")
        .select("id,resource_id")
        .eq("organization_id", organization.id)
        .eq("active", true),
      supabase
        .from("provider_location_services")
        .select("assignment_id,price_paise")
        .eq("organization_id", organization.id)
        .eq("active", true),
    ]);

  if (fuErr) {
    return NextResponse.json({ error: fuErr.message }, { status: 400 });
  }

  // Build doctor name -> fee INR map
  const assignToResource = new Map<string, string>();
  (assignments ?? []).forEach((a: any) => {
    if (a.id && a.resource_id) assignToResource.set(a.id, a.resource_id);
  });
  const resourceToFee = new Map<string, number>();
  (services ?? []).forEach((s: any) => {
    const resId = assignToResource.get(s.assignment_id);
    if (resId && typeof s.price_paise === "number") {
      resourceToFee.set(resId, Math.round(s.price_paise / 100));
    }
  });
  const doctorFeeByName = new Map<string, number>();
  (resources ?? []).forEach((r: any) => {
    const fee = resourceToFee.get(r.id);
    if (r.name && fee !== undefined) {
      doctorFeeByName.set(String(r.name).toLowerCase().replace(/^dr\.?\s*/i, "").trim(), fee);
    }
  });

  const allFees = Array.from(doctorFeeByName.values());
  const defaultFee =
    allFees.length > 0 ? Math.round(allFees.reduce((a, b) => a + b, 0) / allFees.length) : 750;

  const resolveFee = (docName: string | null | undefined) => {
    if (!docName) return defaultFee;
    const clean = docName.toLowerCase().replace(/^dr\.?\s*/i, "").trim();
    return doctorFeeByName.get(clean) ?? defaultFee;
  };

  const rows = (followups ?? [])
    .filter((row: any) => {
      if (doctorFilter === "all") return true;
      return String(row.doctor_name || "").toLowerCase().includes(doctorFilter.toLowerCase());
    })
    .map((row: any) => {
      const feeInr = resolveFee(row.doctor_name);
      const dateKey = new Date(row.due_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      return {
        ...row,
        date_key: dateKey,
        estimated_fee_inr: feeInr,
      };
    });

  const byDateMap = new Map<string, { date: string; count: number; projectedRevenueInr: number }>();
  const byDoctorMap = new Map<string, { doctorName: string; count: number; projectedRevenueInr: number }>();
  const byTypeMap = new Map<string, { type: string; count: number; projectedRevenueInr: number }>();

  let totalProjectedRevenueInr = 0;
  let bookedCount = 0;

  for (const r of rows) {
    totalProjectedRevenueInr += r.estimated_fee_inr;
    if (r.status === "booked") bookedCount += 1;

    const dEntry = byDateMap.get(r.date_key) ?? { date: r.date_key, count: 0, projectedRevenueInr: 0 };
    dEntry.count += 1;
    dEntry.projectedRevenueInr += r.estimated_fee_inr;
    byDateMap.set(r.date_key, dEntry);

    const docLabel = r.doctor_name || "Unassigned / Clinic OPD";
    const docEntry = byDoctorMap.get(docLabel) ?? { doctorName: docLabel, count: 0, projectedRevenueInr: 0 };
    docEntry.count += 1;
    docEntry.projectedRevenueInr += r.estimated_fee_inr;
    byDoctorMap.set(docLabel, docEntry);

    const tLabel = r.followup_type || "routine_followup";
    const tEntry = byTypeMap.get(tLabel) ?? { type: tLabel, count: 0, projectedRevenueInr: 0 };
    tEntry.count += 1;
    tEntry.projectedRevenueInr += r.estimated_fee_inr;
    byTypeMap.set(tLabel, tEntry);
  }

  return NextResponse.json({
    horizonDays,
    totalExpectedVisits: rows.length,
    bookedCount,
    pendingCount: rows.length - bookedCount,
    totalProjectedRevenueInr,
    byDate: Array.from(byDateMap.values()),
    byDoctor: Array.from(byDoctorMap.values()).sort((a, b) => b.count - a.count),
    byType: Array.from(byTypeMap.values()).sort((a, b) => b.count - a.count),
    items: rows,
  });
}
