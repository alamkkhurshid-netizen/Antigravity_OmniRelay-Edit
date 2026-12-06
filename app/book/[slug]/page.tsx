import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BookingConcierge } from "./booking-concierge";

type BookingSearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("get_public_booking_page", { p_slug: slug });
    const clinicName = data?.organization?.name || slug.replace(/-/g, " ");
    const title = `Book Appointment at ${clinicName}`;
    const description = `Book instant OPD consultations and follow-up visits at ${clinicName}. View doctor availability and reserve your slot online.`;
    return {
      title,
      description,
      alternates: { canonical: `/book/${slug}` },
      openGraph: {
        title,
        description,
        url: `/book/${slug}`,
        type: "website",
      },
    };
  } catch {
    return { title: "Book an appointment" };
  }
}

export default async function PublicBookingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: BookingSearchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === "string" ? query[key] as string : "";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_booking_page", { p_slug: slug });
  if (error || !data) notFound();
  const handoffToken=value("handoff");
  const handoff=handoffToken?(await createAdminClient().rpc("get_whatsapp_booking_handoff",{p_token:handoffToken})).data:null;
  const clinicName = data?.organization?.name || "Clinic";
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const clinicJsonLd = {
    "@context": "https://schema.org",
    "@type": "MedicalClinic",
    name: clinicName,
    url: `${siteUrl}/book/${slug}`,
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(clinicJsonLd) }} />
    <BookingConcierge page={data} initialSelection={{
      serviceId:handoff?.service_id??value("service"),locationId:handoff?.location_id??value("location"),resourceId:handoff?.resource_id??value("provider"),
      date:value("date"),slot:handoff?.starts_at??value("slot"),source:value("source"),handoffToken,
      patientName:handoff?.patient_name??"",bookingContactName:handoff?.booking_contact_name??"",
      bookingContactPhone:handoff?.booking_contact_phone??"",relationship:handoff?.patient_relationship??"self",
    }} />
  </>;
}
