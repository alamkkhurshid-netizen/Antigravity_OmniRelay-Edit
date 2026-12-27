"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Volume2, Search, ShieldCheck, FileText, ChevronDown, ChevronUp, Calendar, Stethoscope } from "lucide-react";

interface RecordingRow {
  id: string;
  contact_phone: string;
  direction: "inbound" | "outbound";
  agent_type?: string;
  duration_seconds: number;
  outcome: string;
  summary?: string;
  transcript?: any[];
  created_at: string;
  recording_path?: string | null;
  doctor_name?: string | null;
  patient_name?: string | null;
}

export function CallRecordingsPanel() {
  const [loading, setLoading] = useState(true);
  const [recordings, setRecordings] = useState<RecordingRow[]>([]);
  const [doctors, setDoctors] = useState<string[]>([]);
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState("all");
  const [dayRange, setDayRange] = useState("60d");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const computeFromIso = (range: string) => {
    const now = Date.now();
    if (range === "today") {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d.toISOString();
    }
    if (range === "7d") return new Date(now - 7 * 86400 * 1000).toISOString();
    if (range === "30d") return new Date(now - 30 * 86400 * 1000).toISOString();
    return new Date(now - 60 * 86400 * 1000).toISOString();
  };

  const fetchRecordings = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (doctorFilter !== "all") params.set("doctor", doctorFilter);
      if (outcomeFilter !== "all") params.set("outcome", outcomeFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      params.set("from", computeFromIso(dayRange));

      const res = await fetch(`/api/voice/recordings?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setRecordings(data.recordings || []);
        setDoctors(data.doctors || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void (async () => {
      await fetchRecordings();
    })();
  }, [doctorFilter, outcomeFilter, dayRange]);

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-emerald-500" />
              Call Recordings &amp; Dispute Review
            </CardTitle>
            <CardDescription className="text-xs">
              Filter clinic calls day-wise, patient-wise, or by doctor to replay audio and verify transcripts.
            </CardDescription>
          </div>
          <Badge variant="outline" className="text-xs w-fit flex items-center gap-1 text-emerald-600 border-emerald-500/30">
            <ShieldCheck className="h-3 w-3" /> 60-Day Auto-Retention (DPDP)
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchRecordings()}
              placeholder="Search patient name or phone..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="all">All Doctors</option>
            {doctors.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={dayRange}
            onChange={(e) => setDayRange(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="60d">Last 60 Days (Max)</option>
          </select>

          <div className="flex gap-2">
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              className="flex-1 h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Outcomes</option>
              <option value="appointment_booked">Booked</option>
              <option value="review_positive">Positive Review</option>
              <option value="feedback_negative_escalated">Feedback Alert</option>
              <option value="transferred_to_human">Transferred</option>
            </select>
            <Button size="sm" variant="outline" onClick={fetchRecordings} disabled={loading} className="h-8 text-xs">
              {loading ? "..." : "Filter"}
            </Button>
          </div>
        </div>

        {/* Recordings List */}
        {recordings.length === 0 && !loading ? (
          <div className="text-center py-6 text-xs text-muted-foreground border rounded-lg bg-muted/10">
            No call recordings matched your filters in the last 60 days.
          </div>
        ) : (
          <div className="space-y-2.5">
            {recordings.slice(0, 25).map((rec) => {
              const isOpen = expandedId === rec.id;
              return (
                <div key={rec.id} className="rounded-lg border p-3 space-y-2 text-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {rec.patient_name || "Patient"} ({rec.contact_phone})
                        </span>
                        {rec.doctor_name && (
                          <Badge variant="secondary" className="text-xs flex items-center gap-1">
                            <Stethoscope className="h-3 w-3" /> {rec.doctor_name}
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          {rec.outcome}
                        </Badge>
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> {new Date(rec.created_at).toLocaleString()} • {rec.duration_seconds}s
                        </span>
                      </div>
                      {rec.summary && <p className="text-xs text-muted-foreground">{rec.summary}</p>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {rec.recording_path ? (
                        <audio
                          controls
                          preload="none"
                          src={`/api/voice/recordings/stream?path=${encodeURIComponent(rec.recording_path)}`}
                          className="h-8 max-w-[230px]"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground italic">Transcript only</span>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => setExpandedId(isOpen ? null : rec.id)}
                      >
                        <FileText className="h-3 w-3 mr-1" />
                        Transcript
                        {isOpen ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />}
                      </Button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="rounded-md bg-muted/30 border p-2.5 space-y-1 max-h-56 overflow-y-auto text-xs">
                      {Array.isArray(rec.transcript) && rec.transcript.length > 0 ? (
                        rec.transcript.map((turn: any, idx: number) => (
                          <div key={idx}>
                            <span className="font-semibold capitalize">{turn.role || "turn"}: </span>
                            <span>{typeof turn.content === "string" ? turn.content : JSON.stringify(turn.content)}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-muted-foreground">No transcript turns recorded.</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
