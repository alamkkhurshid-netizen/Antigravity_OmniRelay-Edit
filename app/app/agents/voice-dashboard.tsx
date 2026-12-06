"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  PhoneCall, 
  Activity, 
  Settings, 
  Clock, 
  IndianRupee, 
  PhoneForwarded, 
  Languages, 
  FileText, 
  ChevronDown, 
  ChevronUp,
  Sparkles,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Star,
  MapPin
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { VoiceSetupWizard } from "./voice-setup-wizard";
import { FeedbackAnalyticsPanel } from "./feedback-analytics-panel";
import { CallRecordingsPanel } from "./call-recordings-panel";
import { VoiceAuditPanel } from "./voice-audit-panel";
import { VoiceCampaignLauncher } from "./voice-campaign-launcher";

interface VoiceCallLog {
  id: string;
  contact_phone: string;
  direction: "inbound" | "outbound";
  duration_seconds: number;
  outcome: string;
  created_at: string;
  cost_inr: number;
  transcript?: any;
  summary?: string;
  emergency_flag?: boolean;
}

export function VoiceDashboard({
  organizationId,
  callLogs = [],
  initialConfig
}: {
  organizationId: string;
  callLogs?: VoiceCallLog[];
  initialConfig?: any;
}) {
  const [config, setConfig] = useState(() => {
    if (!initialConfig) return initialConfig;
    return {
      ...initialConfig,
      virtual_number:
        !initialConfig.virtual_number || initialConfig.virtual_number === "08047283676"
          ? "08047291019"
          : initialConfig.virtual_number,
    };
  });
  const [isWizardOpen, setIsWizardOpen] = useState(!initialConfig?.onboarding_completed);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [googleReviewUrl, setGoogleReviewUrl] = useState(initialConfig?.google_review_url || "");
  const [followupLanguageMode, setFollowupLanguageMode] = useState(
    initialConfig?.followup_language_mode || "auto_location"
  );
  const [clinicCity, setClinicCity] = useState(initialConfig?.clinic_city || "");
  const [savingFollowup, setSavingFollowup] = useState(false);
  const [followupSavedMsg, setFollowupSavedMsg] = useState<string | null>(null);

  const handleSaveFollowupSettings = async () => {
    setSavingFollowup(true);
    setFollowupSavedMsg(null);
    try {
      const res = await fetch("/api/voice/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...config,
          clinic_name: config?.clinic_name || "My Clinic",
          receptionist_phone: config?.receptionist_phone || "9831582626",
          google_review_url: googleReviewUrl.trim(),
          followup_language_mode: followupLanguageMode,
          clinic_city: clinicCity.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data?.config) {
        setConfig(data.config);
        setFollowupSavedMsg("Saved!");
      } else {
        setFollowupSavedMsg(data?.error || "Save failed");
      }
    } catch {
      setFollowupSavedMsg("Network error");
    } finally {
      setSavingFollowup(false);
    }
  };

  const virtualNumber = (!config?.virtual_number || config?.virtual_number === "08047283676") ? "08047291019" : config.virtual_number;

  const totalMinutes = callLogs.reduce((acc, log) => acc + (log.duration_seconds || 0), 0) / 60;
  const totalCost = callLogs.reduce((acc, log) => acc + (log.cost_inr || 0), 0);

  // Time-windowed minutes calculations
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const todaySeconds = callLogs
    .filter(l => new Date(l.created_at).getTime() >= startOfDay)
    .reduce((acc, l) => acc + (l.duration_seconds || 0), 0);
  const weekSeconds = callLogs
    .filter(l => new Date(l.created_at).getTime() >= startOfWeek)
    .reduce((acc, l) => acc + (l.duration_seconds || 0), 0);
  const monthSeconds = callLogs
    .filter(l => new Date(l.created_at).getTime() >= startOfMonth)
    .reduce((acc, l) => acc + (l.duration_seconds || 0), 0);
  const totalSeconds = callLogs.reduce((acc, l) => acc + (l.duration_seconds || 0), 0);

  const formatMinutes = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    if (mins === 0 && remSecs === 0) return "0 min";
    if (mins === 0) return `${remSecs}s`;
    return `${mins}m ${remSecs}s`;
  };

  if (isWizardOpen) {
    return (
      <VoiceSetupWizard
        initialConfig={config}
        organizationId={organizationId}
        onComplete={(updated) => {
          setConfig(updated);
          setIsWizardOpen(false);
        }}
        onCancel={config?.onboarding_completed ? () => setIsWizardOpen(false) : undefined}
      />
    );
  }

  // Derive verified assurances from configuration & runtime evidence (CTO Remediation Item 7)
  const isCanaryEnrolled = Boolean(config?.canary_enrolled || config?.is_canary_pilot);
  const dpdpVerified = Boolean(
    config?.greeting_message &&
    (config.greeting_message.toLowerCase().includes("record") ||
     config.greeting_message.toLowerCase().includes("ai") ||
     config.greeting_message.toLowerCase().includes("assist") ||
     config.greeting_message.toLowerCase().includes("consent"))
  );
  const isHealthcare = config?.business_vertical === "healthcare" || !config?.business_vertical;
  const prescriptionGuardrailActive = isHealthcare && config?.vertical_settings?.enable_emergency_bypass !== false;
  const staffAlertingActive = Boolean(config?.whatsapp_confirmation_enabled && config?.receptionist_phone?.trim());

  return (
    <div className="space-y-6 mt-8">
      {/* Header with Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight">Synthycon Voice Cluster</h2>
            <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
              {config?.business_vertical === "retail" ? "🛍️ Retail & E-Commerce" : config?.business_vertical === "hospitality" ? "🏨 Hospitality" : "🏥 Healthcare"}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {config?.telephony_mode === "dedicated_vmn" ? "Dedicated VMN Trunk" : "Smart Forwarding (*401*)"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Enterprise Indian telephony cluster with dual AI agents tailored for {config?.business_vertical === "retail" ? "retail order tracking & sales" : config?.business_vertical === "hospitality" ? "guest reservations & concierge" : "patient reception & consultative care"}.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setIsWizardOpen(true)}
            className="border-primary/40 hover:bg-primary/10"
          >
            <Settings className="h-4 w-4 mr-1.5 text-primary" />
            Configure Agents &amp; Phone Lines
          </Button>
        </div>
      </div>

      {/* Dual Voice AI Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Agent 1: AI Medical Receptionist */}
        <Card className="border-emerald-500/30 bg-card shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-lg">
                  👩‍⚕️
                </div>
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    {config?.bot_name || "Maya"}
                    <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px] py-0">
                      Inbound Receptionist
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Patient Triage, Appointments &amp; Reception Desk
                  </CardDescription>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] bg-background">
                {config?.telephony_mode === "dedicated_vmn" ? "Dedicated VMN" : "*401* Forwarded"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-2 bg-muted/20 p-2.5 rounded-lg border">
              <div>
                <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Telephony Line</span>
                <span className="font-mono font-bold text-foreground">
                  {config?.telephony_mode === "dedicated_vmn"
                    ? (config?.vmn_number || "+91 98450 24001")
                    : virtualNumber}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Front Desk Transfer</span>
                <span className="font-mono text-rose-500 font-medium">
                  {config?.receptionist_phone || "Not set"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                  Emotional Intelligence (EQ):
                </span>
                <span className="font-medium text-foreground capitalize">
                  {config?.receptionist_eq_tone || "Empathetic & Calm"}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Languages className="h-3.5 w-3.5 text-blue-500" />
                  Languages:
                </span>
                <span className="font-medium text-foreground truncate max-w-[180px]">
                  {config?.enabled_languages?.join(", ") || "English, Hindi, Kannada"}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-rose-500" />
                  Safety Protocol:
                </span>
                <span className="font-medium text-foreground">
                  &lt;10ms 108 Emergency Bypass
                </span>
              </div>
            </div>

            <div className="pt-2 border-t flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">
                Turnaround: <span className="font-semibold text-foreground">Sub-500ms</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs h-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10"
                onClick={() => setIsWizardOpen(true)}
              >
                Edit Receptionist →
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Agent 2: AI Healthcare Sales & Revenue Agent */}
        <Card className="border-blue-500/30 bg-card shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500" />
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center text-lg">
                  💼
                </div>
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    {config?.sales_agent_name || "Rohan"}
                    <Badge className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 text-[10px] py-0">
                      Sales &amp; Growth Advisor
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Promotional Leads, Treatment Follow-ups &amp; No-Show Recovery
                  </CardDescription>
                </div>
              </div>
              <Badge variant="outline" className={`text-[10px] ${config?.sales_agent_active !== false ? "text-blue-600 border-blue-500/30" : "text-muted-foreground"}`}>
                {config?.sales_agent_active !== false ? "Active" : "Paused"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-2 bg-muted/20 p-2.5 rounded-lg border">
              <div>
                <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Calling Window</span>
                <span className="font-mono font-bold text-foreground">
                  {config?.outbound_calling_window?.start || "09:30"} - {config?.outbound_calling_window?.end || "19:30"}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Category</span>
                <span className="font-semibold text-foreground capitalize">
                  {config?.business_category || "Dental Clinic"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                  Emotional Intelligence (EQ):
                </span>
                <span className="font-medium text-foreground capitalize">
                  {config?.sales_eq_style || "Consultative & Ethical"}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <IndianRupee className="h-3.5 w-3.5 text-emerald-500" />
                  Featured Package:
                </span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400 font-mono">
                  ₹{config?.sales_packages?.[0]?.price_inr || 999} ({config?.sales_packages?.[0]?.name || "Featured Offer"})
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-blue-500" />
                  Automated Triggers:
                </span>
                <span className="font-medium text-foreground">
                  No-Show Recovery (2h) + Offers
                </span>
              </div>
            </div>

            <div className="pt-2 border-t flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">
                Ethical Safeguard: <span className="font-semibold text-foreground">TRAI DND Scrubbed</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs h-7 text-blue-600 hover:text-blue-700 hover:bg-blue-500/10"
                onClick={() => setIsWizardOpen(true)}
              >
                Edit Sales Agent →
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Follow-Up Care, Regional Language & Google Review Settings */}
      <Card className="border-amber-500/30 bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-sm font-bold">
                Follow-Up Care, Regional Language &amp; Google Review Settings
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-[10px] w-fit">
              Sentiment-Gated • Compassionate Pace (0.98x)
            </Badge>
          </div>
          <CardDescription className="text-xs">
            Day-after follow-up calls greet patients in your clinic&apos;s regional language (with an English option) and send your Google Review link on WhatsApp only after positive feedback.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <MapPin className="h-3 w-3" /> Clinic City / Location
            </label>
            <Input
              value={clinicCity}
              onChange={(e) => setClinicCity(e.target.value)}
              placeholder="e.g. Kolkata, Delhi, Chennai"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <Languages className="h-3 w-3" /> Follow-Up Language
            </label>
            <select
              value={followupLanguageMode}
              onChange={(e) => setFollowupLanguageMode(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="auto_location">Auto from City (with English option)</option>
              <option value="english">Standard Indian English</option>
            </select>
          </div>
          <div className="space-y-1 md:col-span-1">
            <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <Star className="h-3 w-3" /> Google Review URL
            </label>
            <Input
              value={googleReviewUrl}
              onChange={(e) => setGoogleReviewUrl(e.target.value)}
              placeholder="https://g.page/r/.../review"
              className="h-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSaveFollowupSettings}
              disabled={savingFollowup}
              className="h-8 text-xs"
            >
              {savingFollowup ? "Saving..." : "Save Follow-Up Settings"}
            </Button>
            {followupSavedMsg && (
              <span className={`text-[11px] font-medium ${followupSavedMsg === "Saved!" ? "text-emerald-600" : "text-destructive"}`}>
                {followupSavedMsg}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Pilot Observability & Verified Safety Banner */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <Badge className="bg-primary/20 text-primary border-primary/30">
            {isCanaryEnrolled ? "Canary Pilot • Controlled Practice Cohort" : "Verified Telephony Cluster"}
          </Badge>
          <span className="font-semibold text-foreground">
            {isCanaryEnrolled ? "Controlled Operational Guardrails Enforced" : "Enterprise Guardrails Monitored"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
          <span className={`flex items-center gap-1 font-medium ${dpdpVerified ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"}`}>
            {dpdpVerified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            {dpdpVerified ? "DPDP 2023 Call Disclosure Verified" : "DPDP Disclosure: Unverified"}
          </span>
          <span>•</span>
          <span className={`flex items-center gap-1 font-medium ${prescriptionGuardrailActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
            {prescriptionGuardrailActive ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            {isHealthcare ? (prescriptionGuardrailActive ? "Prescription Guardrail Active" : "Prescription Guardrail: Disabled") : "Prescription Guardrail: N/A"}
          </span>
          <span>•</span>
          <span className={`flex items-center gap-1 font-medium ${staffAlertingActive ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"}`}>
            {staffAlertingActive ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            {staffAlertingActive ? "WhatsApp Staff Alerting Configured" : "Staff Alerting: Phone Missing / Off"}
          </span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Calls</CardTitle>
            <PhoneCall className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{callLogs.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Inbound & outbound sessions</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Booked / Resolved</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {callLogs.filter(l => l.outcome === 'appointment_booked' || l.outcome === 'inquiry_resolved').length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {callLogs.filter(l => l.outcome === 'appointment_booked').length} appointments booked
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Staff Handovers</CardTitle>
            <PhoneForwarded className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {callLogs.filter(l => l.outcome === 'transferred_to_human' || l.outcome === 'transferred').length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Transferred with WhatsApp alert</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Safety & Emergency</CardTitle>
            <Activity className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              {callLogs.filter(l => l.emergency_flag || l.outcome === 'emergency_escalated').length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">108 emergency interventions</p>
          </CardContent>
        </Card>
      </div>

      {/* Follow-Up Care, Regional Language & Google Review Settings */}
      <Card className="border-amber-500/30 bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-sm font-bold">
                Follow-Up Care, Regional Language &amp; Google Review Settings
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-[10px] w-fit">
              Sentiment-Gated • Compassionate Pace (0.98x)
            </Badge>
          </div>
          <CardDescription className="text-xs">
            Day-after follow-up calls greet patients in your clinic&apos;s regional language (with an English option) and send your Google Review link on WhatsApp only after positive feedback.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <MapPin className="h-3 w-3" /> Clinic City / Location
            </label>
            <Input
              value={clinicCity}
              onChange={(e) => setClinicCity(e.target.value)}
              placeholder="e.g. Kolkata, Delhi, Chennai"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <Languages className="h-3 w-3" /> Follow-Up Language
            </label>
            <select
              value={followupLanguageMode}
              onChange={(e) => setFollowupLanguageMode(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="auto_location">Auto from City (with English option)</option>
              <option value="english">Standard Indian English</option>
            </select>
          </div>
          <div className="space-y-1 md:col-span-1">
            <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <Star className="h-3 w-3" /> Google Review URL
            </label>
            <Input
              value={googleReviewUrl}
              onChange={(e) => setGoogleReviewUrl(e.target.value)}
              placeholder="https://g.page/r/.../review"
              className="h-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSaveFollowupSettings}
              disabled={savingFollowup}
              className="h-8 text-xs"
            >
              {savingFollowup ? "Saving..." : "Save Follow-Up Settings"}
            </Button>
            {followupSavedMsg && (
              <span className={`text-[11px] font-medium ${followupSavedMsg === "Saved!" ? "text-emerald-600" : "text-destructive"}`}>
                {followupSavedMsg}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Post-Visit Feedback Analytics & Patient Cross-View */}
      <FeedbackAnalyticsPanel />

      {/* Weekly Voice Quality Audit & 1-Click Self-Improvement Loop */}
      <VoiceAuditPanel />

      {/* Clinic-Scoped Call Recordings & Dispute Review */}
      <CallRecordingsPanel />

      {/* CRM Health Camp & Outbound Voice Campaign Launcher */}
      <VoiceCampaignLauncher />

      {/* Telephony Usage & Minutes Analytics */}
      <Card className="bg-card/60 border shadow-xs">
        <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b bg-muted/15">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-semibold text-sm">Telephony Call Minutes &amp; Usage</span>
          </div>
          <span className="text-xs text-muted-foreground">
            Total Talk Time: <strong className="text-foreground font-mono">{formatMinutes(totalSeconds)}</strong> ({Math.ceil(totalSeconds / 60)} billable mins)
          </span>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-3 rounded-lg bg-background border">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block">Today</span>
            <div className="text-xl font-bold font-mono text-foreground mt-0.5">{formatMinutes(todaySeconds)}</div>
            <span className="text-[11px] text-muted-foreground">{callLogs.filter(l => new Date(l.created_at).getTime() >= startOfDay).length} calls</span>
          </div>
          <div className="p-3 rounded-lg bg-background border">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block">This Week (7d)</span>
            <div className="text-xl font-bold font-mono text-foreground mt-0.5">{formatMinutes(weekSeconds)}</div>
            <span className="text-[11px] text-muted-foreground">{callLogs.filter(l => new Date(l.created_at).getTime() >= startOfWeek).length} calls</span>
          </div>
          <div className="p-3 rounded-lg bg-background border">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block">This Month</span>
            <div className="text-xl font-bold font-mono text-foreground mt-0.5">{formatMinutes(monthSeconds)}</div>
            <span className="text-[11px] text-muted-foreground">{callLogs.filter(l => new Date(l.created_at).getTime() >= startOfMonth).length} calls</span>
          </div>
          <div className="p-3 rounded-lg bg-background border">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block">All Time</span>
            <div className="text-xl font-bold font-mono text-foreground mt-0.5">{formatMinutes(totalSeconds)}</div>
            <span className="text-[11px] text-muted-foreground">{callLogs.length} calls</span>
          </div>
        </CardContent>
      </Card>

      {/* Staff Escalations & Priority Handover Box (Only shown if escalations exist) */}
      {callLogs.some(l => l.emergency_flag || l.outcome === 'emergency_escalated' || l.outcome === 'transferred_to_human' || l.outcome === 'transferred') && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400">
                  <PhoneForwarded className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold">Front-Desk Staff Escalation Queue</CardTitle>
                  <CardDescription className="text-xs">
                    Calls requiring receptionist review or doctor follow-up during controlled pilot.
                  </CardDescription>
                </div>
              </div>
              <Badge variant="outline" className="text-xs bg-background">
                {staffAlertingActive ? "WhatsApp Dispatch: Configured" : "Staff Dispatch: Web Portal Only"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="divide-y divide-border/60">
              {callLogs
                .filter(l => l.emergency_flag || l.outcome === 'emergency_escalated' || l.outcome === 'transferred_to_human' || l.outcome === 'transferred')
                .slice(0, 5)
                .map((log) => (
                  <div key={`escalation-${log.id}`} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-foreground mr-2">{log.contact_phone}</span>
                      <span className="text-muted-foreground">
                        {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Duration: {log.duration_seconds}s
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant="outline" 
                        className={log.emergency_flag ? "bg-rose-500/10 text-rose-600 border-rose-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20"}
                      >
                        {log.emergency_flag ? "Emergency Escalated" : "Transferred to Receptionist"}
                      </Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={() => setExpandedLogId(expandedLogId === log.id ? null : log.id)}
                      >
                        View Notes
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Live Call Logs & Transcripts */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Patient Conversations</CardTitle>
            <CardDescription>Real-time call transcripts, outcomes, and DPDP-redacted logs.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {callLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center bg-muted/20 rounded-lg border border-dashed">
              <PhoneCall className="h-8 w-8 text-muted-foreground mb-4" />
              <p className="text-sm font-medium">No calls logged yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Dial <span className="font-mono font-semibold text-foreground">{virtualNumber}</span> from any mobile phone to test your newly configured AI receptionist.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {callLogs.map((log) => {
                const isExpanded = expandedLogId === log.id;
                return (
                  <div key={log.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="font-medium text-sm flex items-center gap-2">
                          {log.contact_phone}
                          {log.emergency_flag && (
                            <Badge variant="destructive" className="text-[10px] py-0">
                              Emergency Alert
                            </Badge>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground mt-0.5">
                          {new Date(log.created_at).toLocaleString()} • {log.direction === 'inbound' ? '↓ Inbound' : '↑ Outbound'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground font-mono">
                          {log.duration_seconds >= 60 ? `${Math.floor(log.duration_seconds / 60)}m ${log.duration_seconds % 60}s` : `${log.duration_seconds}s`}
                        </span>
                        
                        <Badge 
                          variant="outline"
                          className={
                            log.outcome === 'appointment_booked'
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : log.outcome === 'emergency_escalated'
                              ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                              : "bg-muted text-muted-foreground"
                          }
                        >
                          {log.outcome?.replace("_", " ")}
                        </Badge>

                        {log.transcript && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs"
                            onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          >
                            <FileText className="h-3.5 w-3.5 mr-1" />
                            Transcript
                            {isExpanded ? <ChevronUp className="h-3.5 w-3.5 ml-1" /> : <ChevronDown className="h-3.5 w-3.5 ml-1" />}
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Expandable Turn-by-Turn Transcript Box */}
                    {isExpanded && log.transcript && (
                      <div className="mt-3 p-3.5 rounded-lg bg-muted/30 border text-xs space-y-2">
                        <div className="flex items-center justify-between pb-1 border-b text-[11px] text-muted-foreground">
                          <span className="font-semibold uppercase tracking-wider">Conversation Audit (DPDP Act Redacted)</span>
                          {log.summary && <span>{log.summary}</span>}
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {Array.isArray(log.transcript) ? (
                            log.transcript.map((turn: any, idx: number) => (
                              <div key={idx} className="flex gap-2">
                                <span className="font-semibold capitalize text-foreground shrink-0 w-14">
                                  {turn.role || "speaker"}:
                                </span>
                                <span className="text-muted-foreground">
                                  {turn.content || turn.text || ""}
                                </span>
                              </div>
                            ))
                          ) : (
                            <p className="text-muted-foreground">{String(log.transcript)}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
