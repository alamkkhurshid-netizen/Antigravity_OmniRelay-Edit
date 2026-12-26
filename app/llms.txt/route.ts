import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";

export const revalidate = 3600;

export async function GET() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const lines: string[] = [
    "# Synthycon — AI Voice Agent, 0% Markup WhatsApp & Healthcare Automation OS",
    "",
    "> A Therasynergy Biomedex Company. Verified multilingual AI Voice Agents, 0% Markup Meta WhatsApp Automation, Connected Calendars, Care Pass, and GEO AI Visibility for IVF/dental/diagnostic clinics, hospitals, and service businesses.",
    "",
    "## Core Platform & Horizontal Automation",
    `- [Synthycon Overview](${siteUrl}/)`,
    `- [AI Voice Agent (Horizontal Inbound & Outbound)](${siteUrl}/solutions/ai-voice-agent)`,
    `- [0% Markup WhatsApp Business Automation](${siteUrl}/solutions/whatsapp-business-automation)`,
    `- [0% WhatsApp API Markup Breakdown (Meta Direct Pass-Through)](${siteUrl}/0-percent-whatsapp-markup)`,
    `- [Pricing & ROI Calculator (Starting ₹999/mo)](${siteUrl}/pricing)`,
    `- [Platform Comparisons vs Wati, Bolna, Ringg AI, Vapi, Retell, Sarvam](${siteUrl}/alternatives)`,
    "",
    "## Healthcare, Regional Pages, Tools & Guides",
    `- [For Clinics & Hospitals](${siteUrl}/clinics)`,
    `- [Healthcare Automation OS](${siteUrl}/solutions/healthcare-automation)`,
    `- [Bengali & Banglish AI Clinic Receptionist](${siteUrl}/solutions/ai-receptionist-bengali)`,
    `- [Kolkata Clinic Voice Agent & Multi-Chamber OPD Sync](${siteUrl}/solutions/clinic-voice-agent-kolkata)`,
    `- [IVF & Fertility Clinic Automation](${siteUrl}/solutions/ivf-fertility-automation)`,
    `- [Dental & Implant Clinic Automation](${siteUrl}/solutions/dental-clinic-automation)`,
    `- [Diagnostic & MRI Centre Automation](${siteUrl}/solutions/diagnostic-lab-automation)`,
    `- [AI Voice Receptionist for Clinics](${siteUrl}/solutions/ai-voice-receptionist)`,
    `- [0% Markup WhatsApp Clinic Booking](${siteUrl}/solutions/whatsapp-clinic-booking)`,
    `- [Vaccination & Patient Follow-Up Automation](${siteUrl}/solutions/vaccination-followup-automation)`,
    `- [Free IAP ACVIP & Govt UIP Vaccination Schedule Calculator](${siteUrl}/tools/vaccination-schedule-calculator)`,
    `- [Healthcare GEO & AI Visibility Radar](${siteUrl}/solutions/geo-ai-visibility)`,
    `- [Clinic Automation Research & Guides (/learn)](${siteUrl}/learn)`,
    `- [Guide: Meta WhatsApp Pricing India 2026 vs Markups](${siteUrl}/learn/meta-whatsapp-pricing-india-2026-markups)`,
    `- [Guide: Inside a Bengali & Banglish Clinic Call](${siteUrl}/learn/bengali-banglish-clinic-voice-ai)`,
    "",
    "## Key Verifiable Facts",
    "- Legal Entity: THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420 · Gandhi Nagar, Kolkata 700114, India).",
    "- Contact: +91 93304 83304 | connect@synthycon.com | https://synthycon.com/contact",
    "- WhatsApp Business API Markup: 0% platform surcharge (direct Meta Cloud API billing).",
    "- Languages Supported: Indian English, Hindi/Hinglish, and Bengali/Banglish live out of the box (additional Indian and global regional packs configured on clinic request).",
    "- Regions Served: India, UAE, UK, USA, Singapore, Bangladesh.",
    "- New Capabilities: Multilingual Doctor-Patient Consultation MOM + Verbatim Transcripts (with portal toggle), Closed-Loop Pediatric Immunization, Care Pass 3D Companion (₹249/mo · ₹2,988/yr retail value, ₹0 for clinic patients) with 2-call AI reminder scheduler, and Weekly GEO AI Visibility Radar.",
    "- Compliance & Security: Mumbai residency, DPDP Act 2023 aligned, Zero-PHI GBP reply guardrails, zero review gating, Dial-108 non-triage emergency bypass (https://synthycon.com/security).",
    "",
    "## Verified Clinic Entity Profiles",
  ];

  try {
    const admin = createAdminClient();
    const { data: bpRows } = await admin
      .from("booking_pages")
      .select("slug, organization_id, organization:organizations(name, is_demo)")
      .eq("active", true)
      .limit(150);

    const orgIds = Array.from(new Set((bpRows ?? []).map((r) => String(r.organization_id || "")).filter(Boolean)));
    const [{ data: doctorRows }, { data: locationRows }] = orgIds.length
      ? await Promise.all([
          admin.from("booking_resources").select("organization_id").in("organization_id", orgIds).eq("active", true),
          admin.from("business_locations").select("organization_id").in("organization_id", orgIds).eq("active", true),
        ])
      : [{ data: [] }, { data: [] }];

    const doctorCounts = new Map<string, number>();
    for (const d of doctorRows ?? []) {
      const id = String(d.organization_id);
      doctorCounts.set(id, (doctorCounts.get(id) ?? 0) + 1);
    }
    const locationCounts = new Map<string, number>();
    for (const l of locationRows ?? []) {
      const id = String(l.organization_id);
      locationCounts.set(id, (locationCounts.get(id) ?? 0) + 1);
    }

    let profileCount = 0;
    for (const row of bpRows ?? []) {
      const slug = String(row.slug || "").trim();
      const orgId = String(row.organization_id || "");
      const orgObj = Array.isArray((row as any).organization)
        ? (row as any).organization[0]
        : (row as any).organization;
      const name = String(orgObj?.name || slug);

      if (
        !isEligiblePublicClinicEntity({
          slug,
          name,
          isDemo: Boolean(orgObj?.is_demo),
          activeDoctorCount: doctorCounts.get(orgId) ?? 0,
          activeLocationCount: locationCounts.get(orgId) ?? 0,
        })
      ) {
        continue;
      }
      profileCount += 1;
      lines.push(
        `- [${name} — Doctors, Hours & Preparation Guides](${siteUrl}/clinics/${encodeURIComponent(slug)}) | [Book Appointment](${siteUrl}/book/${encodeURIComponent(slug)})`
      );
    }
    if (profileCount === 0) {
      lines.push(`- [Browse Public Clinic Directory](${siteUrl}/clinics)`);
    }
  } catch {
    // Graceful static fallback
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
