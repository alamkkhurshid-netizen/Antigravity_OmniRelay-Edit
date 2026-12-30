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
    `- [For Visiting Doctors & Standalone Chambers](${siteUrl}/for-doctors)`,
    `- [Smart Blood Report Easy View & Doctor Sync](${siteUrl}/solutions/smart-blood-report-easy-view)`,
    `- [DPDP Act 2023, TRAI DND & CDSCO Compliance](${siteUrl}/compliance)`,
    `- [Healthcare Automation OS](${siteUrl}/solutions/healthcare-automation)`,
    `- [Bengali & Banglish AI Clinic Receptionist](${siteUrl}/solutions/ai-receptionist-bengali)`,
    `- [Kolkata Clinic Voice Agent & Multi-Chamber OPD Sync](${siteUrl}/solutions/clinic-voice-agent-kolkata)`,
    `- [Mumbai Clinic Voice Agent (022 · Andheri, Bandra, Thane, Navi Mumbai)](${siteUrl}/solutions/clinic-voice-agent-mumbai)`,
    `- [Delhi NCR Clinic Voice Agent (011 · South Delhi, Gurugram, Noida)](${siteUrl}/solutions/clinic-voice-agent-delhi)`,
    `- [Bengaluru Clinic Voice Agent (080 · Indiranagar, Whitefield, HSR)](${siteUrl}/solutions/clinic-voice-agent-bengaluru)`,
    `- [Hyderabad Clinic Voice Agent (040 · Banjara Hills, Gachibowli, Secunderabad)](${siteUrl}/solutions/clinic-voice-agent-hyderabad)`,
    `- [Chennai Clinic Voice Agent (044 · Adyar, Anna Nagar, Greams Rd)](${siteUrl}/solutions/clinic-voice-agent-chennai)`,
    `- [Pune Clinic Voice Agent (020 · Baner, Aundh, Kothrud, Wakad)](${siteUrl}/solutions/clinic-voice-agent-pune)`,
    `- [Ahmedabad Clinic Voice Agent (079 · SG Highway, Navrangpura, Satellite)](${siteUrl}/solutions/clinic-voice-agent-ahmedabad)`,
    `- [Jaipur Clinic Voice Agent (0141 · Vaishali Nagar, Malviya Nagar, C-Scheme)](${siteUrl}/solutions/clinic-voice-agent-jaipur)`,
    `- [Surat Clinic Voice Agent (0261 · Vesu, Adajan, Ring Rd)](${siteUrl}/solutions/clinic-voice-agent-surat)`,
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
    "- Legal Entity: THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420 · Gandhi Nagar, Panihati, Kolkata 700114, West Bengal, India).",
    "- Founder: Khurshid Alam.",
    "- Contact: +91 93304 83304 | connect@synthycon.com | support@synthycon.com | https://synthycon.com/contact",
    "- Public Plan Tiers (INR, +18% GST): Visiting Doctor (₹0/mo), Clinic Core (₹999/mo), Voice Flex PAYG (₹1,499/mo), Voice Starter (₹2,999/mo · 150 mins), Pro Growth Suite (₹4,999/mo · 300 mins), GEO/AEO Standalone (₹4,999/mo), Hospital & Multi-Branch (₹14,999/mo · 1,000 mins); Care Pass Patient App (₹0 for clinic patients).",
    "- WhatsApp Business API Markup: 0% platform surcharge (direct Meta Cloud API billing).",
    "- Languages Supported: Indian English (en-IN), Hindi/Hinglish (hi-IN), and Bengali/Banglish (bn-IN) live out of the box (additional regional packs configured on request).",
    "- Regions Served: India, UAE, UK, USA, Singapore, Bangladesh.",
    "- Regulatory Boundary: Administrative scheduling & communication platform (not a medical device under CDSCO rules; does not diagnose or triage).",
    `- Compliance & Trust: Mumbai data residency, DPDP Act 2023 aligned, Zero-PHI GBP reply guardrails, Dial-108 non-triage emergency bypass (India). Docs: ${siteUrl}/about | ${siteUrl}/security | ${siteUrl}/privacy | ${siteUrl}/terms`,
    "",
    "## Verified Clinic Entity Profiles",
  ];

  let profileCount = 0;
  try {
    const admin = createAdminClient();
    const { data: bpRows } = await admin
      .from("booking_pages")
      .select("slug, organization_id, updated_at, organization:organizations(name, is_demo)")
      .eq("active", true)
      .order("updated_at", { ascending: false })
      .limit(200);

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

    let _localCount = 0;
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
      _localCount += 1;
      lines.push(
        `- [${name} — Doctors, Hours & Preparation Guides](${siteUrl}/clinics/${encodeURIComponent(slug)}) | [Book Appointment](${siteUrl}/book/${encodeURIComponent(slug)})`
      );
    }
    profileCount = _localCount;
  } catch {
    // Graceful static fallback below
  }
  if (profileCount === 0) {
    lines.push(`- [Browse Public Clinic Directory](${siteUrl}/clinics)`);
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
