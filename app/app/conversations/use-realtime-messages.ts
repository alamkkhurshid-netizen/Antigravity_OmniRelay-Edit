import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type RealtimeStatus = "connecting" | "live" | "reconnecting";

export function useRealtimeMessages(
  organizationId: string,
  activeId: string | null,
  initialConversations: any[],
  initialMessages: any[]
) {
  const [conversations, setConversations] = useState(initialConversations);
  const [messages, setMessages] = useState(initialMessages);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("connecting");
  const realtimeStatusRef = useRef<RealtimeStatus>("connecting");

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`inbox:${organizationId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `organization_id=eq.${organizationId}` }, (event) => {
        const next = event.new as any;
        if (!next?.id) return;
        setMessages((current) => [...current.filter((item) => item.id !== next.id), next]
          .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations", filter: `organization_id=eq.${organizationId}` }, (event) => {
        const next = event.new as any;
        if (!next?.id) return;
        setConversations((current) => [next, ...current.filter((item) => item.id !== next.id)]);
      })
      .subscribe((status) => {
        const nextState: RealtimeStatus =
          status === "SUBSCRIBED"
            ? "live"
            : status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT"
              ? "reconnecting"
              : "connecting";
        realtimeStatusRef.current = nextState;
        setRealtimeStatus(nextState);
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId]);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let inFlight = false;

    async function recoverLiveUpdates() {
      if (inFlight || cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      // Skip polling whenever live Realtime WebSocket is connected
      if (realtimeStatusRef.current === "live") return;
      inFlight = true;
      try {
        const [messagesResult, conversationsResult] = await Promise.all([
          supabase
            .from("messages")
            .select("id,conversation_id,external_id,direction,content,status,timestamp,agent_id")
            .eq("organization_id", organizationId)
            .order("timestamp", { ascending: false })
            .limit(400),
          supabase
            .from("conversations")
            .select("id,service,organization_address,contact_address,name,status,ai_paused,paused_at,assigned_agent_id,extra,created_at,updated_at")
            .eq("organization_id", organizationId)
            .order("updated_at", { ascending: false })
            .limit(100),
        ]);
        if (cancelled) return;
        if (messagesResult.data) {
          const fetched = [...messagesResult.data].reverse();
          setMessages((current) => {
            const voiceCalls = current.filter((m) => m.id.startsWith("voice_"));
            if (voiceCalls.length === 0) return fetched;
            const merged = [...fetched, ...voiceCalls.filter((v) => !fetched.some((f) => f.id === v.id))];
            merged.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
            return merged;
          });
        }
        if (conversationsResult.data) {
          setConversations(conversationsResult.data);
        }
      } finally {
        inFlight = false;
      }
    }

    const interval = window.setInterval(() => void recoverLiveUpdates(), 12000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [organizationId]);

  useEffect(() => {
    if (!activeId) return;
    const supabase = createClient();
    let cancelled = false;

    async function refreshStatuses() {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (realtimeStatusRef.current === "live") return;
      const { data } = await supabase
        .from("messages")
        .select("id,external_id,status")
        .eq("organization_id", organizationId)
        .eq("conversation_id", activeId)
        .order("timestamp", { ascending: false })
        .limit(80);
      if (cancelled || !data) return;
      const updates = new Map(data.map((item) => [item.id, item]));
      setMessages((current) => current.map((message) => {
        const update = updates.get(message.id);
        return update ? { ...message, ...update } : message;
      }));
    }

    const interval = window.setInterval(() => void refreshStatuses(), 12000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeId, organizationId]);

  return {
    conversations,
    setConversations,
    messages,
    setMessages,
    realtimeStatus,
  };
}
