"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Volume2, CheckCircle2, Sparkles, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type KoyalVoice = {
  voice_id: string;
  name: string;
  language: string;
  gender: string;
  description?: string;
  sample_url?: string | null;
};

export function KoyalVoicePicker({
  currentVoiceId,
  onSaved,
}: {
  currentVoiceId?: string | null;
  onSaved?: (voiceId: string) => void;
}) {
  const [voices, setVoices] = useState<KoyalVoice[]>([]);
  const [selectedId, setSelectedId] = useState<string>(currentVoiceId || "");
  const [langFilter, setLangFilter] = useState<string>("All");
  const [genderFilter, setGenderFilter] = useState<string>("All");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [source, setSource] = useState<string>("");

  useEffect(() => {
    let mounted = true;
    fetch("/api/voice/koyal-voices", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return;
        if (Array.isArray(data.voices)) setVoices(data.voices);
        if (data.current_voice_id) setSelectedId(data.current_voice_id);
        if (data.source) setSource(data.source);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const languages = useMemo(() => {
    const set = new Set<string>(["All"]);
    voices.forEach((v) => {
      v.language
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((l) => set.add(l));
    });
    return Array.from(set);
  }, [voices]);

  const filtered = useMemo(() => {
    return voices.filter((v) => {
      const langOk = langFilter === "All" || v.language.toLowerCase().includes(langFilter.toLowerCase());
      const genderOk = genderFilter === "All" || v.gender.toLowerCase() === genderFilter.toLowerCase();
      return langOk && genderOk;
    });
  }, [voices, langFilter, genderFilter]);

  async function saveVoice(voiceId: string) {
    setSaving(true);
    setStatusMsg("");
    try {
      const res = await fetch("/api/voice/koyal-voices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voice_id: voiceId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to save voice");
      setSelectedId(voiceId);
      setStatusMsg("Active clinic voice updated! Live calls will use this voice immediately.");
      onSaved?.(voiceId);
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not save voice.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-slate-200/80 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-teal-600" />
              Koyal AI Voice Catalog ({voices.length} Voices)
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Choose any Indian or international voice for your clinic&apos;s inbound &amp; outbound AI calls.
            </CardDescription>
          </div>
          {source === "plivo_live" && (
            <Badge variant="outline" className="text-[10px] border-emerald-300 bg-emerald-50 text-emerald-700">
              Live Plivo Catalog
            </Badge>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter voice language"
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang === "All" ? "All Languages" : lang}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter voice gender"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="All">All Genders</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
          </select>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading Plivo Koyal voices…
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 max-h-72 overflow-y-auto pr-1">
            {filtered.map((v) => {
              const isSelected = selectedId === v.voice_id;
              return (
                <div
                  key={v.voice_id}
                  className={`flex flex-col justify-between rounded-xl border p-3 transition ${
                    isSelected
                      ? "border-teal-500 bg-teal-50/50 ring-1 ring-teal-500/30"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{v.name}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        {v.gender}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-teal-700">{v.language}</p>
                    {v.description && (
                      <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">{v.description}</p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    {v.sample_url ? (
                      <button
                        type="button"
                        onClick={() => new Audio(v.sample_url!).play().catch(() => {})}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Volume2 className="h-3 w-3" /> Preview
                      </button>
                    ) : (
                      <span className="font-mono text-[10px] text-slate-400 truncate max-w-[110px]">
                        {v.voice_id}
                      </span>
                    )}

                    <Button
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      disabled={saving}
                      onClick={() => saveVoice(v.voice_id)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {isSelected ? (
                        <>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Active
                        </>
                      ) : (
                        "Select"
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {statusMsg && (
          <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {statusMsg}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
