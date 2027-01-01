"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PhoneCall, BookOpen, ShieldCheck, UsersRound } from "lucide-react";
import { VoiceDashboard } from "./voice-dashboard";
import { PremiumUpsell } from "./premium-upsell";
import { KnowledgeWorkspace } from "./knowledge-workspace";

export function AgentsClientView({
  organizationId,
  documents = [],
  agents = [],
  orgInfo,
  voiceLogs = [],
  voiceConfig,
}: {
  organizationId: string;
  documents?: any[];
  agents?: any[];
  orgInfo?: any;
  voiceLogs?: any[];
  voiceConfig?: any;
}) {
  const [activeTab, setActiveTab] = useState<"voice" | "executive" | "knowledge">("voice");

  return (
    <div className="space-y-6">
      {/* Top Level Category Navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Tab 1: Voice Agents (Active by default) */}
          <button
            type="button"
            onClick={() => setActiveTab("voice")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "voice"
                ? "bg-[#2E37A4] text-white shadow-xs"
                : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
            }`}
          >
            <PhoneCall className={`h-4 w-4 ${activeTab === "voice" ? "text-teal-300" : "text-slate-500"}`} />
            <span>Voice Agents</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === "voice"
                  ? "bg-white/15 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              2
            </span>
          </button>

          {/* Tab 2: Executive Agents */}
          <button
            type="button"
            onClick={() => setActiveTab("executive")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "executive"
                ? "bg-[#2E37A4] text-white shadow-xs"
                : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
            }`}
          >
            <UsersRound className={`h-4 w-4 ${activeTab === "executive" ? "text-teal-300" : "text-slate-500"}`} />
            <span>Executive Agents</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === "executive"
                  ? "bg-white/15 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              4
            </span>
          </button>

          {/* Tab 3: Knowledge Base */}
          <button
            type="button"
            onClick={() => setActiveTab("knowledge")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "knowledge"
                ? "bg-[#2E37A4] text-white shadow-xs"
                : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
            }`}
          >
            <BookOpen className={`h-4 w-4 ${activeTab === "knowledge" ? "text-teal-300" : "text-slate-500"}`} />
            <span>Knowledge Base</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === "knowledge"
                  ? "bg-white/15 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {documents?.length || 0}
            </span>
          </button>
        </div>

        {/* Direct link to full Knowledge Base workspace */}
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span>Voice &amp; WhatsApp grounded in{" "}
            <Link href="/app/knowledge" className="font-semibold text-[#2E37A4] hover:underline">
              Knowledge Base
            </Link>
          </span>
        </div>
      </div>

      {/* Tab 1: Voice AI Telephony Content (Prominent & Top-level) */}
      {activeTab === "voice" && (
        <div className="space-y-4">
          <VoiceDashboard
            organizationId={organizationId}
            callLogs={voiceLogs ?? []}
            initialConfig={voiceConfig}
          />
        </div>
      )}

      {/* Tab 2: Autonomous Executive Suite Content */}
      {activeTab === "executive" && (
        <div className="space-y-4">
          <PremiumUpsell
            supportActive={!!orgInfo?.premium_support_agent_active}
            ctoActive={!!orgInfo?.premium_cto_agent_active}
            growthActive={!!orgInfo?.premium_growth_agent_active}
            adminActive={!!orgInfo?.premium_admin_agent_active}
          />
        </div>
      )}

      {/* Tab 3: Knowledge Base Content */}
      {activeTab === "knowledge" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-muted/30 border text-xs text-muted-foreground flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
              <span>
                <strong>Unified Agent Grounding:</strong> Knowledge items, doctor schedules, and clinic FAQs uploaded here are instantly indexed and shared across both your <strong>Voice AI Agents (Maya &amp; Rohan)</strong> and <strong>Support Lead AI (WhatsApp)</strong>.
              </span>
            </div>
          </div>
          <KnowledgeWorkspace
            organizationId={organizationId}
            documents={documents ?? []}
            agents={agents ?? []}
          />
        </div>
      )}
    </div>
  );
}
