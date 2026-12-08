import type { SupabaseClient } from "@supabase/supabase-js";

export type DoctorWhatsAppEvent = "doctor_doc_id_welcome" | "doctor_daily_roster_summary";

export async function queueDoctorWhatsAppMessage({
  admin,
  organizationId,
  doctorName,
  doctorPhone,
  eventType,
  bodyParams,
  fallbackText,
  source,
}: {
  admin: SupabaseClient;
  organizationId: string;
  doctorName: string;
  doctorPhone: string | null | undefined;
  eventType: DoctorWhatsAppEvent;
  bodyParams: string[];
  fallbackText: string;
  source: string;
}): Promise<boolean> {
  const waDigits = String(doctorPhone ?? "").replace(/\D/g, "");
  if (waDigits.length < 10) return false;

  const [{ data: waConn }, { data: tpl }] = await Promise.all([
    admin
      .from("channel_connections")
      .select("external_phone_number_id")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .eq("status", "active")
      .limit(1)
      .maybeSingle(),
    admin
      .from("channel_message_templates")
      .select("provider_template_name, language_code")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .eq("event_type", eventType)
      .eq("status", "approved")
      .limit(1)
      .maybeSingle(),
  ]);

  if (!waConn?.external_phone_number_id) return false;

  const { data: conv } = await admin
    .from("conversations")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("service", "whatsapp")
    .eq("contact_address", waDigits)
    .limit(1)
    .maybeSingle();

  let convId = conv?.id;
  if (!convId) {
    const made = await admin
      .from("conversations")
      .insert({
        organization_id: organizationId,
        service: "whatsapp",
        organization_address: waConn.external_phone_number_id,
        contact_address: waDigits,
        name: `Dr. ${doctorName}`,
        status: "active",
        ai_paused: true,
        extra: { source },
      })
      .select("id")
      .single();
    convId = made.data?.id;
  }

  if (!convId) return false;

  const content = tpl?.provider_template_name
    ? {
        version: "1",
        type: "data",
        kind: "template",
        text: fallbackText,
        data: {
          name: tpl.provider_template_name,
          language: { code: tpl.language_code || "en" },
          components: [
            {
              type: "body",
              parameters: bodyParams.map((text) => ({ type: "text", text: String(text) })),
            },
          ],
        },
      }
    : {
        version: "1",
        type: "text",
        text: fallbackText,
      };

  const { error } = await admin.from("messages").insert({
    organization_id: organizationId,
    conversation_id: convId,
    service: "whatsapp",
    organization_address: waConn.external_phone_number_id,
    contact_address: waDigits,
    direction: "outgoing",
    content,
    status: { status: "queued", source },
  });

  return !error;
}
