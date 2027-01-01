"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, FileText, MoreHorizontal, UserRoundCheck } from "lucide-react";
import { ExceptionItem } from "@/app/app/action-centre/types";
import { AskCopilotButton } from "@/components/copilot/ask-copilot-button";
import { sanitizeSafeRoutePath, type AskCopilotPayload } from "@/lib/copilot/ask-copilot-event";

interface PriorityReviewQueueProps {
  exceptions: ExceptionItem[];
  currentUserId: string;
  working: string | null;
  notice: string;
  error: string;
  buttonBase: string;
  resolveDraft: (item: ExceptionItem, action: "approve"|"reject"|"edit") => void;
  coordinate: (item: ExceptionItem, action: "claim"|"review"|"release") => void;
  updateTask: (item: ExceptionItem, status: "in_progress"|"completed") => void;
  retry: (item: ExceptionItem) => void;
  resolveCarrierRecovery?: (item: ExceptionItem, action: "claim" | "resolve" | "retry") => void;
  resolveEmergencyRecipient?: (item: ExceptionItem) => void;
  resolveScheduleDisruption?: (item: ExceptionItem) => void;
}

/**
 * Builds a strictly Zero-PHI Ask Copilot payload for an Action Centre item.
 * Patient-bound rows NEVER include item.name, free-text clinical notes, or query strings.
 */
function buildSafeAskPayload(item: ExceptionItem): AskCopilotPayload {
  const safeHref = sanitizeSafeRoutePath(item.href);
  const base = {
    sourcePage: "/app/action-centre",
    alertCode: item.kind,
    destinationHref: safeHref || undefined,
  };

  if (item.kind === "agent_draft") {
    const rawHighlights = item.impact_summary?.highlights ?? [];
    const safeInfraLines = rawHighlights.filter(
      (line) =>
        /^(?:Wallet balance\s+₹[\d,.]+\s+is below alert threshold\s+₹[\d,.]+\.?|WhatsApp channel mode is '[a-z_ -]+'\s*\([^)]{1,40}\)\.?|Meta template\s+[^<>]{1,60}\s+is\s+(?:rejected|paused|pending|missing|unapproved)\.?)$/i.test(
          line.trim()
        )
    );
    if (safeInfraLines.length > 0) {
      return {
        ...base,
        title: "Admin Agent infrastructure alert",
        message: safeInfraLines.slice(0, 3).join(" "),
      };
    }
    return {
      ...base,
      title: "AI workflow draft awaiting approval",
      message:
        "An AI-generated draft is waiting for clinic review in Action Centre. Check live Action Centre summary and wallet balance to explain what it covers and what to do next.",
    };
  }
  if (item.kind === "booking_approval") {
    return {
      ...base,
      title: "Pending WhatsApp booking approval",
      message: "A patient booking request is waiting for clinic review and approval.",
    };
  }
  if (item.kind === "waitlist") {
    return {
      ...base,
      title: "Appointment waitlist request",
      message: "A waitlisted booking needs slot review or callback.",
    };
  }
  if (item.kind === "care_task") {
    return {
      ...base,
      title: "Patient follow-up care task",
      message: "A staff follow-up task is open in Action Centre and needs claiming or completion.",
    };
  }
  if (item.kind === "care_retry" || item.kind === "appointment_retry") {
    return {
      ...base,
      title: item.kind === "care_retry" ? "Failed care reminder delivery" : "Failed appointment reminder delivery",
      message: "An automated reminder failed to deliver and is ready for review and retry.",
    };
  }
  if (item.kind === "emergency_recipient") {
    return {
      ...base,
      title: "Emergency broadcast recipient failed",
      message: "One recipient did not receive an emergency notice and needs manual contact.",
    };
  }
  if (item.kind === "carrier_recovery") {
    return {
      ...base,
      title: "Carrier recovery task",
      message: "An outbound voice call failed at the carrier level and needs manual contact or retry.",
    };
  }
  if (item.kind === "schedule_disruption") {
    return {
      ...base,
      title: "Doctor schedule disruption",
      message: "A schedule block or emergency leave is active and affected patients may need notice.",
    };
  }
  return {
    ...base,
    title: "Blocked notification or system alert",
    message: "This Action Centre item is blocked from automatic sending and needs clinic review.",
  };
}

