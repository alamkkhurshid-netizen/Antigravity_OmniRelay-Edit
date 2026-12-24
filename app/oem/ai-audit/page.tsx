"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Globe, Loader2, Sparkles } from "lucide-react";

interface ProspectAuditRow {
  id: string;
  share_code: string;
  clinic_name: string;
  city: string;
  locality: string | null;
  specialty: string;
  overall_mention_rate: number;
  gemini_score: number | null;
  openai_score: number | null;
  perplexity_score: number | null;
  readiness_score: number;
  summary_text: string | null;
  created_at: string;
}

export default function OemAiAuditPage() {
  const [audits, setAudits] = useState<ProspectAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [latestUrl, setLatestUrl] = useState("");

  const [clinicName, setClinicName] = useState("");
  const [city, setCity] = useState("Kolkata");
  const [locality, setLocality] = useState("");
  const [specialty, setSpecialty] = useState("IVF & Fertility Centre");
  const [competitors, setCompetitors] = useState("");
  const [phone, setPhone] = useState("");
  const [languageFocus, setLanguageFocus] = useState("en");

  const loadAudits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/oem/ai-audit", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setAudits(Array.isArray(json.audits) ? json.audits : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAudits();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAudits]);

  async function handleRunAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!clinicName.trim() || !city.trim() || !specialty.trim() || running) return;
    setRunning(true);
    setError("");
    setLatestUrl("");
    try {
      const res = await fetch("/api/oem/ai-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicName: clinicName.trim(),
          city: city.trim(),
          locality: locality.trim(),
          specialty: specialty.trim(),
          competitors: competitors.trim(),
          phone: phone.trim() || null,
          languageFocus,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not run AI visibility audit."));
      } else {
        setLatestUrl(String(json.shareUrl || ""));
        setClinicName("");
        setLocality("");
        setCompetitors("");
        setPhone("");
        await loadAudits();
      }
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-[#1bc5a8]">
          <Globe className="size-3.5" /> PROSPECT SALES WEAPON · GEO/AEO RADAR
        </span>
        <h1 className="mt-1 text-2xl font-extrabold text-white">
          AI Search &amp; Google Maps Prospect Audit Generator
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Generate a live, printable 1-page AI Visibility &amp; Competitor Gap report for hospital directors and clinic owners before proposing Synthycon Growth.
        </p>
      </header>

      <form onSubmit={handleRunAudit} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Prospect Clinic / Hospital *</label>
            <input
              required
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              placeholder="e.g. Nova Fertility Salt Lake"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">City *</label>
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Kolkata / Dhaka / Mumbai"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Locality (Optional)</label>
            <input
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g. Salt Lake Sector V"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Specialty *</label>
            <input
              required
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="IVF, Dental Implants, MRI Diagnostic..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Top 3 Local Rivals (comma-separated)</label>
            <input
              value={competitors}
              onChange={(e) => setCompetitors(e.target.value)}
              placeholder="Apollo Cradle, Birla Fertility, Indira IVF"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Clinic Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Language</label>
              <select
                value={languageFocus}
                onChange={(e) => setLanguageFocus(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="en">EN + Bengali (Kolkata/Dhaka)</option>
                <option value="hi">EN + Hindi</option>
              </select>
            </div>
          </div>
        </div>

        {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}
        {latestUrl && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 flex items-center justify-between gap-2 text-xs">
            <span className="text-emerald-300 font-semibold">✓ Prospect AI Gap Report Ready to Present</span>
            <a
              href={latestUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#1bc5a8] px-3 py-1.5 font-bold text-slate-950"
            >
              Open Printable Report <ExternalLink className="size-3.5" />
            </a>
          </div>
        )}

        <button
          type="submit"
          disabled={running}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1bc5a8] px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-[#15a58d] disabled:opacity-50 cursor-pointer"
        >
          {running ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          <span>{running ? "Running Multi-Engine AI Prompts..." : "Generate Live Prospect AI Audit"}</span>
        </button>
      </form>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
          Generated Prospect Gap Reports ({audits.length})
        </h2>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-slate-400">
            <Loader2 className="size-4 animate-spin" /> Loading audits...
          </div>
        ) : audits.length === 0 ? (
          <p className="text-xs text-slate-500">No prospect reports generated yet.</p>
        ) : (
          <div className="space-y-2">
            {audits.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <strong className="text-white text-sm">{a.clinic_name}</strong>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-[#1bc5a8]">
                      AI Mention: {a.overall_mention_rate}%
                    </span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                      Gemini: {a.gemini_score != null ? `${a.gemini_score}%` : "N/A"}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    {a.specialty} · {[a.locality, a.city].filter(Boolean).join(", ")} · {new Date(a.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </p>
                </div>
                <a
                  href={`/audit/ai/${a.share_code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800"
                >
                  Open 1-Page PDF / Link <ExternalLink className="size-3.5" />
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
