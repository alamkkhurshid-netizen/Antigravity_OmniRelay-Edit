"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquare, ShieldCheck } from "lucide-react";
import { WhatsAppConnect } from "@/app/app/integrations/whatsapp-connect";
import { MetaBillingStatusCard } from "@/components/whatsapp/MetaBillingStatusCard";

export function WhatsappStep({
  metaAppId,
  metaConfigId,
  connected,
  connectionStatus,
  displayAddress,
  phoneNumberId,
  lastError,
  onConnectedContinue,
  onDefer,
  onBack,
  isLastStep,
  branches,
}: {
  metaAppId: string;
  metaConfigId?: string;
  connected: boolean;
  connectionStatus?: string;
  displayAddress?: string | null;
  phoneNumberId?: string | null;
  lastError?: string | null;
  onConnectedContinue: () => void;
  onDefer: () => void;
  onBack?: () => void;
  isLastStep?: boolean;
  branches?: Array<{ name: string; phone?: string; deskEmail?: string }>;
}) {
  const [liveStatus, setLiveStatus] = useState<string | undefined>(connectionStatus);
  const [liveAddress, setLiveAddress] = useState<string | null | undefined>(displayAddress);
  const [livePhoneId, setLivePhoneId] = useState<string | null | undefined>(phoneNumberId);
  const [waMode, setWaMode] = useState<"shared" | "per_branch">("shared");
  const [activeBranchIdx, setActiveBranchIdx] = useState(0);
  const [branchWaMap, setBranchWaMap] = useState<Record<number, { phone?: string; phoneId?: string; status?: string }>>({});
  const multiBranch = Array.isArray(branches) && branches.length > 1;
  const effectiveStatus = liveStatus ?? connectionStatus;
  const effectiveAddress = liveAddress ?? displayAddress;
  const effectivePhoneId = livePhoneId ?? phoneNumberId;
  const effectiveConnected =
    connected && effectiveStatus !== "pending_registration";

  async function bindBranchWhatsapp(branchIdx: number, phoneNumberIdToBind: string, displayNumber?: string) {
    try {
      const res = await fetch("/api/whatsapp/branch-mapping");
      const data = (await res.json().catch(() => ({}))) as {
        locations?: Array<{ id: string; name: string }>;
      };
      const targetName = (branches?.[branchIdx]?.name || "").trim().toLowerCase();
      const locs = data.locations ?? [];
      const matched = locs.find((l) => l.name.trim().toLowerCase() === targetName) ?? locs[branchIdx];
      if (!matched?.id) return;
      await fetch("/api/whatsapp/branch-mapping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mappings: [{ locationId: matched.id, phoneNumberId: phoneNumberIdToBind, displayNumber }],
        }),
      });
    } catch {
      // Non-blocking: branch mapping can also be adjusted inside Integrations
    }
  }
  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Official WhatsApp Cloud
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Connect your clinic&apos;s WhatsApp number
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Auto-captures your Phone ID &amp; WABA, activates booking confirmations, Care Pass &amp; 0% markup templates automatically.
        </p>
      </div>

      {multiBranch && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
          <span className="text-xs font-semibold text-slate-800 block">
            How many WhatsApp numbers do you want to use for your {branches.length} branches?
          </span>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setWaMode("shared")}
              className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                waMode === "shared"
                  ? "border-[#2E37A4] bg-[#EEF0FA]/70 text-slate-900"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              <b className="block text-xs font-semibold">1 Shared WhatsApp Number (Recommended)</b>
              <span className="text-[11px] text-slate-500">
                One official number handles all {branches.length} branches with branch selector &amp; QR routing.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setWaMode("per_branch")}
              className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                waMode === "per_branch"
                  ? "border-[#2E37A4] bg-[#EEF0FA]/70 text-slate-900"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              <b className="block text-xs font-semibold">{branches.length} Separate WhatsApp Numbers</b>
              <span className="text-[11px] text-slate-500">
                Onboard and map a dedicated WhatsApp number for each branch.
              </span>
            </button>
          </div>

          {waMode === "per_branch" && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {branches.map((b, idx) => {
                const mapped = branchWaMap[idx];
                const isActive = idx === activeBranchIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveBranchIdx(idx)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? "border-[#2E37A4] bg-[#2E37A4] text-white"
                        : mapped?.phoneId
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    <span>{b.name || `Branch ${idx + 1}`}</span>
                    {mapped?.phone && <span className="text-[10px] opacity-80">({mapped.phone})</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {((multiBranch && waMode === "per_branch")
        ? Boolean(branchWaMap[activeBranchIdx]?.phoneId && branchWaMap[activeBranchIdx]?.status !== "pending_registration")
        : effectiveConnected) ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
              <span>WhatsApp Cloud Connected {effectiveAddress ? `(${effectiveAddress})` : ""}</span>
            </div>
            <p className="text-xs text-emerald-800">
              Meta templates, Day-1 Care Pass invites &amp; appointment concierge auto-map as soon as your suite activates.
            </p>
          </div>
          <MetaBillingStatusCard compact />
          {Array.isArray(branches) && branches.length > 1 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Multi-Branch WhatsApp &amp; Voice Routing ({branches.length} Branches)
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Shared or Per-Branch Ready
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                Your connected WhatsApp ({effectiveAddress || effectivePhoneId || "Primary"}) automatically serves all {branches.length} branches with branch-scoped Google Maps &amp; desk emails. Dedicated per-branch WhatsApp numbers can also be bound anytime in Integrations.
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {branches.map((b, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]">
                    <b className="text-slate-900 block">{b.name || `Branch ${idx + 1}`}</b>
                    <span className="text-slate-500">
                      Voice: {b.phone || "Org Primary"} · WhatsApp: {effectiveAddress || "Connected"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          {metaAppId && metaConfigId ? (
            <WhatsAppConnect
              appId={metaAppId}
              configurationId={metaConfigId}
              connected={effectiveConnected}
              connectionStatus={effectiveStatus}
              displayAddress={effectiveAddress}
              phoneNumberId={effectivePhoneId}
              lastError={lastError}
              onboardingMode="embedded"
              onConnected={(info) => {
                if (info?.phoneNumber) setLiveAddress(info.phoneNumber);
                if (info?.phoneNumberId) setLivePhoneId(info.phoneNumberId);
                if (info?.status) setLiveStatus(info.status);
                if (multiBranch && waMode === "per_branch" && info?.phoneNumberId) {
                  setBranchWaMap((prev) => ({
                    ...prev,
                    [activeBranchIdx]: {
                      phone: info.phoneNumber,
                      phoneId: info.phoneNumberId,
                      status: info.status,
                    },
                  }));
                  void bindBranchWhatsapp(activeBranchIdx, info.phoneNumberId, info.phoneNumber);
                }
                // Fresh numbers enter pending_registration first so the owner enters
                // their 6-digit Cloud API PIN right here before advancing to Step 7.
                if (info?.status === "pending_registration") {
                  return;
                }
                if (multiBranch && waMode === "per_branch" && activeBranchIdx + 1 < branches.length) {
                  setActiveBranchIdx(activeBranchIdx + 1);
                  return;
                }
                onConnectedContinue();
              }}
            />
          ) : (
            <div className="flex items-start gap-2.5 text-xs text-slate-600">
              <MessageSquare className="size-4 text-[#0F766E] shrink-0 mt-0.5" />
              <div>
                <b className="text-slate-900 block">Meta Embedded Signup Setup</b>
                <span>Your clinic can complete Facebook Business verification inside Integrations right after activation.</span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 text-[11px] text-slate-500 border-t border-slate-200/80 pt-2.5">
            <ShieldCheck className="size-3.5 text-[#0F766E] shrink-0 mt-0.5" />
            <span>
              Zero manual tokens or webhook configuration needed—SynthyCon auto-binds your clinic&apos;s Phone Number ID and submits your standard Meta utility templates on completion.
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-4">
          {onBack && (
            <button type="button" onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
              ← Back
            </button>
          )}
          {!effectiveConnected && (
            <button
              type="button"
              onClick={onDefer}
              className="text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-800 cursor-pointer"
            >
              Don&apos;t have FB Business / SIM handy right now? Finish next visit
            </button>
          )}
        </div>

        {((multiBranch && waMode === "per_branch")
        ? Boolean(branchWaMap[activeBranchIdx]?.phoneId && branchWaMap[activeBranchIdx]?.status !== "pending_registration")
        : effectiveConnected) ? (
          <button
            type="button"
            onClick={onConnectedContinue}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer"
          >
            {isLastStep ? "Complete Setup & Enter CRM →" : "Continue to Final Activation →"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
