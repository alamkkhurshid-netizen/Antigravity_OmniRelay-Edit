# OmniRelay Voice AI: Production Unit Economics, Tariff & Rate Card Audit

**Document Status:** Production Reference  
**Last Audited:** 29 November 2026  
**Primary Git Anchor:** `docs/VOICE_CALL_UNIT_ECONOMICS_AND_RATE_CARD.md`

---

## 1. Executive Summary & Audit Correction

This document establishes the **authoritative, mathematically verified unit economics** for the OmniRelay Voice AI telephony pipeline.

### Critical Corrections from Prior Audits:
1. **The ₹1.38/min figure was an unverified theoretical model:** It mistakenly assumed batch-mode STT pricing and a 70% prompt audio cache that was never connected to the production audio pipeline.
2. **Real Current Hard Floor COGS:** On the active production stack (Deepgram Nova-3 + Cartesia Sonic-3.6 + Groq LPU + Exotel Inbound), the real-world operational cost is **₹3.10 to ₹3.73 per connected minute**.
3. **The 60-Second Telecom Pulse Rule:** In India, carriers (TRAI regulation & Exotel tariff) bill telephony in **whole 60-second pulses rounded UP**. A 2.1-minute (126s) call does not bill at $2.1 \times \text{rate}$; it incurs **3 whole pulses** (180s).

---

## 2. Current Primary Stack Component Breakdown

Below is the verified, empirical cost formula for every component active in `omnirelay-voice/pipeline/factory.py`:

| Component | Active Provider & Model | Pricing Unit / Formula | Real Cost per Minute (INR) | Operational Role & Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Telephony Inbound Carrier** | **Exotel** Virtual DID (`08047291019`) | ₹0.45 per 60-second pulse (rounded UP) | **₹0.45 / pulse** | Carrier PRI trunk line to Bangalore landline. Billed per started minute. |
| **Speech-to-Text (STT)** | **Deepgram Nova-3** (`nova-3-general`, multi) | **$0.0077 / minute** streaming WebSocket ($1 = ₹88.50) | **₹0.68 / min** | Real-time streaming transcription (sub-150ms latency). Continuous audio stream. |
| **LLM Intelligence** | **Groq LPU** (`qwen/qwen3.8-27b`) | Free Tier: 8k TPM / 1k RPD.<br/>*Paid PAYG:* $0.59/M in, $0.79/M out | **~₹0.10 / min** *(Free in dev)* | Medical slot extraction & dialogue state. 3–4 turns per active minute. |
| **Voice Synthesis (TTS)** | **Cartesia Sonic** (`sonic-3.6`, PCM 16-bit) | **$0.075 per 1,000 characters**.<br/>(~400 to 500 chars spoken per minute) | **₹2.65 to ₹3.10 / min** | Ultra-natural Maya voice. Bills strictly per generated character. |
| **Cloud Compute & Memory** | **Oracle Cloud VPS** (Ampere A1 ARM + Redis) | Always Free Tier (2 OCPU / 12 GB RAM) | **₹0.00** | High-availability WebSocket relay & session state cache. |
| **Total Real-World COGS** | **Current Production Stack** | **Exotel + Deepgram + Groq + Cartesia** | **~₹3.73 / minute** | **Actual baseline floor for 1 minute of active dialogue.** |

---

## 3. Real Per-Call Cost Analysis (Telecom Pulse Impact)

Because telecom carriers bill in whole 60-second pulses, call cost is determined by which **pulse window** the call finishes in:

```
[0s ------------ 60s] ──────► 1 Pulse   (₹0.45 carrier)
[61s ---------- 120s] ──────► 2 Pulses  (₹0.90 carrier)
[121s --------- 180s] ──────► 3 Pulses  (₹1.35 carrier)
```

### Detailed Per-Call Cost Scenarios:

| Call Scenario | Total Duration | Billed Telecom Pulses | Deepgram STT (₹0.68/m) | Cartesia TTS (~₹2.65/m) | Groq LLM (~₹0.10/m) | Exotel Carrier (₹0.45/p) | **Total Real Cost (COGS)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Optimized Rapid Booking** | **45 seconds** | **1 Pulse** | ₹0.51 | ₹1.33 (200 chars) | ₹0.05 | ₹0.45 | **₹2.34** |
| **Standard Inbound Appointment** | **90 seconds** | **2 Pulses** | ₹1.02 | ₹2.98 (450 chars) | ₹0.10 | ₹0.90 | **₹5.00** |
| **Extended / Multi-Question Call** | **126 seconds** *(2.1m)* | **3 Pulses** | ₹1.43 | ₹4.64 (700 chars) | ₹0.15 | ₹1.35 | **₹7.57** |
| **Complex OPD Inquiry** | **180 seconds** *(3.0m)* | **3 Pulses** | ₹2.04 | ₹6.63 (1,000 chars) | ₹0.20 | ₹1.35 | **₹10.22** |

