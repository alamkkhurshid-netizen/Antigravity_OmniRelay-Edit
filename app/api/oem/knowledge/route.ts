import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) return NextResponse.json({ error: "OEM operator access required." }, { status: 403 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("onboarding_agent_kb")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) return NextResponse.json({ error: "OEM operator access required." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    question_pattern?: string;
    verified_answer?: string;
    step_id?: string;
    decision?: "approve" | "dismiss";
  };

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  if (body.decision === "dismiss" && body.id) {
    const { error } = await admin
      .from("onboarding_agent_kb")
      .update({ status: "dismissed", updated_at: nowIso })
      .eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const q = String(body.question_pattern || "").trim();
  const a = String(body.verified_answer || "").trim();
  if (!a) return NextResponse.json({ error: "Verified answer is required." }, { status: 400 });

  if (body.id) {
    const { error } = await admin
      .from("onboarding_agent_kb")
      .update({
        ...(q ? { question_pattern: q } : {}),
        verified_answer: a,
        status: "approved",
        approved_by: user.id,
        approved_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (!q) return NextResponse.json({ error: "Question is required." }, { status: 400 });
  const { error } = await admin.from("onboarding_agent_kb").insert({
    question_pattern: q,
    verified_answer: a,
    step_id: body.step_id || "onboarding",
    status: "approved",
    approved_by: user.id,
    approved_at: nowIso,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
