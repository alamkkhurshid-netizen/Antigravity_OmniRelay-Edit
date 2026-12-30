import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import { notifyIndexNow } from "@/lib/geo/indexnow";

export const dynamic = "force-dynamic";

function redactPiiForFaq(text: string): string {
  return text
    .replace(/\b\d{10,14}\b/g, "[phone]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET() {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization } = gate;

  const ent = await checkFeatureEntitlement(organization.id, "geo_ai_growth");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Voice-to-GEO requires Pro Growth or GEO Add-On." },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();

  const [{ data: existingFaqs }, { data: callRows }] = await Promise.all([
    admin
      .from("rag_knowledge_items")
      .select("id, title, content, updated_at")
      .eq("organization_id", organization.id)
      .eq("status", "approved")
      .order("updated_at", { ascending: false })
      .limit(50),
    admin
      .from("voice_call_logs")
      .select("id, summary, outcome, created_at")
      .eq("org_id", organization.id)
      .gte("created_at", thirtyDaysAgo)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const existingTitles = new Set(
    (existingFaqs ?? []).map((f: any) => String(f.title || "").toLowerCase().trim())
  );

  const candidateMap = new Map<string, { question: string; count: number; sampleContext: string }>();
  for (const row of (callRows ?? []) as any[]) {
    const rawText = redactPiiForFaq(String(row.summary || row.outcome || ""));
    if (!rawText || rawText.length < 10) continue;
    const match = rawText.match(/([^.?!]{10,120}\?)/);
    const q = (match ? match[1] : rawText.slice(0, 110)).slice(0, 155).trim();
    const key = q.toLowerCase();
    if (existingTitles.has(key)) continue;
    const prev = candidateMap.get(key);
    if (prev) prev.count += 1;
    else candidateMap.set(key, { question: q, count: 1, sampleContext: rawText.slice(0, 220) });
  }

  const candidates = Array.from(candidateMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return NextResponse.json(
    { candidates, publishedCount: (existingFaqs ?? []).length },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization, user } = gate;

  const ent = await checkFeatureEntitlement(organization.id, "geo_ai_growth");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Voice-to-GEO requires Pro Growth or GEO Add-On." },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    question?: string;
    answer?: string;
  };
  const question = redactPiiForFaq(String(body.question || "")).slice(0, 155);
  const answer = redactPiiForFaq(String(body.answer || "")).slice(0, 1500);

  if (question.length < 6 || answer.length < 10) {
    return NextResponse.json(
      { error: "Provide both a patient question (6–155 chars) and a doctor-approved answer." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: created, error } = await admin
    .from("rag_knowledge_items")
    .insert({
      organization_id: organization.id,
      title: question,
      content: `${answer} (Verified by ${organization.name}; AI-assisted patient FAQ.)`,
      source_type: "faq",
      status: "approved",
      created_by: user.id,
    })
    .select("id, title, content, status, updated_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const { data: bp } = await admin
    .from("booking_pages")
    .select("slug")
    .eq("organization_id", organization.id)
    .eq("active", true)
    .limit(1)
    .maybeSingle();

  if (bp?.slug) {
    const clinicPath = `/clinics/${encodeURIComponent(bp.slug)}`;
    revalidatePath(clinicPath);
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
    void notifyIndexNow([`${siteUrl}${clinicPath}`]).catch(() => null);
  }

  return NextResponse.json({ ok: true, faq: created }, { status: 201, headers: NO_STORE_HEADERS });
}
