"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatStatusLabel } from "@/lib/ui/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Megaphone, Users, ShieldAlert, Send } from "lucide-react";

export function VoiceCampaignLauncher() {
  const [offerName, setOfferName] = useState("Free Diabetes & Cardiac Screening Camp this Sunday");
  const [campaignType, setCampaignType] = useState("marketing");
  const [contactsText, setContactsText] = useState("");
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parseContacts = () => {
    return contactsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [phonePart, ...nameParts] = line.split(/[,\t]/);
        return {
          phone: (phonePart || "").trim(),
          name: nameParts.join(" ").trim() || "Patient",
        };
      })
      .filter((c) => c.phone.length >= 10);
  };

  const handleLoadPatients = async () => {
    setLoadingPatients(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/voice/outbound/campaign");
      const data = await res.json();
      if (res.ok && Array.isArray(data.contacts)) {
        const formatted = data.contacts.map((c: any) => `${c.phone}, ${c.name}`).join("\n");
        setContactsText(formatted);
      } else {
        setErrorMsg(data?.error || "Could not load clinic patients");
      }
    } catch {
      setErrorMsg("Network error loading patients");
    } finally {
      setLoadingPatients(false);
    }
  };

  const runCampaign = async (dryRun: boolean) => {
    const contacts = parseContacts();
    if (!offerName.trim() || contacts.length === 0) {
      setErrorMsg("Enter a campaign offer and at least 1 valid phone number.");
      return;
    }
    setLaunching(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await fetch("/api/voice/outbound/campaign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offer_name: offerName.trim(),
          campaign_type: campaignType,
          contacts,
          dry_run: dryRun,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
      } else {
        setErrorMsg(data?.error || "Failed to run voice campaign");
      }
    } catch {
      setErrorMsg("Network error launching campaign");
    } finally {
      setLaunching(false);
    }
  };

  return (
    <Card className="border-blue-500/30 bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-500" />
              CRM Health Camp &amp; Outbound Voice Campaign Launcher
            </CardTitle>
            <CardDescription className="text-xs">
              Launch TRAI DND-scrubbed outbound AI calls for health camps, seasonal checkups, and clinic promotions.
            </CardDescription>
          </div>
          <Badge variant="outline" className="text-xs w-fit flex items-center gap-1">
            <ShieldAlert className="h-3 w-3 text-emerald-500" /> TRAI DND Scrubbed
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Health Camp / Offer Name</label>
            <Input
              value={offerName}
              onChange={(e) => setOfferName(e.target.value)}
              placeholder="e.g. Free Diabetes & Cardiac Screening Camp"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Campaign Persona</label>
            <select
              value={campaignType}
              onChange={(e) => setCampaignType(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="marketing">Health Camp / Promo</option>
              <option value="sales">Preventive Checkup Package</option>
              <option value="care_recall">Chronic Care / Vaccination Recall</option>
              <option value="report_ready">Lab Report Ready → Follow-Up</option>
              <option value="prep_reminder">Pre-Visit Fasting / Prep Reminder</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">
              Target Patients (one per line: <code>+919831582626, Patient Name</code>)
            </label>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleLoadPatients}
              disabled={loadingPatients}
              className="h-7 text-xs text-blue-600"
            >
              <Users className="h-3 w-3 mr-1" />
              {loadingPatients ? "Loading..." : "Load CRM Patients"}
            </Button>
          </div>
          <textarea
            value={contactsText}
            onChange={(e) => setContactsText(e.target.value)}
            rows={4}
            placeholder={"+919831582626, Khurshid Alam\n+919330483304, Test Patient"}
            className="w-full rounded-md border border-input bg-background p-2.5 text-xs font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => runCampaign(true)}
            disabled={launching}
            className="h-8 text-xs"
          >
            Dry-Run DND Check
          </Button>
          <Button
            size="sm"
            onClick={() => runCampaign(false)}
            disabled={launching}
            className="h-8 text-xs"
          >
            <Send className="h-3 w-3 mr-1.5" />
            {launching ? "Launching..." : "Launch Voice Campaign"}
          </Button>
          {errorMsg && <span className="text-destructive text-xs font-medium">{errorMsg}</span>}
        </div>

        {result && (
          <div className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1">
            <div className="font-semibold">
              Status: <span className="uppercase">{formatStatusLabel(result.status)}</span>
              {result.job_id ? ` • Job ${result.job_id}` : ""}
            </div>
            <div>
              Cleared for dialing: <strong>{result.queued_count}</strong> • DND / Invalid skipped:{" "}
              <strong>{result.blocked_count}</strong>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