function DraftOverflowMenu({
  itemName,
  disabled,
  onReject,
}: {
  itemName: string;
  disabled: boolean;
  onReject: () => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rejectItemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    rejectItemRef.current?.focus();
    function onPointerDown(ev: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${itemName}`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1.5 min-w-[10rem] rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          <button
            ref={rejectItemRef}
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              setOpen(false);
              onReject();
            }}
            className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Reject &amp; Train
          </button>
        </div>
      )}
    </div>
  );
}

export function PriorityReviewQueue({
  exceptions, currentUserId, working, notice, error, buttonBase,
  resolveDraft, coordinate, updateTask, retry, resolveCarrierRecovery,
  resolveEmergencyRecipient, resolveScheduleDisruption
}: PriorityReviewQueueProps) {
  const [activeTab, setActiveTab] = useState<"all" | "draft" | "booking" | "task" | "system">("all");

  const tabCounts = useMemo(() => ({
    all: exceptions.length,
    draft: exceptions.filter(e => e.kind === "agent_draft").length,
    booking: exceptions.filter(e => e.kind === "booking_approval" || e.kind === "waitlist" || e.kind === "schedule_disruption").length,
    task: exceptions.filter(e => e.kind === "care_task").length,
    system: exceptions.filter(e => e.kind === "blocked" || e.kind === "carrier_recovery" || e.kind === "care_retry" || e.kind === "appointment_retry").length,
  }), [exceptions]);

  const filteredExceptions = useMemo(() => {
    if (activeTab === "all") return exceptions;
    if (activeTab === "draft") return exceptions.filter(e => e.kind === "agent_draft");
    if (activeTab === "booking") return exceptions.filter(e => e.kind === "booking_approval" || e.kind === "waitlist" || e.kind === "schedule_disruption");
    if (activeTab === "task") return exceptions.filter(e => e.kind === "care_task");
    if (activeTab === "system") return exceptions.filter(e => e.kind === "blocked" || e.kind === "carrier_recovery" || e.kind === "care_retry" || e.kind === "appointment_retry");
    return exceptions;
  }, [exceptions, activeTab]);

  return (
    <section id="priority-review-queue" className="sandbox-step-queue scroll-mt-6 rounded-xl border border-slate-200/80 bg-white shadow-2xs">
      {/* Header */}
      <header className="flex flex-col gap-2 rounded-t-xl border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">PRIORITIZED CLINIC QUEUE</span>
          <h2 className="or-type-section mt-2">Approvals, waitlists and exceptions</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 border border-rose-200/60">
            {exceptions.length} {exceptions.length === 1 ? "item" : "items"}
          </span>
        </div>
      </header>

      {/* Linear-Style Filter Tabs */}
      {exceptions.length > 0 && (
        <div role="group" aria-label="Filter queue by category" className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/50 px-4 py-2 text-xs">
          <button
            type="button"
            aria-pressed={activeTab === "all"}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
              activeTab === "all" ? "bg-white text-slate-900 shadow-2xs border border-slate-200" : "text-slate-600 hover:text-slate-900"
            }`}
            onClick={() => setActiveTab("all")}
          >
            All <span className="text-xs text-slate-600">({tabCounts.all})</span>
          </button>
          {tabCounts.draft > 0 && (
            <button
              type="button"
              aria-pressed={activeTab === "draft"}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                activeTab === "draft" ? "bg-white text-slate-900 shadow-2xs border border-slate-200" : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setActiveTab("draft")}
            >
              <FileText className="size-3 text-[#0F766E]" aria-hidden="true" />
              AI Drafts <span className="text-xs text-slate-600">({tabCounts.draft})</span>
            </button>
          )}
          {tabCounts.booking > 0 && (
            <button
              type="button"
              aria-pressed={activeTab === "booking"}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                activeTab === "booking" ? "bg-white text-slate-900 shadow-2xs border border-slate-200" : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setActiveTab("booking")}
            >
              Bookings &amp; Waitlist <span className="text-xs text-slate-600">({tabCounts.booking})</span>
            </button>
          )}
          {tabCounts.task > 0 && (
            <button
              type="button"
              aria-pressed={activeTab === "task"}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                activeTab === "task" ? "bg-white text-slate-900 shadow-2xs border border-slate-200" : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setActiveTab("task")}
            >
              Care Tasks <span className="text-xs text-slate-600">({tabCounts.task})</span>
            </button>
          )}
          {tabCounts.system > 0 && (
            <button
              type="button"
              aria-pressed={activeTab === "system"}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                activeTab === "system" ? "bg-white text-slate-900 shadow-2xs border border-slate-200" : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => setActiveTab("system")}
            >
              Launch &amp; Carrier <span className="text-xs text-slate-600">({tabCounts.system})</span>
            </button>
          )}
        </div>
      )}

      {notice && <p className="m-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs font-semibold text-emerald-800" role="status">{notice}</p>}
      {error && <p className="m-3 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-xs font-semibold text-rose-800" role="alert">{error}</p>}

      {exceptions.length === 0 ? (
        <div className="grid min-h-36 place-items-center p-6 text-center">
          <CheckCircle2 className="mb-1.5 text-emerald-600" size={24}/>
          <b className="text-sm font-bold text-slate-900">No cases need manual review</b>
          <span className="mt-0.5 text-xs font-medium text-slate-500">Routine actions can continue without clinic administration.</span>
        </div>
      ) : filteredExceptions.length === 0 ? (
        <div className="p-6 text-center text-xs font-medium text-slate-500">
          No items match this category filter.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredExceptions.slice(0, 30).map((item, rowIndex) => {
            const claimedByYou = item.assignment?.assigned_to === currentUserId;
            const claimedByOther = !!item.assignment?.assigned_to && !claimedByYou;
            const askPayload = buildSafeAskPayload(item);
            const isLastRow = rowIndex === Math.min(filteredExceptions.length, 30) - 1;
            return (
              <article
                className={`group flex flex-col gap-3 px-4 py-3 transition hover:bg-slate-50/60 sm:flex-row sm:items-start ${isLastRow ? "rounded-b-xl" : ""}`}
                key={`${item.type}-${item.id}`}
              >
                {/* Priority Badge */}
                <span className={`inline-flex shrink-0 items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold border ${
                  item.priority === "urgent" ? "bg-rose-50 text-rose-700 border-rose-200/60" : "bg-amber-50 text-amber-700 border-amber-200/60"
                }`}>
                  {item.priority === "urgent" ? "Urgent" : "Review"}
                </span>

                {/* Details */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-xs font-bold text-slate-900">{item.name}</b>
                    {item.type && !item.type.toLowerCase().includes(item.name.toLowerCase()) && (
                      <span className="text-xs font-medium text-slate-600">· {item.type}</span>
                    )}
                  </div>
                  <span className="mt-0.5 block whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-700">{item.detail}</span>
                  {item.kind === "agent_draft" && item.impact_summary && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {typeof item.impact_summary.count === "number" && (
                        <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-bold text-[#2E37A4]">
                          {item.impact_summary.count} affected
                        </span>
                      )}
                      {typeof item.impact_summary.revenueAtRiskInr === "number" && item.impact_summary.revenueAtRiskInr > 0 && (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                          ₹{item.impact_summary.revenueAtRiskInr.toLocaleString("en-IN")} at risk
                        </span>
                      )}
                      {item.impact_summary.templateName && (
                        <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-[#0F766E]">
                          Template: {item.impact_summary.templateName}
                        </span>
                      )}
                      {(item.impact_summary.highlights ?? []).slice(0, 3).map((hl) => (
                        <span key={hl} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                          {hl}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium border ${
                      claimedByYou
                        ? "bg-teal-50 text-teal-700 border-teal-200/60"
                        : claimedByOther
                        ? "bg-slate-100 text-slate-600 border-slate-200/60"
                        : "bg-slate-50 text-slate-500 border-slate-200/60"
                    }`}>
                      <UserRoundCheck size={12}/>
                      {item.kind === "agent_draft" ? "AI Generated Draft" : claimedByYou ? "Owned by you" : claimedByOther ? "Owned by another administrator" : "Unassigned"}
                      {item.assignment?.status === "reviewed" ? " · review recorded" : ""}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div role="group" aria-label={`Actions for ${item.name}`} className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0">
                  {item.kind === "agent_draft" ? (
                    <>
                      <button className={`${buttonBase} bg-[#2E37A4] text-white hover:bg-[#232a82]`} type="button" onClick={() => resolveDraft(item,"approve")} disabled={working === item.id}>
                        {working === item.id ? "Approving…" : "Approve"}
                      </button>
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                      <button className={`sandbox-step-discuss ${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => resolveDraft(item,"edit")} disabled={working === item.id}>
                        Discuss / Refine
                      </button>
                      <DraftOverflowMenu
                        itemName={item.name}
                        disabled={working === item.id}
                        onReject={() => resolveDraft(item, "reject")}
                      />
                    </>
                  ) : item.kind === "care_task" ? (
                    <>
                      {!claimedByYou && !claimedByOther && (
                        <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => coordinate(item,"claim")} disabled={working === item.id}>
                          {working === item.id ? "Claiming…" : "Claim follow-up"}
                        </button>
                      )}
                      {claimedByYou && item.status === "open" && (
                        <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => updateTask(item,"in_progress")} disabled={working === item.id}>
                          Start follow-up
                        </button>
                      )}
                      {claimedByYou&&<button className={`${buttonBase} bg-[#2E37A4] text-white hover:bg-[#232a82]`} type="button" onClick={() => updateTask(item,"completed")} disabled={working === item.id}>
                          {working === item.id ? "Saving…" : "Complete"}
                        </button>}
                      {claimedByYou && (
                        <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => coordinate(item,"release")} disabled={working === item.id}>
                          Release
                        </button>
                      )}
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                      <Link className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} href={item.href}>
                        Open <ArrowUpRight size={13} aria-hidden="true"/>
                      </Link>
                    </>
                  ) : item.kind === "carrier_recovery" ? (
                    <>
                      {!claimedByYou && !claimedByOther && (
                        <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => resolveCarrierRecovery?.(item, "claim")} disabled={working === item.id}>
                          {working === item.id ? "Claiming…" : "Claim recovery task"}
                        </button>
                      )}
                      {claimedByYou && (
                        <>
                          <button className={`${buttonBase} bg-[#2E37A4] text-white hover:bg-[#232a82]`} type="button" onClick={() => resolveCarrierRecovery?.(item, "resolve")} disabled={working === item.id}>
                            {working === item.id ? "Saving…" : "Mark contacted & resolve"}
                          </button>
                          <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => resolveCarrierRecovery?.(item, "retry")} disabled={working === item.id}>
                            Queue retry
                          </button>
                          <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => coordinate(item, "release")} disabled={working === item.id}>
                            Release
                          </button>
                        </>
                      )}
                      {claimedByOther && (
                        <span className="self-center text-xs italic text-slate-600">Claimed by colleague</span>
                      )}
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                    </>
                  ) : item.kind === "care_retry" || item.kind === "appointment_retry" ? (
                    <>
                      <button className={`${buttonBase} bg-[#2E37A4] text-white hover:bg-[#232a82]`} type="button" onClick={() => retry(item)} disabled={working === item.id}>
                        {working === item.id ? "Releasing…" : "Review & retry"}
                      </button>
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                    </>
                  ) : item.kind === "emergency_recipient" ? (
                    <>
                      <button
                        className={`${buttonBase} bg-[#2E37A4] text-white hover:bg-[#232a82] font-bold`}
                        type="button"
                        onClick={() => resolveEmergencyRecipient?.(item)}
                        disabled={working === item.id}
                      >
                        {working === item.id ? "Resolving…" : "Mark contacted & resolve"}
                      </button>
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                      <Link className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} href="/app/campaigns">
                        Campaigns <ArrowUpRight size={13} aria-hidden="true"/>
                      </Link>
                    </>
                  ) : item.kind === "schedule_disruption" ? (
                    <>
                      <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => coordinate(item,item.assignment?.assigned_to === currentUserId ? "review" : "claim")} disabled={working === item.id}>
                        {item.assignment?.assigned_to === currentUserId ? "Mark reviewed" : "Claim"}
                      </button>
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                      <Link className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} href={item.href}>
                        Broadcast notice
                      </Link>
                      <button
                        className={`${buttonBase} border border-slate-200 bg-white text-rose-700 hover:bg-rose-50`}
                        type="button"
                        onClick={() => resolveScheduleDisruption?.(item)}
                        disabled={working === item.id}
                      >
                        {working === item.id ? "Clearing…" : "Clear disruption"}
                      </button>
                      <Link className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} href="/app/appointments">
                        Appointments <ArrowUpRight size={13} aria-hidden="true"/>
                      </Link>
                    </>
                  ) : item.id === "clinic-pilot-control" ? (
                    <>
                      <Link className={`${buttonBase} bg-[#2E37A4] text-white hover:bg-[#232a82] font-bold`} href="/app/readiness#pilot-control">
                        Record Pilot GO Decision
                      </Link>
                      <AskCopilotButton payload={askPayload} />
                    </>
                  ) : (
                    <>
                      <button className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} type="button" onClick={() => coordinate(item,item.assignment?.assigned_to === currentUserId ? "review" : "claim")} disabled={working === item.id || item.kind === "blocked"}>
                        {item.assignment?.assigned_to === currentUserId ? "Mark reviewed" : "Claim"}
                      </button>
                      <AskCopilotButton payload={askPayload} disabled={working === item.id} />
                      <Link className={`${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`} href={item.href}>
                        Open <ArrowUpRight size={13} aria-hidden="true"/>
                      </Link>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
