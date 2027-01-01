"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatStatusLabel } from "@/lib/ui/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  MessageSquarePlus,
} from "lucide-react";

export function VoiceAuditPanel() {
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [latestAudit, setLatestAudit] = useState<any | null>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadAudit = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/voice/audit");
      if (res.ok) {
        const data = await res.json();
        setMigrationRequired(Boolean(data.migrationRequired));
        setLatestAudit(data.latestAudit || null);
        setSuggestions(data.suggestions || []);
        setCanApprove(Boolean(data.canApprove));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => void loadAudit(), 0);
    return () => window.clearTimeout(id);
  }, []);

  const handleAction = async (
    action: "run_audit" | "approve" | "dismiss" | "rollback",
    suggestionId?: string
  ) => {
    if (action === "run_audit") setRunning(true);
    else if (suggestionId) setBusyId(suggestionId);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/voice/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, suggestion_id: suggestionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      if (action === "run_audit") {
        setStatusMessage(`Audit completed across ${data.totalCallsScanned || 0} calls from the last 7 days.`);
      } else if (action === "approve") {
        setStatusMessage("Approved and pushed live to Maya's phone configuration.");
      } else if (action === "rollback") {
        setStatusMessage("Rolled back to previous voice configuration.");
      }
      await loadAudit();
    } catch (e: any) {
      setStatusMessage(e.message);
    } finally {
      setRunning(false);
      setBusyId(null);
    }
  };

  const pendingSuggestions = suggestions.filter((s) => s.status === "pending");
  const historySuggestions = suggestions.filter((s) => s.status !== "pending").slice(0, 6);

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              Weekly Voice Quality Audit &amp; Self-Improvement Loop
            </CardTitle>
            <CardDescription className="text-xs">
              Reviews your past 7 days of calls for drop-offs and unanswered patient questions. Approve updates to push live instantly.
            </CardDescription>
          </div>
          {canApprove && !migrationRequired && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleAction("run_audit")}
              disabled={running || loading}
              className="h-8 text-xs w-fit"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${running ? "animate-spin" : ""}`} />
              {running ? "Auditing 7-Day Calls..." : "Run 7-Day Audit"}
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {migrationRequired && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Database migration <code>20261206010000_synthycon_voice_audit_loop.sql</code> is pending on this Supabase instance.
          </div>
        )}

        {statusMessage && (
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
            {statusMessage}
          </div>
        )}

        {latestAudit ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              <div className="rounded-lg border bg-muted/20 p-2.5">
                <span className="text-xs uppercase text-muted-foreground block">Voice Score</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-lg font-bold">{latestAudit.quality_score}/100</span>
                  <Badge
                    variant={latestAudit.risk_tier === "red" ? "destructive" : "outline"}
                    className="text-xs uppercase"
                  >
                    {latestAudit.risk_tier}
                  </Badge>
                </div>
              </div>
              <div className="rounded-lg border bg-muted/20 p-2.5">
                <span className="text-xs uppercase text-muted-foreground block">7d Calls</span>
                <span className="text-lg font-bold">{latestAudit.total_calls}</span>
              </div>
              <div className="rounded-lg border bg-muted/20 p-2.5">
                <span className="text-xs uppercase text-muted-foreground block">Booking %</span>
                <span className="text-lg font-bold text-emerald-600">{latestAudit.booking_rate}%</span>
              </div>
              <div className="rounded-lg border bg-muted/20 p-2.5">
                <span className="text-xs uppercase text-muted-foreground block">Early Hangups</span>
                <span className="text-lg font-bold">{latestAudit.short_hangup_rate}%</span>
              </div>
              <div className="rounded-lg border bg-muted/20 p-2.5">
                <span className="text-xs uppercase text-muted-foreground block">Avg Latency</span>
                <span className="text-lg font-bold">{latestAudit.avg_latency_ms}ms</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground rounded-lg border bg-muted/10 p-2.5">
              {latestAudit.summary}
            </p>

            {Array.isArray(latestAudit.unmet_patient_intents) && latestAudit.unmet_patient_intents.length > 0 && (
              <div className="rounded-lg border p-3 space-y-1.5 text-xs">
                <div className="font-semibold flex items-center gap-1.5">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-blue-500" />
                  What Patients Asked For This Week
                </div>
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {latestAudit.unmet_patient_intents.map((item: any, i: number) => (
                    <li key={i}>
                      <span className="font-medium text-foreground">{item.topic}</span> ({item.count}x), e.g. &ldquo;{item.sample}&rdquo;
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : !loading && !migrationRequired ? (
          <div className="text-center py-5 text-xs text-muted-foreground border rounded-lg bg-muted/10">
            No weekly voice audit run yet. Click <strong>Run 7-Day Audit</strong> to analyze your recent calls.
          </div>
        ) : null}

        {/* Pending AI Suggestions */}
        {pendingSuggestions.length > 0 && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              Pending Live Improvements ({pendingSuggestions.length})
            </div>
            {pendingSuggestions.map((s) => (
              <div key={s.id} className="rounded-lg border p-3 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      {s.title}
                      <Badge variant="secondary" className="text-xs">
                        {s.category} • {s.evidence_count} call(s)
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{s.reason}</p>
                  </div>
                  {canApprove && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => handleAction("approve", s.id)}
                        disabled={busyId === s.id}
                        className="h-7 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        {busyId === s.id ? "Applying..." : "Approve & Push Live"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleAction("dismiss", s.id)}
                        disabled={busyId === s.id}
                        className="h-7 text-xs"
                      >
                        <XCircle className="h-3 w-3 mr-1" />
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
                <pre className="rounded bg-muted/30 p-2 text-xs overflow-x-auto">
                  {JSON.stringify(s.proposed_patch, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        )}

        {/* Applied History with 1-Click Rollback */}
        {historySuggestions.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t">
            <div className="text-xs font-semibold text-muted-foreground uppercase">Recent Audit Decisions</div>
            {historySuggestions.map((h) => (
              <div key={h.id} className="flex items-center justify-between text-xs rounded border px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {formatStatusLabel(h.status)}
                  </Badge>
                  <span className="font-medium">{h.title}</span>
                  {h.approved_via && <span className="text-muted-foreground">via {h.approved_via}</span>}
                </div>
                {canApprove && h.status === "approved_applied" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleAction("rollback", h.id)}
                    disabled={busyId === h.id}
                    className="h-6 text-xs text-rose-600"
                  >
                    <RotateCcw className="h-3 w-3 mr-1" /> Rollback
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
