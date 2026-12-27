"use client";

import { useEffect, useState } from "react";
import { Check, Plus, Search, Sparkles } from "lucide-react";
import {
  CORE_INDIAN_OPD_MEDICINES,
  loadFrequentMedicines,
  type RecentMedicineMemory,
} from "@/lib/rx/indian-rx-helpers";

const resultCache = new Map<string, { entries: CatalogueEntry[]; savedAt: number }>();
const shardCache = new Map<string, RawShardTuple[]>();
let genericsCache: RawGenericTuple[] | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

type RawShardTuple = [string, string, string, string]; // [name, salt, form, mfg]
type RawGenericTuple = [string, string, string]; // [genericKey, fullSalt, sampleBrands]

export type MedicineCatalogueSelection = {
  id: number;
  sourceIdentifier: string;
  entryType: "brand" | "generic";
  displayName: string;
  genericName: string | null;
  supplierName: string | null;
  doseFormName: string | null;
  routeNames: string[];
  recentDefaults?: {
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  };
};

type CatalogueEntry = {
  id: number;
  source_identifier: string;
  entry_type: "brand" | "generic";
  display_name: string;
  generic_name: string | null;
  supplier_name: string | null;
  dose_form_name: string | null;
  route_names: string[];
  isRecent?: boolean;
  isClinicSaved?: boolean;
  recentDefaults?: {
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  };
};

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function buildLocalMatches(query: string, recentList: RecentMedicineMemory[]): CatalogueEntry[] {
  const q = query.trim().toLowerCase();
  const qNorm = norm(q);
  if (q.length < 2) return [];
  const pfx = qNorm.slice(0, 2) || "_";
  const prefixMatches: CatalogueEntry[] = [];
  const subMatches: CatalogueEntry[] = [];
  const seen = new Set<string>();

  const matchesText = (name: string, salt?: string | null) => {
    const nameL = name.toLowerCase();
    const saltL = (salt || "").toLowerCase();
    if (nameL.includes(q) || saltL.includes(q)) return true;
    if (qNorm.length >= 2) {
      return norm(nameL).includes(qNorm) || norm(saltL).includes(qNorm);
    }
    return false;
  };

  const startsPrefix = (name: string) =>
    name.toLowerCase().startsWith(q) || (qNorm.length >= 2 && norm(name).startsWith(qNorm));

  const pushEntry = (entry: CatalogueEntry, isPrefix: boolean) => {
    const key = entry.display_name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    if (isPrefix) prefixMatches.push(entry);
    else subMatches.push(entry);
  };

  // 1. Doctor's own recent / frequent Rx memory (0ms)
  for (let i = 0; i < recentList.length; i++) {
    const r = recentList[i];
    if (matchesText(r.medicineName, r.genericName)) {
      pushEntry(
        {
          id: -(1000 + i),
          source_identifier: `recent:${r.medicineName}`,
          entry_type: "brand",
          display_name: r.medicineName,
          generic_name: r.genericName,
          supplier_name: `${r.frequency} · ${r.duration} · ${r.instructions}`.replace(/\s·\s$/, ""),
          dose_form_name: "Recent Rx",
          route_names: [],
          isRecent: true,
          recentDefaults: {
            dosage: r.dosage,
            frequency: r.frequency,
            duration: r.duration,
            instructions: r.instructions,
          },
        },
        startsPrefix(r.medicineName),
      );
    }
  }

  // 2. Bundled everyday Indian OPD & OTC essentials (0ms)
  for (let i = 0; i < CORE_INDIAN_OPD_MEDICINES.length; i++) {
    const m = CORE_INDIAN_OPD_MEDICINES[i];
    if (matchesText(m.displayName, m.genericName)) {
      pushEntry(
        {
          id: -(2000 + i),
          source_identifier: `core:${m.displayName}`,
          entry_type: "brand",
          display_name: m.displayName,
          generic_name: m.genericName,
          supplier_name: m.supplierName,
          dose_form_name: m.doseFormName,
          route_names: [],
        },
        startsPrefix(m.displayName),
      );
    }
  }

  // 3. Cached 246k+ CDN shard for this 2-letter prefix (<2ms)
  const shardRows = shardCache.get(pfx);
  if (shardRows) {
    for (let i = 0; i < shardRows.length; i++) {
      const [name, salt, form, mfg] = shardRows[i];
      if (matchesText(name, salt)) {
        pushEntry(
          {
            id: -(10000 + i),
            source_identifier: `in_cdn:${pfx}:${i}`,
            entry_type: "brand",
            display_name: name,
            generic_name: salt || null,
            supplier_name: mfg || null,
            dose_form_name: form || null,
            route_names: [],
          },
          startsPrefix(name),
        );
      }
      if (prefixMatches.length >= 16) break;
    }
  }

  // 4. Cached generic salt index
  if (genericsCache) {
    for (let i = 0; i < genericsCache.length; i++) {
      const [genKey, fullSalt, sampleBrands] = genericsCache[i];
      if (matchesText(genKey, fullSalt)) {
        pushEntry(
          {
            id: -(500000 + i),
            source_identifier: `in_gen:${genKey}`,
            entry_type: "generic",
            display_name: fullSalt || genKey,
            generic_name: sampleBrands ? `e.g. ${sampleBrands}` : null,
            supplier_name: "Generic composition",
            dose_form_name: null,
            route_names: [],
          },
          startsPrefix(genKey),
        );
      }
      if (prefixMatches.length + subMatches.length >= 20) break;
    }
  }

  return [...prefixMatches, ...subMatches].slice(0, 14);
}

