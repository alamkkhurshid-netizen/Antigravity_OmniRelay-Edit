import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { applyVoiceAuditSuggestion } from "@/lib/voice/audit-apply";

export const dynamic = "force-dynamic";

/**
 * Scanner-safe GET preview (never mutates live clinic config on link-preview bots).
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() || "";
  if (!token) return NextResponse.json({ error: "Missing token" }, { status: 400 });

  const admin = createAdminClient();
  const { data: suggestion } = await admin
    .from("voice_audit_suggestions")
    .select("id, organization_id, category, title, reason, evidence_count, proposed_patch, status, approval_token_expires_at")
    .eq("approval_token", token)
    .maybeSingle();

  if (!suggestion) return NextResponse.json({ error: "Invalid approval link" }, { status: 404 });
  if (new Date(suggestion.approval_token_expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "Approval link expired" }, { status: 410 });
  }

  return NextResponse.json({ suggestion });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = String(body?.token || "").trim();
    const via = body?.via === "whatsapp_link" ? "whatsapp_link" : "email_link";
    if (!token) return NextResponse.json({ error: "Missing approval token" }, { status: 400 });

    const res = await applyVoiceAuditSuggestion({
      approvalToken: token,
      approvedVia: via,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, suggestion: res.suggestion });
  } catch (err: any) {
    console.error("[VOICE_AUDIT_TOKEN_APPROVE] Error:", err);
    return NextResponse.json({ error: "Failed to apply improvement" }, { status: 500 });
  }
}
