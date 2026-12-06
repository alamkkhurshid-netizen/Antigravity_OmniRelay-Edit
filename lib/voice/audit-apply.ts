import { createAdminClient } from "@/lib/supabase/admin";
import {
  applyPatchToPersonaSettings,
  rollbackPersonaSettings,
  sanitizeAuditPatch,
} from "./audit-schema";

export async function applyVoiceAuditSuggestion(opts: {
  suggestionId?: string;
  approvalToken?: string;
  organizationId?: string;
  approvedBy?: string | null;
  approvedVia: "dashboard" | "email_link" | "whatsapp_link" | "oem_concierge";
}) {
  const admin = createAdminClient();
  let query = admin.from("voice_audit_suggestions").select("*");
  if (opts.suggestionId) {
    query = query.eq("id", opts.suggestionId);
    if (opts.organizationId) query = query.eq("organization_id", opts.organizationId);
  } else if (opts.approvalToken) {
    query = query.eq("approval_token", opts.approvalToken);
  } else {
    return { ok: false, status: 400, error: "suggestionId or approvalToken is required" };
  }

  const { data: suggestion, error } = await query.maybeSingle();
  if (error || !suggestion) {
    return { ok: false, status: 404, error: "Audit suggestion not found" };
  }
  if (suggestion.status !== "pending") {
    return { ok: false, status: 409, error: `Suggestion already ${suggestion.status}` };
  }
  if (new Date(suggestion.approval_token_expires_at).getTime() < Date.now()) {
    return { ok: false, status: 410, error: "Approval link has expired" };
  }

  const patch = sanitizeAuditPatch(suggestion.proposed_patch);

  // Fetch current voice_agent_configs for the org
  const { data: cfg } = await admin
    .from("voice_agent_configs")
    .select("org_id, greeting_message, operating_hours, sales_packages")
    .eq("org_id", suggestion.organization_id)
    .maybeSingle();

  const rawHours = (cfg?.operating_hours && typeof cfg.operating_hours === "object" ? cfg.operating_hours : { mon_sat: "09:00 - 19:00", sunday: "closed" }) as Record<string, any>;
  const currentPersona = (rawHours._persona_settings && typeof rawHours._persona_settings === "object" ? rawHours._persona_settings : {}) as Record<string, any>;

  const { nextSettings, previousSnapshot } = applyPatchToPersonaSettings(currentPersona, patch);

  const mergedHours = {
    ...rawHours,
    _persona_settings: nextSettings,
  };

  const updateFields: Record<string, any> = {
    operating_hours: mergedHours,
    updated_at: new Date().toISOString(),
  };
  if (patch.greeting_message) updateFields.greeting_message = patch.greeting_message;
  if (patch.sales_packages) updateFields.sales_packages = patch.sales_packages;

  if (cfg) {
    await admin.from("voice_agent_configs").update(updateFields).eq("org_id", suggestion.organization_id);
  } else {
    await admin.from("voice_agent_configs").insert({
      org_id: suggestion.organization_id,
      clinic_name: "My Clinic",
      receptionist_phone: "",
      ...updateFields,
    });
  }

  const nowIso = new Date().toISOString();
  const { data: updatedSuggestion } = await admin
    .from("voice_audit_suggestions")
    .update({
      status: "approved_applied",
      approved_by: opts.approvedBy || null,
      approved_via: opts.approvedVia,
      applied_at: nowIso,
      previous_snapshot: previousSnapshot,
    })
    .eq("id", suggestion.id)
    .select("*")
    .single();

  return { ok: true, status: 200, suggestion: updatedSuggestion };
}

export async function rollbackVoiceAuditSuggestion(opts: {
  suggestionId: string;
  organizationId: string;
}) {
  const admin = createAdminClient();
  const { data: suggestion } = await admin
    .from("voice_audit_suggestions")
    .select("*")
    .eq("id", opts.suggestionId)
    .eq("organization_id", opts.organizationId)
    .maybeSingle();

  if (!suggestion) return { ok: false, status: 404, error: "Suggestion not found" };
  if (suggestion.status !== "approved_applied") {
    return { ok: false, status: 409, error: "Only applied suggestions can be rolled back" };
  }

  const { data: cfg } = await admin
    .from("voice_agent_configs")
    .select("operating_hours")
    .eq("org_id", opts.organizationId)
    .maybeSingle();

  const rawHours = (cfg?.operating_hours && typeof cfg.operating_hours === "object" ? cfg.operating_hours : {}) as Record<string, any>;
  const currentPersona = (rawHours._persona_settings && typeof rawHours._persona_settings === "object" ? rawHours._persona_settings : {}) as Record<string, any>;
  const restoredPersona = rollbackPersonaSettings(currentPersona, suggestion.previous_snapshot);

  const updateFields: Record<string, any> = {
    operating_hours: { ...rawHours, _persona_settings: restoredPersona },
    updated_at: new Date().toISOString(),
  };
  if (typeof restoredPersona.greeting_message === "string") {
    updateFields.greeting_message = restoredPersona.greeting_message;
  }

  await admin.from("voice_agent_configs").update(updateFields).eq("org_id", opts.organizationId);
  const { data: rolled } = await admin
    .from("voice_audit_suggestions")
    .update({ status: "rolled_back" })
    .eq("id", suggestion.id)
    .select("*")
    .single();

  return { ok: true, status: 200, suggestion: rolled };
}
