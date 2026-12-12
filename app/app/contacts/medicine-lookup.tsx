"use client";

import { useEffect, useState } from "react";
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
  recentDefaults?: {
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  };
};

function buildLocalMatches(query: string, recentList: RecentMedicineMemory[]): CatalogueEntry[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const pfx = q.replace(/[^a-z0-9]/g, "").slice(0, 2) || "_";
  const prefixMatches: CatalogueEntry[] = [];
  const subMatches: CatalogueEntry[] = [];
  const seen = new Set<string>();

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
    const nameL = r.medicineName.toLowerCase();
    const saltL = (r.genericName || "").toLowerCase();
    if (nameL.includes(q) || saltL.includes(q)) {
      pushEntry(
        {
          id: -(1000 + i),
          source_identifier: `recent:${r.medicineName}`,
          entry_type: "brand",
          display_name: r.medicineName,
          generic_name: r.genericName,
          supplier_name: `${r.frequency} · ${r.duration} · ${r.instructions}`.replace(/\s·\s$/,""),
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
        nameL.startsWith(q),
      );
    }
  }

  // 2. Bundled everyday Indian OPD essentials (0ms)
  for (let i = 0; i < CORE_INDIAN_OPD_MEDICINES.length; i++) {
    const m = CORE_INDIAN_OPD_MEDICINES[i];
    const nameL = m.displayName.toLowerCase();
    const saltL = (m.genericName || "").toLowerCase();
    if (nameL.includes(q) || saltL.includes(q)) {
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
        nameL.startsWith(q),
      );
    }
  }

  // 3. Cached 246k CDN shard for this 2-letter prefix (<2ms)
  const shardRows = shardCache.get(pfx);
  if (shardRows) {
    for (let i = 0; i < shardRows.length; i++) {
      const [name, salt, form, mfg] = shardRows[i];
      const nameL = name.toLowerCase();
      const saltL = (salt || "").toLowerCase();
      if (nameL.includes(q) || saltL.includes(q)) {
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
          nameL.startsWith(q),
        );
      }
      if (prefixMatches.length >= 16) break;
    }
  }

  // 4. Cached generic salt index (so searching "paracetamol" surfaces generic option too)
  if (genericsCache) {
    for (let i = 0; i < genericsCache.length; i++) {
      const [genKey, fullSalt, sampleBrands] = genericsCache[i];
      if (genKey.toLowerCase().includes(q) || fullSalt.toLowerCase().includes(q)) {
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
          genKey.toLowerCase().startsWith(q),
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
    // Instant 0ms local matches (Recent + Core OPD + already-cached shards)
    const immediate = buildLocalMatches(query, recentList);
    if (immediate.length > 0) {
      setEntries(immediate);
      setOpen(true);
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

        // Optional fallback to custom org Supabase catalogue only if CDN has 0 matches
        if (nextEntries.length === 0 && !controller.signal.aborted) {
          const response = await fetch(`/api/medicine-catalog?q=${encodeURIComponent(query)}`, {
            signal: controller.signal,
          }).catch(() => null);
          if (response?.ok) {
            const result = (await response.json()) as { entries?: CatalogueEntry[] };
            nextEntries = result.entries ?? [];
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
    <div className="medicine-lookup">
      <input
        aria-label="Medicine name"
        placeholder="Search 2.4L+ Indian brands or generic salt (e.g. Dolo, Augmentin)"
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
      />
      {selection ? (
        <div className="medicine-selection">
          <span>{selection.entryType}</span>
          <small>
            {[selection.genericName, selection.supplierName, selection.doseFormName]
              .filter(Boolean)
              .join(" · ") || "Verified catalogue entry"}
          </small>
          <button type="button" onClick={() => onChange(value, null)}>
            Change
          </button>
        </div>
      ) : (
        value.trim().length >= 2 && (
          <small className="medicine-manual-state">
            {loading ? "Loading instant Indian medicine index…" : "Choose a match, or keep this as manual entry."}
          </small>
        )
      )}
      {open && (
        <div className="medicine-results" role="listbox" aria-label="Verified medicine matches">
          {entries.length === 0 ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(value.trim(), null);
                setOpen(false);
              }}
            >
              <span className="medicine-type">manual</span>
              <b>Use &ldquo;{value.trim()}&rdquo;</b>
              <small>Not in catalog — keep as custom manual medicine entry</small>
            </button>
          ) : (
            <>
              {entries.map((entry) => (
                <button
                  type="button"
                  key={entry.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => select(entry)}
                >
                  <span className={`medicine-type ${entry.isRecent ? "generic" : entry.entry_type}`}>
                    {entry.isRecent ? "recent" : entry.entry_type}
                  </span>
                  <b>{entry.display_name}</b>
                  <small>
                    {[entry.generic_name, entry.supplier_name, entry.dose_form_name]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </button>
              ))}
              {value.trim().length >= 2 && !entries.some((e) => e.display_name.toLowerCase() === value.trim().toLowerCase()) && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(value.trim(), null);
                    setOpen(false);
                  }}
                >
                  <span className="medicine-type">manual</span>
                  <b>Keep &ldquo;{value.trim()}&rdquo; as manual entry</b>
                  <small>Use your exact typed name</small>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
