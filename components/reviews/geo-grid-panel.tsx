"use client";

import { useCallback, useEffect, useState } from "react";
import { Compass, Loader2, MapPin, Play, Radar } from "lucide-react";

interface GeoGridPoint {
  row: number;
  col: number;
  lat: number;
  lng: number;
  rank: number | null;
  topCompetitor: string | null;
  topCompetitorRating: number | null;
}

interface GeoGridScan {
  id: string;
  location_id: string;
  keyword: string;
  grid_size: 3 | 5 | 7;
  radius_km: number;
  center_lat: number;
  center_lng: number;
  business_name: string;
  avg_rank: number | null;
  top3_share: number;
  solv_score: number;
  source: "dataforseo" | "simulation";
  points: GeoGridPoint[];
  created_at: string;
}

interface Props {
  locationId: string;
  locationName?: string;
}

function getRankBadgeClass(rank: number | null): string {
  if (rank === null) return "bg-rose-100 text-rose-800 border-rose-200";
  if (rank <= 3) return "bg-emerald-500 text-white border-emerald-600 shadow-sm";
  if (rank <= 10) return "bg-amber-400 text-slate-950 border-amber-500";
  return "bg-orange-400 text-white border-orange-500";
}

export function GeoGridPanel({ locationId, locationName }: Props) {
  const [scans, setScans] = useState<GeoGridScan[]>([]);
  const [activeScan, setActiveScan] = useState<GeoGridScan | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<GeoGridPoint | null>(null);
  const [configured, setConfigured] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const [keyword, setKeyword] = useState(() =>
    locationName ? `${locationName} near me` : "clinic near me"
  );
  const [gridSize, setGridSize] = useState<3 | 5 | 7>(3);
  const [radiusKm, setRadiusKm] = useState<number>(2);
  const [centerLat, setCenterLat] = useState<string>("");
  const [centerLng, setCenterLng] = useState<string>("");

  const loadScans = useCallback(async () => {
    if (!locationId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/reviews/geo-grid?locationId=${encodeURIComponent(locationId)}`);
      if (!res.ok) return;
      const json = (await res.json()) as {
        dataforseoConfigured: boolean;
        scans: GeoGridScan[];
      };
      setConfigured(json.dataforseoConfigured);
      setScans(json.scans || []);
      if (json.scans?.length > 0) {
        setActiveScan(json.scans[0]);
        setSelectedPoint(json.scans[0].points?.[Math.floor((json.scans[0].points?.length || 1) / 2)] || null);
      }
    } finally {
      setLoading(false);
    }
  }, [locationId]);

  useEffect(() => {
    const id = window.setTimeout(() => void loadScans(), 0);
    return () => window.clearTimeout(id);
  }, [loadScans]);

  function useBrowserGps() {
    if (!navigator.geolocation) {
      setError("Browser geolocation is not supported.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenterLat(pos.coords.latitude.toFixed(6));
        setCenterLng(pos.coords.longitude.toFixed(6));
        setError("");
      },
      () => {
        setError("Location permission denied. Enter latitude/longitude manually.");
      }
    );
  }

  async function handleRunScan(e: React.FormEvent) {
    e.preventDefault();
    if (!locationId) {
      setError("Select a business location above first.");
      return;
    }
    if (!centerLat.trim() || !centerLng.trim() || Number.isNaN(Number(centerLat)) || Number.isNaN(Number(centerLng))) {
      setError("Click the GPS compass button or enter valid branch latitude and longitude first.");
      return;
    }
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/reviews/geo-grid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationId,
          keyword,
          gridSize,
          radiusKm,
          centerLat: Number(centerLat),
          centerLng: Number(centerLng),
        }),
      });
      const json = (await res.json()) as { scan?: GeoGridScan; error?: string };
      if (!res.ok || !json.scan) {
        setError(json.error || "Failed to run geo-grid scan.");
        return;
      }
      setScans((prev) => [json.scan!, ...prev]);
      setActiveScan(json.scan);
      setSelectedPoint(json.scan.points?.[Math.floor((json.scan.points?.length || 1) / 2)] || null);
    } catch {
      setError("Network error while running geo-grid scan.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="h-5 w-5 text-teal-600" />
            <h2 className="text-lg font-semibold text-slate-900">
              Google Maps Geo-Grid Rank Tracker
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                configured
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-800 border border-amber-200"
              }`}
            >
              {configured ? "DataForSEO Live" : "Preview Mode (Add DATAFORSEO_LOGIN/PASSWORD)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Track where {locationName || "your clinic"} ranks on Google Maps across a neighborhood grid, with no Google GBP API wait required.
          </p>
        </div>
      </div>

      <form onSubmit={handleRunScan} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-6">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Search Keyword
          </label>
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. multi-specialty clinic near me"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Grid Size
          </label>
          <select
            value={gridSize}
            onChange={(e) => setGridSize(Number(e.target.value) as 3 | 5 | 7)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
          >
            <option value={3}>3 × 3 (9 pins)</option>
            <option value={5}>5 × 5 (25 pins)</option>
            <option value={7}>7 × 7 (49 pins)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Radius
          </label>
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
          >
            <option value={1}>1 km</option>
            <option value={2}>2 km</option>
            <option value={5}>5 km</option>
            <option value={10}>10 km</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Center Lat / Lng
          </label>
          <div className="mt-1 flex gap-1.5">
            <input
              type="text"
              value={centerLat}
              onChange={(e) => setCenterLat(e.target.value)}
              placeholder="Lat"
              className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
              required
            />
            <input
              type="text"
              value={centerLng}
              onChange={(e) => setCenterLng(e.target.value)}
              placeholder="Lng"
              className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
              required
            />
          </div>
        </div>

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={useBrowserGps}
            title="Use current browser GPS"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Compass className="h-4 w-4" />
          </button>
          <button
            type="submit"
            disabled={running}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{running ? "Scanning..." : "Run Scan"}</span>
          </button>
        </div>
      </form>

      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading geo-grid history...
        </div>
      ) : activeScan ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center gap-4 text-xs">
              <div className="rounded-lg bg-slate-50 px-3 py-1.5 border border-slate-200">
                <span className="text-slate-500">Avg Rank:</span>{" "}
                <strong className="text-slate-900">{activeScan.avg_rank ?? "—"}</strong>
              </div>
              <div className="rounded-lg bg-emerald-50 px-3 py-1.5 border border-emerald-200">
                <span className="text-emerald-700">Top-3 Share:</span>{" "}
                <strong className="text-emerald-900">{activeScan.top3_share}%</strong>
              </div>
              <div className="rounded-lg bg-teal-50 px-3 py-1.5 border border-teal-200">
                <span className="text-teal-700">SoLV Score:</span>{" "}
                <strong className="text-teal-900">{activeScan.solv_score}%</strong>
              </div>
            </div>

            <div
              className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4"
              style={{
                gridTemplateColumns: `repeat(${activeScan.grid_size}, minmax(0, 1fr))`,
              }}
            >
              {activeScan.points.map((pt) => {
                const isSelected =
                  selectedPoint?.row === pt.row && selectedPoint?.col === pt.col;
                return (
                  <button
                    key={`${pt.row}-${pt.col}`}
                    type="button"
                    onClick={() => setSelectedPoint(pt)}
                    className={`flex h-11 items-center justify-center rounded-lg border text-sm font-bold transition ${getRankBadgeClass(
                      pt.rank
                    )} ${isSelected ? "ring-2 ring-slate-900 ring-offset-1" : ""}`}
                    title={`(${pt.lat}, ${pt.lng}) · Rank ${pt.rank ?? "20+"}`}
                  >
                    {pt.rank ?? "20+"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-teal-600" />
                <span>Selected Grid Pin</span>
              </div>
              {selectedPoint ? (
                <div className="mt-2 space-y-1.5 text-sm">
                  <p className="text-slate-700">
                    Rank:{" "}
                    <strong className="text-slate-900">
                      {selectedPoint.rank ? `#${selectedPoint.rank}` : "Not in Top 20"}
                    </strong>
                  </p>
                  <p className="text-xs text-slate-500">
                    GPS: {selectedPoint.lat}, {selectedPoint.lng}
                  </p>
                  <p className="text-xs text-slate-600">
                    #1 Local Competitor:{" "}
                    <strong className="text-slate-900">
                      {selectedPoint.topCompetitor || "N/A"}
                    </strong>
                    {selectedPoint.topCompetitorRating
                      ? ` (${selectedPoint.topCompetitorRating}★)`
                      : ""}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Click any pin to inspect competitor details.</p>
              )}
            </div>

            {scans.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Recent Scans
                </p>
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {scans.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setActiveScan(s);
                        setSelectedPoint(s.points?.[0] || null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                        activeScan.id === s.id
                          ? "border-teal-500 bg-teal-50 text-teal-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate font-medium">
                        {s.keyword} ({s.grid_size}×{s.grid_size})
                      </span>
                      <span className="ml-2 shrink-0 text-xs text-slate-500">
                        Avg #{s.avg_rank ?? "—"} · {s.top3_share}% Top-3
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-5 text-xs text-slate-500">
          No geo-grid scans yet for this location. Enter a target keyword and click <strong>Run Scan</strong>.
        </p>
      )}
    </div>
  );
}
