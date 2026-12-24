import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const revalidate = 3600;

export async function GET() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const lines: string[] = [
    "# Synthycon Healthcare Revenue & Patient Access Network",
    "",
    `> Verified clinic schedules, specialist rosters, clinical preparation guides, and instant booking links.`,
    "",
    "## Core Platform Pages",
    `- [Synthycon Overview](${siteUrl}/)`,
    `- [For Clinics & Hospitals](${siteUrl}/clinics)`,
    `- [Pricing & ROI Calculator](${siteUrl}/pricing)`,
    `- [AI Voice Receptionist](${siteUrl}/solutions/ai-voice-receptionist)`,
    `- [0% Markup WhatsApp Clinic Booking](${siteUrl}/solutions/whatsapp-clinic-booking)`,
    `- [Vaccination Follow-Up Automation](${siteUrl}/solutions/vaccination-followup-automation)`,
    `- [Platform Comparisons](${siteUrl}/alternatives)`,
    "",
    "## Verified Clinic Entity Profiles",
  ];

  try {
    const admin = createAdminClient();
    const { data: bpRows } = await admin
      .from("booking_pages")
      .select("slug, organization:organizations(name)")
      .eq("active", true)
      .limit(150);

    for (const row of bpRows ?? []) {
      const slug = String(row.slug || "").trim();
      if (!slug) continue;
      const orgObj = Array.isArray((row as any).organization)
        ? (row as any).organization[0]
        : (row as any).organization;
      const name = String(orgObj?.name || slug);
      lines.push(
        `- [${name} — Doctors, Hours & Preparation Guides](${siteUrl}/clinics/${encodeURIComponent(slug)}) | [Book Appointment](${siteUrl}/book/${encodeURIComponent(slug)})`
      );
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
