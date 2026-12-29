import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

type ReviewAction = "mark_reviewed" | "add_note" | "verify_and_send" | "order_repeat" | "set_followup";

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization, user } = gate;

  const body = (await request.json().catch(() => ({}))) as {
    documentId?: string;
    action?: ReviewAction;
    note?: string;
    message?: string;
    tests?: string[];
    followUpLabel?: string;
  };

  const documentId = String(body.documentId ?? "").trim();
  const action = body.action;
  if (!UUID_RE.test(documentId) || !action) {
    return NextResponse.json({ error: "Valid documentId and action are required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const admin = createAdminClient();
  const { data: doc } = await admin
    .from("patient_documents")
    .select("id, organization_id, patient_id, title, doctor_name, resource_id, network_doctor_id")
    .eq("id", documentId)
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  // Resolve reviewer display name & enforce visiting-doctor isolation if caller is a standalone network doctor
  const { data: netDoc } = await admin
    .from("network_doctors")
    .select("id, full_name")
    .eq("user_id", user.id)
    .eq("organization_id", organization.id)
    .maybeSingle();

  const { data: agentRow } = await admin
    .from("agents")
    .select("role")
    .eq("organization_id", organization.id)
    .eq("user_id", user.id)
    .eq("ai", false)
    .maybeSingle();

  // If caller is ONLY a visiting doctor (not owner/admin), verify patient is booked with them
  const isClinicAdmin = agentRow?.role === "owner" || agentRow?.role === "admin";
  if (!isClinicAdmin && netDoc?.id && doc.network_doctor_id && String(doc.network_doctor_id) !== String(netDoc.id)) {
    return NextResponse.json(
      { error: "Access restricted to patients booked with you." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const reviewerName =
    netDoc?.full_name ||
    doc.doctor_name ||
    (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null) ||
    "Attending Doctor";
  const nowIso = new Date().toISOString();

  const updateFields: Record<string, unknown> = {
    reviewed_by: reviewerName,
    reviewed_at: nowIso,
    doctor_verified_at: nowIso,
    doctor_verified_by: user.id,
  };

  let pushedMessage = "";
  if (action === "add_note" && body.note?.trim()) {
    updateFields.doctor_remark = body.note.trim().slice(0, 600);
  } else if (action === "verify_and_send" && body.message?.trim()) {
    pushedMessage = body.message.trim().slice(0, 1200);
    updateFields.doctor_remark = pushedMessage.slice(0, 600);
  } else if (action === "order_repeat") {
    const tests = Array.isArray(body.tests) ? body.tests.map((t) => String(t).trim()).filter(Boolean) : [];
    if (tests.length > 0) {
      pushedMessage = `Repeat tests requested by ${reviewerName}: ${tests.join(", ")}. Please upload the new report here once ready.`;
      updateFields.doctor_remark = pushedMessage.slice(0, 600);
    }
  } else if (action === "set_followup" && body.followUpLabel?.trim()) {
    pushedMessage = `Follow-up recommended (${body.followUpLabel.trim()}) with ${reviewerName} to review your report together.`;
    updateFields.doctor_remark = pushedMessage.slice(0, 600);
  }

  let upd = await admin
    .from("patient_documents")
    .update(updateFields)
    .eq("id", doc.id)
    .eq("organization_id", organization.id);

  if (upd.error && /column|schema cache/i.test(upd.error.message || "")) {
    upd = await admin
      .from("patient_documents")
      .update({
        reviewed_by: reviewerName,
        reviewed_at: nowIso,
        ...(updateFields.doctor_remark ? { doctor_remark: updateFields.doctor_remark } : {}),
      })
      .eq("id", doc.id)
      .eq("organization_id", organization.id);
  }

  if (pushedMessage) {
    await admin.from("patient_doctor_messages").insert({
      organization_id: organization.id,
      patient_id: doc.patient_id,
      document_id: doc.id,
      doctor_name: reviewerName,
      message: pushedMessage,
      is_read: false,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      reviewed_by: reviewerName,
      reviewed_at: nowIso,
      pushed_message: pushedMessage || null,
    },
    { headers: NO_STORE_HEADERS }
  );
}
