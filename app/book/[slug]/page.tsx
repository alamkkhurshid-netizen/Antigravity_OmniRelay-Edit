import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BookingConcierge } from "./booking-concierge";

export const metadata = { title: "Book an appointment" };

type BookingSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function PublicBookingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: BookingSearchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === "string" ? query[key] as string : "";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_booking_page", { p_slug: slug });
  if (error || !data) notFound();

  // Enforce visiting doctor Pay-at-Clinic rule from doctor_clinic_links
  const admin = createAdminClient();
  const assignments = Array.isArray((data as { assignments?: unknown[] }).assignments)
    ? ((data as { assignments: Array<{ resource_id?: string; services?: Array<Record<string, unknown>> }> }).assignments)
    : [];
  const resourceIds = Array.from(new Set(assignments.map((a) => a.resource_id).filter((id): id is string => Boolean(id))));
  if (resourceIds.length > 0) {
    const { data: visitingLinks } = await admin
      .from("doctor_clinic_links")
      .select("resource_id")
      .in("resource_id", resourceIds)
      .eq("status", "active")
      .eq("payment_mode", "pay_at_clinic");
    const payAtClinicSet = new Set((visitingLinks ?? []).map((l) => String(l.resource_id)));
    for (const assignment of assignments) {
      if (assignment.resource_id && payAtClinicSet.has(assignment.resource_id) && Array.isArray(assignment.services)) {
        assignment.services = assignment.services.map((svc) => ({
          ...svc,
          payment_mode: "pay_at_location",
          allowed_payment_modes: ["pay_at_location"],
        }));
      }
    }
  }

  const handoffToken=value("handoff");
  const handoff=handoffToken?(await admin.rpc("get_whatsapp_booking_handoff",{p_token:handoffToken})).data:null;
  return <BookingConcierge page={data} initialSelection={{
    serviceId:handoff?.service_id??value("service"),locationId:handoff?.location_id??value("location"),resourceId:handoff?.resource_id??value("provider"),
    date:value("date"),slot:handoff?.starts_at??value("slot"),source:value("source"),handoffToken,
    utmSource:value("utm_source"),utmMedium:value("utm_medium"),utmCampaign:value("utm_campaign"),
    patientName:handoff?.patient_name??"",bookingContactName:handoff?.booking_contact_name??"",
    bookingContactPhone:handoff?.booking_contact_phone??"",relationship:handoff?.patient_relationship??"self",
  }} />;
}