> **Key Economic Takeaway:** Finishing an appointment booking in **under 60 seconds (1 pulse)** reduces total call cost from **₹7.57 down to ₹2.34** (a 69% savings), primarily by avoiding the 2nd and 3rd telecom pulses and reducing Cartesia character generation.

---

## 4. Platform Customer Tariff & Gross Margins

In [`tools/billing_meter.py:14`](file:///c:/Users/khurs/OneDrive/Desktop/Antigravity_Omnirelay/omnirelay-voice/tools/billing_meter.py#L14) and [`lib/billing/deduction-engine.ts:88`](file:///c:/Users/khurs/OneDrive/Desktop/Antigravity_Omnirelay/Omnirelay-main/lib/billing/deduction-engine.ts#L88), OmniRelay bills customer clinics using the standard rate:

* **Configured Billed Rate:** **₹3.99 per minute** (billed in 60-second pulses).
* **Gross Profit Margin Breakdown (Standard 90s / 2-minute call):**
  * Customer is billed: 2 minutes × ₹3.99 = **₹7.98**
  * OmniRelay real COGS: **₹5.00**
  * **Net Gross Margin:** **+₹2.98 per call (~37.3% margin)**

---

## 5. Critical Infrastructure Limits & Operational Guardrails

### A. Oracle Cloud Always Free Allowance Change
* **Policy Alert:** Oracle Cloud revised its Ampere A1 Always Free allowance from 4 OCPU / 24 GB down to **2 OCPU / 12 GB RAM** (1,500 OCPU-hrs / 9,000 GB-hrs per month).
* **Production Status:** Current VPS (`130.210.29.75`) is 4 OCPU / 24 GB.
* **Guardrail:** If the Oracle tenancy is strictly on Free Tier without Pay-As-You-Go (PAYG) credit card verification, the instance must be resized to **2 OCPU / 12 GB** to prevent automated reclamation.

### B. Concurrency & Rate Limit Bottlenecks
System capacity is constrained by third-party API rate limits, not server CPU:
1. **Groq Free Tier:** Capped at **8,000 TPM** and **1,000 requests/day**. At ~8 turns per booking, this caps total volume across all clinics to **~125 calls per day** (equivalent to ~3 to 5 active clinics).
2. **Cartesia Free Tier:** Capped at low concurrent requests and $1 trial balance.
3. **Requirement for Scaling:** Before onboarding Clinic #3, Groq and Cartesia must be upgraded to paid Pay-As-You-Go tiers.

---

## 6. Engineering Roadmap to Achieve the ~₹1.00 / Call Target

To drive the cost per booking call toward **₹1.00**, four engineering levers must be executed:

```
┌─────────────────────────────────────────────────────────────────┐
│              4-Step Roadmap to Sub-₹1.50 Voice AI               │
└─────────────────────────────────────────────────────────────────┘
                               │
   ┌───────────────────────────┼───────────────────────────┐
   ▼                           ▼                           ▼
1. Sarvam AI Migration      2. Wire Audio Prompt Cache   3. Pulse < 60s Flow
   • saaras:v4 (₹0.30/m)       • Pre-record static       • Maya prompt:
   • bulbul:v4-flash (₹0.75/m)   greetings & confirmations • Slot confirm in 3 turns
   • Saves ~55% on STT/TTS     • Cuts Cartesia chars 70% • Guarantees 1 pulse (₹0.45)
```

1. **Wire `prompt_audio_cache.py` into the Production Pipeline:**
   * Pre-render and cache static audio frames (welcome greeting, chamber confirmation, cancellation notice).
   * Reduces Cartesia billable characters from ~500 chars down to ~150 chars per call.
2. **Sarvam AI Provider Adapter:**
   * Deploy native Indian STT (`saaras:v4` @ ₹0.30/min) and TTS (`bulbul:v4-flash` @ ₹0.75/min).
   * Drops STT+TTS spend from ₹3.33/min down to **₹1.05/min**.
3. **Dialogue Flow Optimization for 1-Pulse Completion (<60s):**
   * Structure Maya's prompt to finalize doctor and slot selection within 3 conversational turns.
   * Keeps total call duration under 55 seconds, ensuring every booking costs exactly **1 carrier pulse (₹0.45)**.
