"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { ShieldCheck, X } from "lucide-react";
import {
  behaviorBadgeLabel,
  filterCatalogActionsForRole,
  type CopilotCatalogAction,
} from "@/lib/copilot/actions-catalog";

interface ActionsCatalogModalProps {
  open: boolean;
  onClose: () => void;
  role: string;
  isVisitingDoctorOnly?: boolean;
  canOpenInlineGoals: boolean;
  copilotAllowed: boolean;
  onSelectAction: (action: CopilotCatalogAction) => void;
}

export function ActionsCatalogModal({
  open,
  onClose,
  role,
  isVisitingDoctorOnly = false,
  canOpenInlineGoals,
  copilotAllowed,
  onSelectAction,
}: ActionsCatalogModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        onClose();
        return;
      }
      if (ev.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openerRef.current?.focus();
    };
  }, [open, onClose]);

  const actions = useMemo(
    () => filterCatalogActionsForRole({ role, isVisitingDoctorOnly }),
    [role, isVisitingDoctorOnly]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, CopilotCatalogAction[]>();
    for (const item of actions) {
      const bucket = map.get(item.group) ?? [];
      bucket.push(item);
      map.set(item.group, bucket);
    }
    return Array.from(map.entries());
  }, [actions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[#0F766E]" aria-hidden="true" />
              <h2 id={titleId} className="text-sm font-bold text-slate-900">
                Available Automations ({actions.length})
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Every action requires preview before sending or changing records. Draft, handoff, and link items never send automatically.
            </p>
            {!copilotAllowed && (
              <p className="mt-1 text-xs font-medium text-slate-500">
                Live AI previews unlock on Voice Starter and Pro Growth Suite.
              </p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close automations catalog"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/25 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="overflow-y-auto px-5 py-4 pb-8 space-y-5">
          {grouped.map(([groupName, items]) => (
            <section key={groupName} className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {groupName}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {items.map((action) => {
                  const canTrigger =
                    action.behavior !== "unavailable" &&
                    ((Boolean(action.inlineGoalTab) && canOpenInlineGoals) || copilotAllowed);
                  const badge = behaviorBadgeLabel(action.behavior);
                  return (
                    <article
                      key={action.toolName}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <b className="text-xs font-bold text-slate-900">{action.label}</b>
                          <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                            {badge}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {action.summary}
                        </p>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={!canTrigger}
                          onClick={() => onSelectAction(action)}
                          className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/25 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {action.behavior === "unavailable"
                            ? "Unavailable"
                            : action.inlineGoalTab && canOpenInlineGoals
                              ? "Open Preview"
                              : "Preview"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
