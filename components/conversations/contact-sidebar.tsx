"use client";

import { ChevronDown, FileText, Info, MapPin, Phone, X } from "lucide-react";
import { Accordion, Tabs } from "radix-ui";
import { Agent, Contact, ContactAddress, Conversation, Message } from "@/app/app/conversations/types";
import { object } from "@/app/app/conversations/utils";

interface ContactSidebarProps {
  active: Conversation | null;
  activeName: string;
  linked: { address: ContactAddress; contact: Contact | null } | null;
  assigned: Agent | null;
  thread?: Message[];
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  setError: (val: string) => void;
  setContactEditorOpen: (val: boolean) => void;
}

export function ContactSidebar({
  active, activeName, linked, assigned, thread = [], mobileOpen = false, onCloseMobile, setError, setContactEditorOpen
}: ContactSidebarProps) {
  const attachments = thread
    .map((m) => {
      const content = object(m.content);
      const url = typeof content.url === "string" ? content.url : typeof content.media_url === "string" ? content.media_url : null;
      if (!url) return null;
      const fileName = typeof content.fileName === "string" ? content.fileName : typeof content.filename === "string" ? content.filename : "Attachment";
      const kind = content.type === "image" || content.kind === "image" ? "Image" : "Document";
      return { id: m.id, url, fileName, kind, timestamp: m.timestamp };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <aside className={`${mobileOpen ? "fixed inset-y-0 right-0 z-40 w-80 max-w-[85vw] shadow-2xl block" : "hidden"} min-h-0 overflow-y-auto border-l border-slate-200 bg-white lg:static lg:block lg:w-auto lg:shadow-none`}>
      {active ? (
        <div className="p-3">
          {mobileOpen && onCloseMobile && (
            <div className="mb-2 flex justify-end lg:hidden">
              <button type="button" onClick={onCloseMobile} className="rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="Close patient details">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="border-b border-slate-200 pb-3 text-center">
            <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-[#2E37A4]">{activeName.slice(0, 1).toUpperCase()}</span>
            <h2 className="mt-1.5 text-xs font-semibold text-slate-900 truncate">{activeName}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{active.ai_paused ? "Human takeover active" : "AI assist ready"}</p>
          </div>
          <Tabs.Root defaultValue="info" className="mt-2.5">
            <Tabs.List className="grid grid-cols-3 rounded-lg bg-slate-100 p-1" aria-label="Patient context">
              <Tabs.Trigger value="info" className="rounded-md px-1.5 py-1 text-xs font-semibold text-slate-600 transition data-[state=active]:bg-white data-[state=active]:text-[#2E37A4] data-[state=active]:shadow-xs">Info</Tabs.Trigger>
              <Tabs.Trigger value="files" className="rounded-md px-1.5 py-1 text-xs font-semibold text-slate-600 transition data-[state=active]:bg-white data-[state=active]:text-[#2E37A4] data-[state=active]:shadow-xs">Files</Tabs.Trigger>
              <Tabs.Trigger value="care" className="rounded-md px-1.5 py-1 text-xs font-semibold text-slate-600 transition data-[state=active]:bg-white data-[state=active]:text-[#2E37A4] data-[state=active]:shadow-xs">Care</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="info" className="mt-2.5">
              <Accordion.Root type="multiple" defaultValue={["general", "appointments"]} className="divide-y divide-border rounded-lg border border-border">
                <Accordion.Item value="general">
                  <Accordion.Header>
                    <Accordion.Trigger className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-semibold">General info <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition data-[state=open]:rotate-180" /></Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="px-2.5 pb-2.5 text-xs text-muted-foreground">
                    <div className="grid grid-cols-[1rem_1fr] gap-x-2 gap-y-1.5 items-center">
                      <Phone className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{active.contact_address ?? "No phone"}</span>
                      <MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{String(object(linked?.contact?.extra).locality ?? "Location not added")}</span>
                      <Info className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{assigned?.name ?? "Unassigned"} · {active.status}</span>
                    </div>
                  </Accordion.Content>
                </Accordion.Item>
                <Accordion.Item value="appointments">
                  <Accordion.Header>
                    <Accordion.Trigger className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-semibold">Appointments <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition data-[state=open]:rotate-180" /></Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="px-2.5 pb-2 text-xs text-muted-foreground">
                    <p className="text-xs">View booking context and history.</p>
                    <a className="mt-1 inline-block text-xs font-semibold text-primary" href="/app/appointments">Open visits →</a>
                  </Accordion.Content>
                </Accordion.Item>
                <Accordion.Item value="payments">
                  <Accordion.Header>
                    <Accordion.Trigger className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-semibold">Payment links <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition data-[state=open]:rotate-180" /></Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="px-2.5 pb-2 text-xs text-muted-foreground">
                    <p className="text-xs">Protected clinical payment workflow.</p>
                    <a className="mt-1 inline-block text-xs font-semibold text-primary" href="/app/billing">Open billing →</a>
                  </Accordion.Content>
                </Accordion.Item>
              </Accordion.Root>
            </Tabs.Content>
            <Tabs.Content value="files" className="mt-2.5 space-y-2">
              {attachments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500">
                  <FileText className="mx-auto h-4 w-4 text-slate-400" />
                  <p className="mt-1 text-xs">No files in this chat.</p>
                </div>
              ) : (
                attachments.map((file) => (
                  <a
                    key={file.id}
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#2E37A4]" />
                      <span className="truncate font-medium">{file.fileName}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-slate-500">{file.kind}</span>
                  </a>
                ))
              )}
            </Tabs.Content>
            <Tabs.Content value="care" className="mt-2.5">
              <Accordion.Root type="single" collapsible defaultValue="plan" className="rounded-lg border border-border">
                <Accordion.Item value="plan">
                  <Accordion.Header>
                    <Accordion.Trigger className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-semibold">Care plan <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition data-[state=open]:rotate-180" /></Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="px-2.5 pb-2 text-xs text-muted-foreground">
                    <p className="text-xs">Care communication: {object(linked?.contact?.extra).care_communications_consent === true ? "allowed" : object(linked?.contact?.extra).care_communications_consent === false ? "not allowed" : "not recorded"}.</p>
                    <a className="mt-1 inline-block text-xs font-semibold text-primary" href="/app/care-plans">Care plans →</a>
                  </Accordion.Content>
                </Accordion.Item>
              </Accordion.Root>
            </Tabs.Content>
          </Tabs.Root>
          <button className="mt-3 w-full rounded-md border border-input py-1.5 text-xs font-semibold hover:bg-muted" onClick={() => { setError(""); setContactEditorOpen(true); }}>{linked?.contact ? "Edit contact" : "Save contact"}</button>
        </div>
      ) : (
        <p className="p-3 text-xs text-muted-foreground">Select a conversation to see patient context.</p>
      )}
    </aside>
  );
}
