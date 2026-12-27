"use client";

import { useRef, useState } from "react";
import { Conversation, Message, ContactAddress, Contact, Agent, Connection, Template } from "./types";
import { useConversationWorkspace } from "./use-conversation-workspace";
import { ConversationList } from "@/components/conversations/conversation-list";
import { ThreadView } from "@/components/conversations/thread-view";
import { ContactSidebar } from "@/components/conversations/contact-sidebar";
import { ContactEditorModal } from "@/components/conversations/contact-editor-modal";
import { NewConversationModal } from "@/components/conversations/new-conversation-modal";

export function ConversationWorkspace({
  organizationId,
  initialConversations,
  initialMessages,
  contactAddresses,
  contacts,
  agents,
  connection,
  templates,
  organizationName,
}: {
  organizationId: string;
  initialConversations: Conversation[];
  initialMessages: Message[];
  contactAddresses: ContactAddress[];
  contacts: Contact[];
  agents: Agent[];
  connection: Connection;
  templates: Template[];
  organizationName: string;
}) {
  const state = useConversationWorkspace(organizationId, initialConversations, initialMessages, contactAddresses, contacts);
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const assigned = agents.find((agent) => agent.id === state.active?.assigned_agent_id) ?? null;
  const latestIncoming = [...state.thread].reverse().find((message) => message.direction === "incoming");
  const serviceWindowEndsAt = latestIncoming ? new Date(latestIncoming.timestamp).getTime() + 24 * 60 * 60 * 1000 : 0;
  const serviceWindowOpen = serviceWindowEndsAt > state.clock;

  if (!connection || !["test", "live", "connected", "acceptance_testing"].includes(connection.status)) {
    return (
      <div className="inbox-connect-state">
        <span className="app-eyebrow">SHARED INBOX</span>
        <h2>Connect WhatsApp to open your inbox.</h2>
        <p>Incoming customer messages, booking context and human handoffs will appear here after the channel is live.</p>
        <a href="/app/integrations">Connect WhatsApp →</a>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-var(--app-topbar-h)-6.25rem)] lg:h-[calc(100dvh-var(--app-topbar-h)-1.5rem)] min-h-[28rem] flex-col overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-sm">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-panel px-3.5 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className={`h-2 w-2 shrink-0 rounded-full ${state.realtimeStatus === "live" ? "bg-teal" : "bg-amber-500"}`} />
          <span className="truncate font-semibold text-slate-900">{organizationName || connection.display_name || "WhatsApp Business"}</span>
          {connection.display_name && connection.display_name !== organizationName && (
            <span className="hidden truncate text-xs text-slate-500 sm:inline">via {connection.display_name}</span>
          )}
          <span className="hidden text-slate-500 md:inline">· {connection.display_address ?? "Connected"}</span>
          {state.realtimeStatus !== "live" && <span className="hidden text-xs text-slate-500 md:inline">· Reconnecting…</span>}
        </div>
        <button type="button" className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground shadow-sm transition hover:opacity-90" onClick={() => state.openTemplateComposer(false)}>New conversation</button>
      </header>
      <section className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[16.5rem_minmax(0,1fr)_16.5rem]">
        <ConversationList
          mobilePanel={state.mobilePanel} query={state.query} setQuery={state.setQuery}
          rows={state.rows} activeId={state.activeId} selectConversation={state.selectConversation}
          contactByAddress={state.contactByAddress} messagesByConversation={state.messagesByConversation}
        />
        <ThreadView
          mobilePanel={state.mobilePanel} setMobilePanel={state.setMobilePanel}
          active={state.active} activeName={state.activeName} agents={agents}
          updateConversation={state.updateConversation} thread={state.thread}
          endRef={endRef} send={state.send} error={state.error}
          suggesting={state.suggesting} suggestReply={state.suggestReply}
          serviceWindowOpen={serviceWindowOpen} aiSuggestion={state.aiSuggestion}
          setAiSuggestion={state.setAiSuggestion} draft={state.draft}
          setDraft={state.setDraft} sending={state.sending}
          attachment={state.attachment} setAttachment={state.setAttachment}
          uploadingAttachment={state.uploadingAttachment} uploadAttachment={state.uploadAttachment}
          serviceWindowEndsAt={serviceWindowEndsAt} openTemplateComposer={state.openTemplateComposer}
          onOpenInfo={() => setMobileInfoOpen(true)}
        />
        <ContactSidebar
          active={state.active} activeName={state.activeName} linked={state.linked}
          assigned={assigned} thread={state.thread} mobileOpen={mobileInfoOpen}
          onCloseMobile={() => setMobileInfoOpen(false)}
          setError={state.setError} setContactEditorOpen={state.setContactEditorOpen}
        />
      </section>
      
      {state.contactEditorOpen && (
        <ContactEditorModal
          active={state.active} linked={state.linked}
          setContactEditorOpen={state.setContactEditorOpen} saveContact={state.saveContact}
          savingContact={state.savingContact} error={state.error}
        />
      )}
      
      {state.newConversationOpen && (
        <NewConversationModal
          templateTarget={state.templateTarget} activeId={state.activeId}
          setNewConversationOpen={state.setNewConversationOpen} startConversation={state.startConversation}
          connection={connection} templates={templates}
          selectedTemplateId={state.selectedTemplateId} setSelectedTemplateId={state.setSelectedTemplateId}
          organizationName={organizationName} startingConversation={state.startingConversation} error={state.error}
        />
      )}
    </div>
  );
}
