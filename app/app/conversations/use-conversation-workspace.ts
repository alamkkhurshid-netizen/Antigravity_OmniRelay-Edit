import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AiSuggestion, Contact, ContactAddress, Conversation, Message } from "./types";
import { object, textFromContent, normalizeConversationText } from "./utils";
import { useRealtimeMessages } from "./use-realtime-messages";

export interface ActiveAttachment {
  url: string;
  storagePath?: string;
  fileName: string;
  mediaType: "image" | "document";
  fileSize?: number;
}

export function useConversationWorkspace(
  organizationId: string,
  initialConversations: Conversation[],
  initialMessages: Message[],
  initialContactAddresses: ContactAddress[],
  initialContacts: Contact[]
) {
  const [activeId, setActiveId] = useState(initialConversations[0]?.id ?? null);
  const { conversations, setConversations, messages, setMessages, realtimeStatus } = useRealtimeMessages(organizationId, activeId, initialConversations, initialMessages);
  
  const [contactRows, setContactRows] = useState(initialContacts);
  const [addressRows, setAddressRows] = useState(initialContactAddresses);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ActiveAttachment | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [sending, setSending] = useState(false);
  const [contactEditorOpen, setContactEditorOpen] = useState(false);
  const [newConversationOpen, setNewConversationOpen] = useState(false);
  const [startingConversation, setStartingConversation] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiSuggestion | null>(null);
  const [error, setError] = useState("");
  const [mobilePanel, setMobilePanel] = useState<"list" | "thread">("list");
  const [clock, setClock] = useState(() => Date.now());
  const [templateTarget, setTemplateTarget] = useState<{ phone: string; name: string } | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  const searchParams = useSearchParams();
  const phoneParam = searchParams?.get("phone");
  const nameParam = searchParams?.get("name");

  useEffect(() => {
    if (!phoneParam) return;
    const cleanTarget = phoneParam.replace(/\D/g, "").slice(-10);
    if (!cleanTarget) return;

    const matched = conversations.find((c) => {
      const cPhone = (c.contact_address || "").replace(/\D/g, "").slice(-10);
      return cPhone === cleanTarget;
    });

    const id = window.setTimeout(() => {
      if (matched) {
        setActiveId(matched.id);
        setMobilePanel("thread");
      } else {
        setTemplateTarget({ phone: phoneParam, name: nameParam || "" });
        setNewConversationOpen(true);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [phoneParam, nameParam, conversations]);

  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const contactByAddress = useMemo(() => {
    const contactMap = new Map(contactRows.map((item) => [item.id, item]));
    return new Map(addressRows.map((item) => [item.address, {
      address: item,
      contact: item.contact_id ? contactMap.get(item.contact_id) ?? null : null,
    }]));
  }, [addressRows, contactRows]);

  const messagesByConversation = useMemo(() => {
    const map = new Map<string, Message[]>();
    for (const message of messages) {
      const list = map.get(message.conversation_id);
      if (list) list.push(message);
      else map.set(message.conversation_id, [message]);
    }
    return map;
  }, [messages]);

  const rows = useMemo(() => conversations.filter((conversation) => {
    const linked = conversation.contact_address ? contactByAddress.get(conversation.contact_address) : null;
    const name = linked?.contact?.name ?? conversation.name ?? conversation.contact_address ?? "Unknown contact";
    return `${name} ${conversation.contact_address ?? ""}`.toLowerCase().includes(query.trim().toLowerCase());
  }).sort((a, b) => {
    const aLast = messagesByConversation.get(a.id)?.at(-1)?.timestamp ?? a.updated_at;
    const bLast = messagesByConversation.get(b.id)?.at(-1)?.timestamp ?? b.updated_at;
    return new Date(bLast).getTime() - new Date(aLast).getTime();
  }), [conversations, contactByAddress, messagesByConversation, query]);

  const active = conversations.find((item) => item.id === activeId) ?? null;
  const thread = active ? messagesByConversation.get(active.id) ?? [] : [];
  const linked = active?.contact_address ? (contactByAddress.get(active.contact_address) ?? null) : null;
  const rawActiveName = linked?.contact?.name ?? active?.name ?? active?.contact_address ?? "Unknown contact";
  const activeName = normalizeConversationText(rawActiveName);

  function selectConversation(id: string) {
    setActiveId(id);
    setMobilePanel("thread");
    setDraft("");
    setAttachment(null);
    setAiSuggestion(null);
    setError("");
  }

  function openTemplateComposer(useActiveContact = false) {
    setError("");
    setSelectedTemplateId("");
    setTemplateTarget(useActiveContact && active?.contact_address
      ? { phone: active.contact_address, name: activeName }
      : null);
    setNewConversationOpen(true);
  }

  async function uploadAttachment(file: File) {
    if (!file) return;
    setUploadingAttachment(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/campaigns/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Attachment upload failed.");
      } else {
        setAttachment({
          url: data.url,
          storagePath: data.storagePath,
          fileName: data.fileName,
          mediaType: data.mediaType,
          fileSize: data.fileSize,
        });
      }
    } catch (err: any) {
      setError(err?.message || "Failed to upload attachment.");
    } finally {
      setUploadingAttachment(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!active || (!draft.trim() && !attachment) || sending || uploadingAttachment) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/conversations/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: active.id,
          text: draft.trim(),
          mediaUrl: attachment?.url,
          mediaType: attachment?.mediaType,
          fileName: attachment?.fileName,
        }),
      });
      const result = await response.json().catch(() => ({})) as { message?: Message; error?: string; code?: string };
      if (!response.ok || !result.message) {
        setError(result.error ?? "Message could not be sent.");
        if (result.code === "WHATSAPP_SERVICE_WINDOW_CLOSED") setClock(() => Date.now());
      } else {
        setMessages((current) => [...current.filter((item) => item.id !== result.message!.id), result.message!]);
        setConversations((current) => current.map((item) => item.id === active.id ? { ...item, ai_paused: true, updated_at: new Date().toISOString() } : item));
        setDraft("");
        setAttachment(null);
      }
    } catch {
      setError("Network error while sending message.");
    } finally {
      setSending(false);
    }
  }

  async function updateConversation(update: { assignedAgentId?: string | null; aiPaused?: boolean }) {
    if (!active) return;
    setError("");
    try {
      const response = await fetch("/api/conversations/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: active.id, ...update }),
      });
      const result = await response.json().catch(() => ({})) as { conversation?: Conversation; error?: string };
      if (!response.ok || !result.conversation) return setError(result.error ?? "Conversation could not be updated.");
      setConversations((current) => current.map((item) => item.id === result.conversation!.id ? result.conversation! : item));
    } catch {
      setError("Network error while updating conversation.");
    }
  }

  async function suggestReply() {
    if (!active || suggesting) return;
    const latestIncoming = [...thread].reverse().find((message) => message.direction === "incoming");
    const patientQuestion = latestIncoming ? textFromContent(latestIncoming.content) : "";
    if (!patientQuestion || patientQuestion === "Message" || patientQuestion.startsWith("Attachment")) {
      setError("A text message from the patient is required before the concierge can suggest a reply.");
      return;
    }
    setSuggesting(true);
    setAiSuggestion(null);
    setError("");
    try {
      const response = await fetch("/api/agents/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: patientQuestion }),
      });
      const result = await response.json().catch(() => ({})) as AiSuggestion & { error?: string };
      if (!response.ok || !result.answer) setError(result.error ?? "The concierge could not prepare a safe draft.");
      else setAiSuggestion(result);
    } catch {
      setError("Network error while preparing suggested reply.");
    } finally {
      setSuggesting(false);
    }
  }

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active?.contact_address || savingContact) return;
    setSavingContact(true);
    setError("");
    try {
      const data = new FormData(event.currentTarget);
      const response = await fetch("/api/contacts/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: object(linked?.contact?.extra).patient_id,
          contactAddress: active.contact_address,
          fullName: data.get("fullName"),
          email: data.get("email"),
          age: data.get("age") ? Number(data.get("age")) : null,
          locality: data.get("locality"),
          pincode: data.get("pincode"),
          healthConcern: data.get("healthConcern"),
          careConsent: data.get("careConsent") === "on",
          marketingConsent: data.get("marketingConsent") === "on",
        }),
      });
      const result = await response.json().catch(() => ({})) as { contact?: Contact; address?: ContactAddress; error?: string };
      if (!response.ok || !result.contact || !result.address) {
        setError(result.error ?? "Contact could not be saved.");
      } else {
        setContactRows((current) => [...current.filter((item) => item.id !== result.contact!.id), result.contact!]);
        setAddressRows((current) => [...current.filter((item) => item.address !== result.address!.address), result.address!]);
        setContactEditorOpen(false);
      }
    } catch {
      setError("Network error while saving contact.");
    } finally {
      setSavingContact(false);
    }
  }

  async function startConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startingConversation) return;
    setStartingConversation(true);
    setError("");
    try {
      const data = new FormData(event.currentTarget);
      const response = await fetch("/api/conversations/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: data.get("phone"),
          name: data.get("name"),
          templateId: data.get("templateId"),
          templateVariables: Object.fromEntries([...data.entries()]
            .filter(([key]) => key.startsWith("variable:"))
            .map(([key, value]) => [key.slice(9), String(value)])),
          consentSource: data.get("consentSource"),
          consentConfirmed: data.get("consentConfirmed") === "on",
        }),
      });
      const result = await response.json().catch(() => ({})) as {
        conversation?: Conversation; message?: Message; contact?: Contact; address?: ContactAddress; error?: string;
      };
      if (!response.ok || !result.conversation || !result.message || !result.contact || !result.address) {
        setError(result.error ?? "Conversation could not be started.");
      } else {
        setConversations((current) => [result.conversation!, ...current.filter((item) => item.id !== result.conversation!.id)]);
        setMessages((current) => [...current.filter((item) => item.id !== result.message!.id), result.message!]);
        setContactRows((current) => [...current.filter((item) => item.id !== result.contact!.id), result.contact!]);
        setAddressRows((current) => [...current.filter((item) => item.address !== result.address!.address), result.address!]);
        selectConversation(result.conversation.id);
        setSelectedTemplateId("");
        setNewConversationOpen(false);
      }
    } catch {
      setError("Network error while starting conversation.");
    } finally {
      setStartingConversation(false);
    }
  }

  return {
    activeId, setActiveId, realtimeStatus,
    query, setQuery, draft, setDraft,
    attachment, setAttachment, uploadingAttachment, uploadAttachment,
    sending, setSending, contactEditorOpen, setContactEditorOpen,
    newConversationOpen, setNewConversationOpen, startingConversation,
    savingContact, suggesting, aiSuggestion, setAiSuggestion,
    error, setError, mobilePanel, setMobilePanel, clock,
    templateTarget, setTemplateTarget, selectedTemplateId, setSelectedTemplateId,
    contactByAddress, messagesByConversation, rows, active, thread, linked, activeName,
    selectConversation, openTemplateComposer, send, updateConversation, suggestReply,
    saveContact, startConversation
  };
}
