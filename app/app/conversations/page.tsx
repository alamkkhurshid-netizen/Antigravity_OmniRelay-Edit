import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { ConversationWorkspace } from "./conversation-workspace";

export default async function ConversationsPage() {
  const { supabase, organization, isVisitingDoctorOnly } = await getWorkspace();
  if (isVisitingDoctorOnly) redirect("/app/my-chambers");
  if (!organization) redirect("/onboarding");

  const [
    { data: conversations },
    { data: messages },
    { data: contactAddresses },
    { data: contacts },
    { data: agents },
    { data: connection },
    { data: templates },
    { data: voiceLogs },
  ] = await Promise.all([
    supabase
      .from("conversations")
      .select("id,service,organization_address,contact_address,name,status,ai_paused,paused_at,assigned_agent_id,extra,created_at,updated_at")
      .eq("organization_id", organization.id)
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("messages")
      .select("id,conversation_id,external_id,direction,content,status,timestamp,agent_id")
      .eq("organization_id", organization.id)
      .order("timestamp", { ascending: false })
      .limit(500),
    supabase
      .from("contacts_addresses")
      .select("address,contact_id,extra,status")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .limit(500),
    supabase
      .from("contacts")
      .select("id,name,status,extra")
      .eq("organization_id", organization.id)
      .limit(500),
    supabase
      .from("agents")
      .select("id,name,picture,ai,user_id")
      .eq("organization_id", organization.id)
      .limit(100),
    supabase
      .from("channel_connections")
      .select("status,display_name,display_address")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .maybeSingle(),
    supabase
      .from("channel_message_templates")
      .select("id,event_type,provider_template_name,language_code,status,variable_map")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .eq("status", "approved")
      .order("event_type")
      .limit(100),
    supabase
      .from("voice_call_logs")
      .select("id,org_id,contact_phone,direction,agent_type,vertical,duration_seconds,cost_inr,outcome,exotel_call_sid,summary,created_at")
      .eq("org_id", organization.id)
      .order("created_at", { ascending: true })
      .limit(200),
  ]);

  // Phase 1: Unified Timeline Feed - Merge Voice AI Calls into Customer Conversations
  const convByPhone = new Map<string, NonNullable<typeof conversations>[number]>();
  for (const c of conversations ?? []) {
    const clean = (c.contact_address || "").replace(/\D/g, "").slice(-10);
    if (clean && !convByPhone.has(clean)) convByPhone.set(clean, c);
  }
  const voiceMessages: any[] = (voiceLogs ?? []).flatMap((log) => {
    const cleanLogPhone = (log.contact_phone || "").replace(/\D/g, "").slice(-10);
    if (!cleanLogPhone) return [];
    const conv = convByPhone.get(cleanLogPhone);
    if (!conv) return [];

    return [{
      id: `voice_${log.id}`,
      conversation_id: conv.id,
      external_id: log.exotel_call_sid || null,
      direction: (log.direction === "outbound" ? "outgoing" : "incoming") as "outgoing" | "incoming",
      content: {
        kind: "voice_call",
        duration_seconds: log.duration_seconds || 0,
        outcome: log.outcome || "completed",
        agent_type: log.agent_type || "receptionist",
        summary: log.summary || "Voice consultation inquiry handled by Maya AI.",
        transcript: null,
        call_sid: log.exotel_call_sid,
        cost_inr: log.cost_inr,
      },
      status: { delivery: "completed", voice: true },
      timestamp: log.created_at || new Date().toISOString(),
      agent_id: null,
    }];
  });

  const allMessages = [...([...(messages ?? [])].reverse()), ...voiceMessages].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  return (
    <ConversationWorkspace
      organizationId={organization.id}
      initialConversations={conversations ?? []}
      initialMessages={allMessages}
      contactAddresses={contactAddresses ?? []}
      contacts={contacts ?? []}
      agents={agents ?? []}
      connection={connection}
      templates={templates ?? []}
      organizationName={organization.name}
    />
  );
}
