"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, FileText, Search, Trash2, X } from "lucide-react";
import { sanitizeMemoryHref } from "@/lib/copilot/memory-helpers";

interface MemoryItem {
  id: string;
  entityType: string;
  entityId: string;
  summaryText: string;
  sourceHref: string;
  createdAt: string;
  expiresAt: string;
}

interface UserPrefs {
  landingView: string;
  defaultLeaveChannel: string;
  weeklyDigestOptIn: boolean;
  monthlyDigestOptIn: boolean;
}

interface MemoryDrawerProps {
  open: boolean;
  isOwnerOrAdmin: boolean;
  onClose: () => void;
}

const ENTITY_LABELS: Record<string, string> = {
  patient: "Patient",
  doctor: "Doctor",
  appointment: "Visit",
  campaign: "Broadcast",
  ops_incident: "Alert",
};

function formatShortIst(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function MemoryDrawer({ open, isOwnerOrAdmin, onClose }: MemoryDrawerProps) {
  const [tab, setTab] = useState<"memory" | "reports">("memory");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [memoryMigrationReady, setMemoryMigrationReady] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<UserPrefs | null>(null);
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsMigrationReady, setPrefsMigrationReady] = useState(true);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmDeleteId(null);
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setConfirmDeleteId(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      const params = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
      fetch(`/api/copilot/memory${params}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
        .then((d) => {
          setMemoryMigrationReady(d?.migrationReady !== false);
          setItems(Array.isArray(d?.items) ? (d.items as MemoryItem[]) : []);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError("Could not load 90-day memory right now.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, query.trim() ? 200 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  useEffect(() => {
    if (!open || !isOwnerOrAdmin || tab !== "reports") return;
    const controller = new AbortController();
    setPrefsLoading(true);
    setPrefsError(null);
    setPrefsNotice(null);
    fetch("/api/copilot/preferences", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
      .then((d) => {
        setPrefsMigrationReady(d?.migrationReady !== false);
        setPrefs(d?.preferences ? (d.preferences as UserPrefs) : null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setPrefsError("Could not load digest preferences right now.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setPrefsLoading(false);
      });
    return () => controller.abort();
  }, [open, isOwnerOrAdmin, tab]);

  async function eraseItem(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/copilot/memory?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError("Could not erase memory item.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
    } catch {
      setError("Network error while erasing item.");
    } finally {
      setDeletingId(null);
    }
  }

  async function togglePref(field: "weeklyDigestOptIn" | "monthlyDigestOptIn", value: boolean) {
    setPrefsSaving(true);
    setPrefsNotice(null);
    setPrefsError(null);
    try {
      const res = await fetch("/api/copilot/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: value }),
      });
      const data = await res.json();
      if (!res.ok || !data?.preferences) {
        setPrefsError(data?.error || "Could not save preference.");
        return;
      }
      setPrefs(data.preferences as UserPrefs);
      setPrefsNotice("Preference saved.");
    } catch {
      setPrefsError("Network error while saving preference.");
    } finally {
      setPrefsSaving(false);
    }
  }

  if (!open) return null;

  const activeTab = isOwnerOrAdmin ? tab : "memory";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/30"
      role="dialog"
      aria-modal="true"
      aria-label="History and executive reports"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div role="tablist" aria-label="History and reports tabs" className="flex items-center gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "memory"}
              aria-controls="panel-memory"
              onClick={() => {
                setTab("memory");
                setError(null);
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                activeTab === "memory"
                  ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Clock className="size-3.5" aria-hidden="true" />
              90-Day Memory
            </button>
            {isOwnerOrAdmin && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "reports"}
                aria-controls="panel-reports"
                onClick={() => {
                  setTab("reports");
                  setConfirmDeleteId(null);
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                  activeTab === "reports"
                    ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <FileText className="size-3.5" aria-hidden="true" />
                Reports
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 pb-20">
          {activeTab === "memory" ? (
            <div id="panel-memory" role="tabpanel" className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden="true" />
                <input
                  type="text"
                  maxLength={80}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search past discussions (auto-expires after 90 days)"
                  aria-label="Search 90-day memory"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  {error}
                </p>
              )}

              {!memoryMigrationReady ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  90-day memory storage is not active yet. Apply the Slice 3 SQL migration to enable history recall.
                </div>
              ) : loading ? (
                <p role="status" aria-live="polite" className="text-xs text-slate-600">
                  Loading recent memory...
                </p>
              ) : items.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                  No matching 90-day discussions yet. Summaries expire automatically after 90 days.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {items.map((item) => (
                    <li key={item.id} className="space-y-1.5 px-3 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-5 items-center rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-700">
                          {ENTITY_LABELS[item.entityType] || item.entityType}
                        </span>
                        <span className="text-slate-500">{formatShortIst(item.createdAt)}</span>
                      </div>
                      <p className="text-slate-800 leading-relaxed">{item.summaryText}</p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <Link
                          href={sanitizeMemoryHref(item.sourceHref)}
                          onClick={onClose}
                          className="inline-flex h-8 items-center gap-1 font-semibold text-[#2E37A4] hover:underline"
                        >
                          Open thread <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </Link>
                        {isOwnerOrAdmin &&
                          (confirmDeleteId === item.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => void eraseItem(item.id)}
                                className="inline-flex h-8 items-center px-2 font-semibold text-rose-600 hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                {deletingId === item.id ? "Erasing..." : "Confirm erase"}
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex h-8 items-center px-2 text-slate-600 hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label="Erase memory item"
                              className="inline-flex h-8 items-center gap-1 px-2 text-slate-500 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                              Erase
                            </button>
                          ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : isOwnerOrAdmin ? (
            <div id="panel-reports" role="tabpanel" className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <b className="block text-sm font-bold text-slate-900">Executive Summary Reports</b>
                <p className="text-xs text-slate-600">
                  Zero-PHI print-to-PDF-ready HTML summaries covering bookings, revenue split, no-shows saved, and engagement.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href="/api/reports/monthly-summary?period=weekly&format=html&download=1"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="size-3.5 text-[#0F766E]" aria-hidden="true" />
                    Weekly HTML Report
                  </a>
                  <a
                    href="/api/reports/monthly-summary?period=monthly&format=html&download=1"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="size-3.5 text-[#2E37A4]" aria-hidden="true" />
                    Monthly HTML Report
                  </a>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div>
                  <b className="block text-sm font-bold text-slate-900">Opt-In Digest Schedule</b>
                  <p className="text-xs text-slate-600">
                    Reports stay strictly opt-in and only deliver to active owners and admins.
                  </p>
                </div>
                {prefsLoading && (
                  <p role="status" className="text-xs text-slate-600">
                    Loading preferences...
                  </p>
                )}
                {!prefsMigrationReady && (
                  <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Preferences storage is not active yet. Apply the Slice 3 SQL migration first.
                  </p>
                )}
                {prefsError && (
                  <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {prefsError}
                  </p>
                )}
                <label className="flex items-center justify-between gap-3 text-xs text-slate-800 cursor-pointer">
                  <span>Weekly Monday 09:00 IST digest</span>
                  <input
                    type="checkbox"
                    disabled={!prefs || !prefsMigrationReady || prefsSaving || prefsLoading}
                    checked={Boolean(prefs?.weeklyDigestOptIn)}
                    onChange={(e) => void togglePref("weeklyDigestOptIn", e.target.checked)}
                    className="h-4 w-4 accent-[#2E37A4]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-xs text-slate-800 cursor-pointer">
                  <span>Monthly Day-1 09:00 IST digest</span>
                  <input
                    type="checkbox"
                    disabled={!prefs || !prefsMigrationReady || prefsSaving || prefsLoading}
                    checked={Boolean(prefs?.monthlyDigestOptIn)}
                    onChange={(e) => void togglePref("monthlyDigestOptIn", e.target.checked)}
                    className="h-4 w-4 accent-[#2E37A4]"
                  />
                </label>
                {prefsNotice && (
                  <p role="status" className="text-xs font-semibold text-slate-700">
                    {prefsNotice}
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