export function MedicineLookup({
  value,
  selection,
  onChange,
}: {
  value: string;
  selection: MedicineCatalogueSelection | null;
  onChange: (value: string, selection: MedicineCatalogueSelection | null) => void;
}) {
  const [entries, setEntries] = useState<CatalogueEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (selection || value.trim().length < 2) {
      const timer = window.setTimeout(() => setLoading(false), 0);
      return () => window.clearTimeout(timer);
    }

    const query = value.trim().replace(/\s+/g, " ").toLowerCase();
    const cached = resultCache.get(query);
    if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
      const timer = window.setTimeout(() => {
        setEntries(cached.entries);
        setOpen(true);
        setLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const recentList = loadFrequentMedicines();
    const immediate = buildLocalMatches(query, recentList);
    if (immediate.length > 0) {
      queueMicrotask(() => {
        setEntries(immediate);
        setOpen(true);
      });
    }

    const controller = new AbortController();
    const pfx = query.replace(/[^a-z0-9]/g, "").slice(0, 2) || "_";

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const fetches: Promise<void>[] = [];
        if (!shardCache.has(pfx)) {
          fetches.push(
            fetch(`/data/meds/${encodeURIComponent(pfx)}.json`, {
              signal: controller.signal,
              cache: "force-cache",
            })
              .then(async (r) => {
                if (r.ok) {
                  const arr = (await r.json()) as RawShardTuple[];
                  if (Array.isArray(arr)) shardCache.set(pfx, arr);
                } else {
                  shardCache.set(pfx, []);
                }
              })
              .catch(() => {}),
          );
        }
        if (genericsCache === null) {
          fetches.push(
            fetch("/data/meds/_generics.json", {
              signal: controller.signal,
              cache: "force-cache",
            })
              .then(async (r) => {
                if (r.ok) {
                  const arr = (await r.json()) as RawGenericTuple[];
                  if (Array.isArray(arr)) genericsCache = arr;
                }
              })
              .catch(() => {}),
          );
        }

        if (fetches.length > 0) {
          await Promise.all(fetches);
        }

        let nextEntries = buildLocalMatches(query, recentList);

        // Blend clinic saved formulary & Supabase matches if few local prefix hits exist
        if (nextEntries.length < 4 && !controller.signal.aborted) {
          const response = await fetch(`/api/medicine-catalog?q=${encodeURIComponent(query)}`, {
            signal: controller.signal,
          }).catch(() => null);
          if (response?.ok) {
            const result = (await response.json()) as { entries?: CatalogueEntry[] };
            const seen = new Set(nextEntries.map((e) => e.display_name.toLowerCase()));
            const extra = (result.entries ?? [])
              .filter((e) => !seen.has(e.display_name.toLowerCase()))
              .map((e) => ({
                ...e,
                isClinicSaved: e.source_identifier?.startsWith("clinic_saved:"),
              }));
            nextEntries = [...extra, ...nextEntries].slice(0, 14);
          }
        }

        if (!controller.signal.aborted) {
          resultCache.set(query, { entries: nextEntries, savedAt: Date.now() });
          if (resultCache.size > 60) {
            resultCache.delete(resultCache.keys().next().value as string);
          }
          setEntries(nextEntries);
          setOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [selection, value]);

  const select = (entry: CatalogueEntry) => {
    onChange(entry.display_name, {
      id: entry.id,
      sourceIdentifier: entry.source_identifier,
      entryType: entry.entry_type,
      displayName: entry.display_name,
      genericName: entry.generic_name,
      supplierName: entry.supplier_name,
      doseFormName: entry.dose_form_name,
      routeNames: entry.route_names,
      recentDefaults: entry.recentDefaults,
    });
    setOpen(false);
  };

  return (
    <div className="relative w-full">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          aria-label="Medicine name"
          placeholder="Search 2.4L+ Indian brands, OTC or salt (e.g. Dolo, Pegclear, Augmentin)..."
          value={value}
          onChange={(event) => {
            setEntries([]);
            setOpen(false);
            onChange(event.target.value, null);
          }}
          onFocus={() => (entries.length > 0 || value.trim().length >= 2) && setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 160);
          }}
          autoComplete="off"
          required
          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs transition focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
        />
      </div>

      {selection ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200/80 bg-teal-50/70 px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#2E37A4] px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
              <Check className="size-3" />
              {selection.entryType === "generic" ? "Generic" : "Verified"}
            </span>
            <span className="truncate font-medium text-slate-700">
              {[selection.genericName, selection.supplierName, selection.doseFormName]
                .filter(Boolean)
                .join(" · ") || "Verified catalogue entry"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChange(value, null)}
            className="shrink-0 text-xs font-bold text-[#2E37A4] hover:text-[#065f8c] cursor-pointer"
          >
            Change
          </button>
        </div>
      ) : (
        value.trim().length >= 2 && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Sparkles className="size-3 text-[#2E37A4]" />
            <span>
              {loading
                ? "Searching 2.4L+ Indian index & clinic formulary…"
                : "Select a match below, or keep your typed name as a custom entry."}
            </span>
          </div>
        )
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Verified medicine matches"
          className="absolute left-0 right-0 top-[44px] z-50 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl ring-1 ring-slate-900/5"
        >
          {entries.length === 0 ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(value.trim(), null);
                setOpen(false);
              }}
              className="flex w-full items-start gap-2.5 rounded-xl bg-teal-50/70 p-2.5 text-left transition hover:bg-teal-100/70 cursor-pointer"
            >
              <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                <Plus className="size-3" /> Manual
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">Use &ldquo;{value.trim()}&rdquo;</div>
                <div className="text-xs text-slate-600">
                  Not in catalog — saves automatically to your clinic&apos;s Rx history
                </div>
              </div>
            </button>
          ) : (
            <div className="space-y-0.5">
              {entries.map((entry) => (
                <button
                  type="button"
                  key={entry.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => select(entry)}
                  className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50 cursor-pointer"
                >
                  <span
                    className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      entry.isRecent
                        ? "bg-amber-100 text-amber-800"
                        : entry.isClinicSaved
                          ? "bg-emerald-100 text-emerald-800"
                          : entry.entry_type === "generic"
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-sky-100 text-[#2E37A4]"
                    }`}
                  >
                    {entry.isRecent
                      ? "Recent"
                      : entry.isClinicSaved
                        ? "Clinic"
                        : entry.entry_type}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {entry.display_name}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {[entry.generic_name, entry.supplier_name, entry.dose_form_name]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                </button>
              ))}
              {value.trim().length >= 2 &&
                !entries.some((e) => e.display_name.toLowerCase() === value.trim().toLowerCase()) && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onChange(value.trim(), null);
                      setOpen(false);
                    }}
                    className="mt-1 flex w-full items-start gap-2.5 rounded-xl border-t border-slate-100 bg-slate-50/70 px-2.5 py-2 text-left transition hover:bg-slate-100 cursor-pointer"
                  >
                    <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                      <Plus className="size-3" /> Manual
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        Keep &ldquo;{value.trim()}&rdquo; as custom entry
                      </div>
                      <div className="text-xs text-slate-500">
                        Use your exact typed name and remember it for future visits
                      </div>
                    </div>
                  </button>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
