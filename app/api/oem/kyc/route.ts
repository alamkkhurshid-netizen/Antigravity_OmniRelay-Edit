import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";
import { sendEmail } from "@/lib/email";

type StoredKycDoc = {
  storageBucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  uploadedAt: string;
};

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) return NextResponse.json({ error: "OEM operator access required." }, { status: 403 });

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("organization_kyc_verifications")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const orgIds = (rows ?? []).map((r) => r.organization_id);
  const [{ data: orgs }, { data: profiles }, { data: channels }] = orgIds.length
    ? await Promise.all([
        admin.from("organizations").select("id, name").in("id", orgIds),
        admin
          .from("onboarding_profiles")
          .select("organization_id, business_name, clinic_mode, email, primary_phone")
          .in("organization_id", orgIds),
        admin
          .from("channel_connections")
          .select("organization_id, display_name, display_address, status")
          .in("organization_id", orgIds)
          .eq("channel", "whatsapp"),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const orgMap = new Map((orgs ?? []).map((o) => [o.id, o]));
  const profileMap = new Map((profiles ?? []).map((p) => [p.organization_id, p]));
  const waMap = new Map((channels ?? []).map((c) => [c.organization_id, c]));

  const enriched = await Promise.all(
    (rows ?? []).map(async (row) => {
      const rawDocs = (row.docs || {}) as Record<string, StoredKycDoc>;
      const signedDocs: Record<string, StoredKycDoc & { signedUrl?: string | null }> = {};
      for (const [k, doc] of Object.entries(rawDocs)) {
        if (!doc?.storagePath) continue;
        const signedUrl = await signClinicalObjectUrl({
          supabaseOrAdmin: admin,
          storageBucket: doc.storageBucket,
          storagePath: doc.storagePath,
          expiresInSeconds: 900,
        });
        signedDocs[k] = { ...doc, signedUrl };
      }
      const org = orgMap.get(row.organization_id);
      const prof = profileMap.get(row.organization_id);
      const wa = waMap.get(row.organization_id);
      return {
        ...row,
        docs: signedDocs,
        organizationName: prof?.business_name || org?.name || "Clinic",
        clinicMode: prof?.clinic_mode || "multi_doctor_clinic",
        email: prof?.email || null,
        primaryPhone: prof?.primary_phone || null,
        whatsappDisplayName: wa?.display_name || null,
        whatsappNumber: wa?.display_address || null,
        whatsappStatus: wa?.status || null,
      };
    })
  );

  return NextResponse.json({ ok: true, items: enriched });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) return NextResponse.json({ error: "OEM operator access required." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as {
    organizationId?: string;
    decision?: "approve" | "reject";
    reason?: string;
  };

  if (!body.organizationId || (body.decision !== "approve" && body.decision !== "reject")) {
    return NextResponse.json({ error: "organizationId and valid decision are required." }, { status: 400 });
  }
  if (body.decision === "reject" && !String(body.reason || "").trim()) {
    return NextResponse.json({ error: "Please provide a clear rejection reason." }, { status: 400 });
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const nextStatus = body.decision === "approve" ? "approved" : "rejected";

  const { error: updErr } = await admin
    .from("organization_kyc_verifications")
    .update({
      status: nextStatus,
      reviewed_by: user.id,
      reviewed_at: nowIso,
      rejection_reason: body.decision === "reject" ? String(body.reason).trim().slice(0, 400) : null,
      updated_at: nowIso,
    })
    .eq("organization_id", body.organizationId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  const { data: profile } = await admin
    .from("onboarding_profiles")
    .select("business_name, email")
    .eq("organization_id", body.organizationId)
    .maybeSingle();

  if (profile?.email) {
    const clinicName = profile.business_name || "Your Clinic";
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");
    await sendEmail({
      to: profile.email,
      from: process.env.BOOKINGS_FROM_EMAIL || "Synthycon Compliance <bookings@synthycon.com>",
      subject:
        nextStatus === "approved"
          ? `${clinicName} — Clinic KYC Verified`
          : `${clinicName} — Action Needed on Clinic KYC Documents`,
      html:
        nextStatus === "approved"
          ? `<p>Hello ${clinicName} team,</p><p>Your clinic identity and medical registration documents have been verified. Bulk WhatsApp Campaigns and Outbound Voice sweeps are now unlocked in your workspace.</p><p><a href="${appUrl}/app">Open Synthycon Workspace</a></p>`
          : `<p>Hello ${clinicName} team,</p><p>We could not verify one of your uploaded KYC documents: <strong>${String(body.reason).trim()}</strong>.</p><p>Please re-upload the updated document here: <a href="${appUrl}/app/settings/kyc">Complete Clinic Verification</a></p>`,
    }).catch(() => null);
  }

  return NextResponse.json({ ok: true, status: nextStatus });
}
