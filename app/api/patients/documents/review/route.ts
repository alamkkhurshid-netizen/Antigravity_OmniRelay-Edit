import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

type ReviewAction = "mark_reviewed" | "add_note" | "verify_and_send" | "order_repeat" | "set_followup";

const ALLOWED_ACTIONS = new Set<ReviewAction>([
  "mark_reviewed",
  "add_note",
  "verify_and_send",
  "order_repeat",
  "set_followup",
]);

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
  if (!UUID_RE.test(documentId) || !action || !ALLOWED_ACTIONS.has(action)) {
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

  // Resolve reviewer display name & enforce visiting-doctor isolation (fail-closed)
  const { data: netDoc } = await admin
    .from("network_doctors")
    .select("id, full_name")
    .eq("user_id", user.id)
    .maybeSingle();

  const { data: agentRow } = await admin
    .from("agents")
    .select("extra")
    .eq("organization_id", organization.id)
    .eq("user_id", user.id)
    .eq("ai", false)
    .maybeSingle();

  const agentRole = String((agentRow?.extra as { role?: string } | null)?.role || "member");
  const isClinicAdmin = agentRole === "owner" || agentRole === "admin";
  if (!isClinicAdmin) {
    if (!netDoc?.id) {
      return NextResponse.json(
        { error: "Doctor privileges required to review patient reports." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const assignedToCaller =
      Boolean(doc.network_doctor_id) && String(doc.network_doctor_id) === String(netDoc.id);
    if (!assignedToCaller) {
      const { data: bookedAppt } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", organization.id)
        .eq("patient_id", doc.patient_id)
        .eq("network_doctor_id", netDoc.id)
        .neq("status", "cancelled")
        .limit(1)
        .maybeSingle();
      if (!bookedAppt) {
        return NextResponse.json(
          { error: "Access restricted to patients booked with you." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
    }
  }

  const reviewerName =
    netDoc?.full_name ||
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
  if (action === "add_note" && typeof body.note === "string" && body.note.trim()) {
    updateFields.doctor_remark = body.note.trim().slice(0, 600);
  } else if (action === "verify_and_send" && typeof body.message === "string" && body.message.trim()) {
    pushedMessage = body.message.trim().slice(0, 1200);
    updateFields.doctor_remark = pushedMessage.slice(0, 600);
  } else if (action === "order_repeat") {
    const tests = Array.isArray(body.tests)
      ? body.tests.slice(0, 20).map((t) => String(t).trim().slice(0, 80)).filter(Boolean)
      : [];
    if (tests.length > 0) {
      pushedMessage = `Repeat tests requested by ${reviewerName}: ${tests.join(", ")}. Please upload the new report here once ready.`;
      updateFields.doctor_remark = pushedMessage.slice(0, 600);
    }
  } else if (action === "set_followup" && typeof body.followUpLabel === "string" && body.followUpLabel.trim()) {
    pushedMessage = `Follow-up recommended (${body.followUpLabel.trim().slice(0, 120)}) with ${reviewerName} to review your report together.`;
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
  if (upd.error) {
    return NextResponse.json({ error: "Failed to save report review." }, { status: 500, headers: NO_STORE_HEADERS });
  }

  if (pushedMessage) {
    const { error: msgErr } = await admin.from("patient_doctor_messages").insert({
      organization_id: organization.id,
      patient_id: doc.patient_id,
      document_id: doc.id,
      doctor_name: reviewerName,
      message: pushedMessage,
      is_read: false,
    });
    if (msgErr) {
      return NextResponse.json(
        { error: "Report reviewed, but patient message could not be delivered." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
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
