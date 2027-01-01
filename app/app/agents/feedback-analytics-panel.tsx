"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatStatusLabel } from "@/lib/ui/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Star,
  AlertCircle,
  CheckCircle2,
  MousePointerClick,
  UserCheck,
  Calendar,
  PhoneCall,
  X,
} from "lucide-react";

interface FeedbackRow {
  id: string;
  patient_name: string;
  patient_phone: string;
  doctor_name?: string;
  sentiment: "positive" | "neutral" | "negative";
  rating?: number;
  category_tags?: string[];
  follow_up_needed?: boolean;
  action_note?: string;
  summary?: string;
  google_review_sent?: boolean;
  review_link_clicked_at?: string | null;
  review_click_count?: number;
  escalation_status?: "none" | "open" | "resolved";
  created_at: string;
}

interface DoctorScorecard {
  doctor_name: string;
  total_responses: number;
  avg_rating: number;
  positive_pct: number;
  top_tag: string;
}

interface FunnelStats {
  totalCalls: number;
  positiveCount: number;
  linksSent: number;
  linksClicked: number;
  openEscalations: number;
  avgRating: number;
}

export function FeedbackAnalyticsPanel() {
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [funnel, setFunnel] = useState<FunnelStats>({
    totalCalls: 0,
    positiveCount: 0,
    linksSent: 0,
    linksClicked: 0,
    openEscalations: 0,
    avgRating: 0,
  });
  const [scorecards, setScorecards] = useState<DoctorScorecard[]>([]);
  const [tagBreakdown, setTagBreakdown] = useState<{ tag: string; count: number }[]>([]);
  const [crossView, setCrossView] = useState<any | null>(null);
  const [loadingCrossView, setLoadingCrossView] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/voice/feedback");
      if (res.ok) {
        const data = await res.json();
        setMigrationRequired(Boolean(data.migrationRequired));
        setFeedback(data.feedback || []);
        setFunnel(data.funnel || funnel);
        setScorecards(data.doctorScorecards || []);
        setTagBreakdown(data.tagBreakdown || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(id);
  }, []);

  const handleResolve = async (id: string) => {
    const res = await fetch("/api/voice/feedback", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, escalation_status: "resolved" }),
    });
    if (res.ok) {
      setFeedback((prev) =>
        prev.map((item) => (item.id === id ? { ...item, escalation_status: "resolved" } : item))
      );
      setFunnel((prev) => ({ ...prev, openEscalations: Math.max(0, prev.openEscalations - 1) }));
    }
  };

  const openPatientCrossView = async (phone: string, patientName: string) => {
    setLoadingCrossView(true);
    setCrossView({ phone, patientName, appointments: [], calls: [], feedback: [] });
    try {
      const res = await fetch(`/api/voice/feedback?phone=${encodeURIComponent(phone)}`);
      if (res.ok) {
        const data = await res.json();
        setCrossView({
          patientName,
          ...(data.patient_cross_view || { phone, appointments: [], calls: [], feedback: [] }),
        });
      }
    } finally {
      setLoadingCrossView(false);
    }
  };

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              Post-Visit Feedback Analytics &amp; Google Review Funnel
            </CardTitle>
            <CardDescription className="text-xs">
              Structured consultation feedback, doctor scorecards, recovery queue, and tracked Google Review link clicks.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading} className="h-7 text-xs w-fit">
            {loading ? "Refreshing..." : "Refresh Analytics"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {migrationRequired && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Database migration <code>20261205230000_patient_feedback_and_recordings.sql</code> is pending on this Supabase instance. Once applied, structured feedback and review clicks will populate here automatically.
          </div>
        )}

        {/* 5-Metric Funnel Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="rounded-lg border bg-muted/20 p-2.5">
            <span className="text-xs uppercase text-muted-foreground block">Feedback Calls</span>
            <span className="text-lg font-bold">{funnel.totalCalls}</span>
          </div>
          <div className="rounded-lg border bg-muted/20 p-2.5">
            <span className="text-xs uppercase text-muted-foreground block">Avg Rating</span>
            <span className="text-lg font-bold flex items-center gap-1">
              {funnel.avgRating || "—"} <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
            </span>
          </div>
          <div className="rounded-lg border bg-muted/20 p-2.5">
            <span className="text-xs uppercase text-muted-foreground block">Links Sent</span>
            <span className="text-lg font-bold text-emerald-600">{funnel.linksSent}</span>
          </div>
          <div className="rounded-lg border bg-muted/20 p-2.5">
            <span className="text-xs uppercase text-muted-foreground block">Links Clicked</span>
            <span className="text-lg font-bold text-blue-600 flex items-center gap-1">
              {funnel.linksClicked} <MousePointerClick className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="rounded-lg border bg-muted/20 p-2.5">
            <span className="text-xs uppercase text-muted-foreground block">Open Recovery</span>
            <span className={`text-lg font-bold ${funnel.openEscalations > 0 ? "text-rose-600" : "text-muted-foreground"}`}>
              {funnel.openEscalations}
            </span>
          </div>
        </div>

        {/* Doctor Scorecards + Category Tags */}
        {(scorecards.length > 0 || tagBreakdown.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border p-3 space-y-2">
              <div className="font-semibold text-xs">Doctor Scorecards</div>
              {scorecards.map((doc) => (
                <div key={doc.doctor_name} className="flex items-center justify-between border-b last:border-0 pb-1.5 last:pb-0">
                  <div>
                    <div className="font-medium">{doc.doctor_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {doc.total_responses} responses • top tag: {doc.top_tag.replace("_", " ")}
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge variant="outline" className="font-mono text-xs">
                      {doc.avg_rating}★ ({doc.positive_pct}%)
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border p-3 space-y-2">
              <div className="font-semibold text-xs">Feedback Drivers (Tags)</div>
              <div className="flex flex-wrap gap-1.5">
                {tagBreakdown.map((t) => (
                  <Badge key={t.tag} variant="secondary" className="text-xs">
                    {t.tag.replace("_", " ")} ({t.count})
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Recent Feedback Rows + Patient Cross-View Trigger */}
        {feedback.length === 0 && !loading ? (
          <div className="text-center py-6 text-xs text-muted-foreground border rounded-lg bg-muted/10">
            No post-visit feedback captured yet. Day-after follow-up calls will appear here with ratings, tags, and review link clicks.
          </div>
        ) : (
          <div className="space-y-2">
            {feedback.slice(0, 12).map((row) => (
              <div
                key={row.id}
                className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{row.patient_name}</span>
                    <Badge
                      variant={row.sentiment === "positive" ? "default" : "destructive"}
                      className="text-xs py-0"
                    >
                      {row.sentiment} {row.rating ? `• ${row.rating}★` : ""}
                    </Badge>
                    {row.doctor_name && (
                      <span className="text-xs text-muted-foreground">{row.doctor_name}</span>
                    )}
                    {row.review_link_clicked_at && (
                      <Badge variant="outline" className="text-xs text-blue-600 border-blue-500/30">
                        Clicked Google Link ({row.review_click_count || 1}x)
                      </Badge>
                    )}
                    {row.escalation_status === "open" && (
                      <Badge variant="outline" className="text-xs text-rose-600 border-rose-500/30">
                        <AlertCircle className="h-3 w-3 mr-1" /> Needs Recovery
                      </Badge>
                    )}
                    {row.escalation_status === "resolved" && (
                      <Badge variant="outline" className="text-xs text-emerald-600 border-emerald-500/30">
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Resolved
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground">{row.action_note || row.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => openPatientCrossView(row.patient_phone, row.patient_name)}
                  >
                    <UserCheck className="h-3 w-3 mr-1" /> Patient Cross-View
                  </Button>
                  {row.escalation_status === "open" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 text-xs"
                      onClick={() => handleResolve(row.id)}
                    >
                      Mark Resolved
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Patient-to-Patient Cross-View Drawer */}
        {crossView && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-sm">
                  Patient Cross-View: {crossView.patientName} ({crossView.phone})
                </div>
                <div className="text-xs text-muted-foreground">
                  Unified timeline across bookings, voice calls, transcripts, and feedback
                </div>
              </div>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCrossView(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {loadingCrossView ? (
              <div className="text-muted-foreground">Loading patient timeline...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border bg-background p-3 space-y-1.5">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-emerald-500" /> Appointments ({crossView.appointments?.length || 0})
                  </div>
                  {(crossView.appointments || []).slice(0, 5).map((a: any) => (
                    <div key={a.id} className="text-xs border-b last:border-0 pb-1">
                      <span className="font-medium">{formatStatusLabel(a.status)}</span> • {new Date(a.starts_at).toLocaleString()}
                      {a.notes && <div className="text-muted-foreground truncate">{a.notes}</div>}
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border bg-background p-3 space-y-1.5">
                  <div className="font-semibold flex items-center gap-1.5">
                    <PhoneCall className="h-3.5 w-3.5 text-blue-500" /> Voice Calls ({crossView.calls?.length || 0})
                  </div>
                  {(crossView.calls || []).slice(0, 5).map((c: any) => (
                    <div key={c.id} className="text-xs border-b last:border-0 pb-1">
                      <span className="font-medium">{c.direction}</span> • {c.outcome} ({c.duration_seconds}s)
                      {c.summary && <div className="text-muted-foreground truncate">{c.summary}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
