import { NextRequest, NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export async function GET(request: NextRequest) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  const { supabase, organization } = gate;
  const rawDate = request.nextUrl.searchParams.get("date") ?? "";
  const date = DATE_RE.test(rawDate) ? rawDate : todayIst();

  const startIst = new Date(`${date}T00:00:00+05:30`);
  const endIst = new Date(`${date}T23:59:59.999+05:30`);

  const [apptsRes, resourcesRes, locationsRes, servicesRes, queueRes] = await Promise.all([
    supabase
      .from("appointments")
      .select(
        "id,resource_id,location_id,service_id,customer_name,customer_phone,starts_at,ends_at,status,notes,follow_up_at,resource:booking_resources(name),location:business_locations(name),service:organization_services(name,duration_minutes)"
      )
      .eq("organization_id", organization.id)
      .gte("starts_at", startIst.toISOString())
      .lte("starts_at", endIst.toISOString())
      .order("starts_at", { ascending: true })
      .limit(200),
    supabase
      .from("booking_resources")
      .select("id,name,resource_type")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("name"),
    supabase
      .from("business_locations")
      .select("id,name,timezone")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("name"),
    supabase
      .from("organization_services")
      .select("id,name,duration_minutes")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .eq("booking_enabled", true)
      .order("name"),
    supabase
      .from("appointment_queue_entries")
      .select("appointment_id,token_number,queue_status")
      .eq("organization_id", organization.id)
      .eq("queue_date", date),
  ]);

  if (apptsRes.error) {
    return NextResponse.json({ error: apptsRes.error.message }, { status: 500 });
  }

  return NextResponse.json({
    organizationId: organization.id,
    date,
    appointments: apptsRes.data ?? [],
    resources: resourcesRes.data ?? [],
    locations: locationsRes.data ?? [],
    services: servicesRes.data ?? [],
    queueEntries: queueRes.data ?? [],
  });
}
