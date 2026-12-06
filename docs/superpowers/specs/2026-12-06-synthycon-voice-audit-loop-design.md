# Synthycon Voice Engine Audit & Continuous Learning Loop — Design Specification

**Date:** 2026-12-06
**Owner:** Synthycon / OmniRelay Platform
**Status:** Draft — Pending Approval

---

## 1. Intent & Why

Indian clinics, diagnostic centers, and healthcare SMBs lose bookings and patient trust when voice AI agents miss clinic-specific details (e.g., Sunday lab timings, home sample collection rules, fasting prep, local test pricing, doctor spelling/aliases) or suffer recurring ASR/latency friction.

Today, `omnirelay-voice` already logs redacted transcripts, outcomes, and latency metrics to `voice_call_logs`, and post-visit feedback to `patient_feedback`. However, there is no automated feedback loop inspecting those weekly calls to turn real patient conversations into live, approved communication upgrades.

This system creates a **closed-loop weekly quality & patient-demand audit engine** serving:
1. **Customers (Clinics & Diagnostic Centers):** Inside `/app/agents` (plus Monday Email/WhatsApp digests), each clinic sees its weekly Voice Quality Score (`0–100`), top drop-off reasons, unmet patient demands, and **1-click Approve** suggestions that sync straight to their live phone line with versioned rollback.
2. **Platform Operator (Synthycon Team):** Inside `/oem/voice-audit`, the operator sees all active clinics ranked by health score, Red-Alert queues for proactive concierge outreach, and **Track 1 Global Upgrades** (both instant global prompt/keyterm pushes and structured code-fix exports for Antigravity IDE).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Run a **3-stage funnel** capable of auditing 100+ active clinics (~30,000 calls/week) cheaply and fast without reading every transcript with an LLM.
- Support **two strict approval tracks**:
  - **Track 1 (Global Platform):** 100% controlled by the Synthycon OEM operator (`is_oem_operator()`).
  - **Track 2 (Clinic-Specific):** Reviewed & approved directly by the clinic (via Email/WhatsApp signed 1-click approve link OR `/app/agents` UI) and pushed live immediately to `voice_agent_configs` with rollback history.
- Dynamically read clinic-approved FAQs, doctor aliases, diagnostic prep rules, and global platform rules inside `omnirelay-voice` (`< 5s` TTL cache) so 90–95% of communication upgrades take effect on the next call **without code deploys or IDE sessions**.
- Export reproducible **Antigravity Fix Briefs** for the remaining ~5–10% structural code bugs.

### Non-Goals
- **No autonomous code generation or auto-deploying Python/TypeScript files** in production.
- **No silent unapproved changes** to a clinic's live medical/operational behavior.
- **No full-time manual concierge calls** required for healthy/low-risk clinics (tiered outreach only calls Red-Alert clinics).

### Anti-Goals
- Never expose raw unredacted patient PII in global Track 1 aggregates (`platform_voice_rules` / cross-tenant OEM views use anonymized counts and patterns only).
- Never trust raw unauthenticated GET/POST links without cryptographically signed one-time/expiring approval tokens (`review/audit` token scoped to `org_id` + `suggestion_id`).

---

## 3. Constraints

- **DPDP & RBAC Compliance:** Transcripts remain scrubbed via `dpdp_redaction` / `sanitizeTranscript`; client approval mutations require workspace `owner`, `admin`, or `doctor` (or signed owner email/WhatsApp token).
- **Schema Compatibility:** Preserve `voice_agent_configs` backward compatibility (`operating_hours._persona_settings` JSONB fallback alongside dedicated columns).
- **Zero-Downtime Latency:** `omnirelay-voice` must cache `platform_voice_rules` and per-clinic `voice_agent_configs` in memory/Redis (short TTL, e.g. 60s) so live call setup adds `< 10ms` overhead.
- **Cost Control at 100-Client Scale:** Stage 1 deterministic SQL/Python filtering runs first; LLM evaluation runs **only** on flagged/sampled calls per clinic (capped at `<= 40` representative transcripts per clinic per week), keeping weekly LLM cost predictable.

---

## 4. Approaches Considered

| Approach | Summary | Trade-Offs | Decision |
|---|---|---|---|
| **Approach 1 (Chosen)** | **Data-Driven Live Tuning + Antigravity Brief Export:** Automated weekly analyzer creates structured suggestions; Track 2 clinic approvals & Track 1A global prompt/vocabulary approvals patch Supabase JSON immediately with rollback; Track 1B code bugs export a copy-ready brief for Antigravity IDE. | Fastest to ship; zero risk of AI breaking live telephony code; 95% of communication upgrades go live in `<5s` without IDE. | **Selected** |
| **Approach 2** | Same as Approach 1 + GitHub Action / automated coding bot opening Draft PRs for Track 1B bugs. | Reduces IDE steps for small code fixes later, but adds CI/bot complexity and PR gating overhead before launch. | Deferred (can layer onto Approach 1 later) |

---

## 5. Architecture & Data Flow

### 5.1 Three-Stage Weekly Audit Funnel
1. **Stage 1 — Deterministic Signal Screener (`weekly` Sunday 02:00 IST + `on-demand` trigger):**
   - Scans last 7 days of `voice_call_logs` and `patient_feedback` per `org_id`.
   - Computes deterministic metrics: `total_calls`, `booking_rate`, `short_hangup_rate` (`duration_seconds < 20`), `transfer_rate`, `avg_turn_latency_ms`, `avg_feedback_rating`, `open_escalations`.
   - Flags candidate calls: `caller_hung_up`, `duration_seconds < 20`, high turn count without booking, `latency_metrics` spikes (`> 1800ms`), `emergency_flag`, or negative `patient_feedback`.
2. **Stage 2 — Clinic Weekly Auditor (LLM Structured Output):**
   - Evaluates up to 40 flagged/sampled redacted transcripts per clinic against that clinic's current `voice_agent_configs`.
   - Produces:
     - `quality_score` (`0–100`) & risk tier (`green >= 80`, `amber 65–79`, `red < 65`)
     - `top_friction_points` (with `call_log_id` evidence)
     - `unmet_patient_intents` (questions callers asked that lacked clinic data)
     - Concrete `voice_audit_suggestions` rows (`custom_faq`, `doctor_alias`, `diagnostic_prep`, `greeting_tweak`, `language_mode`, `sales_package_tweak`, `code_bug_candidate`).
3. **Stage 3 — Fleet-Wide Global Aggregator (Track 1):**
   - Aggregates anonymized recurring failures/vocabulary misses across `>= 3` clinics into `voice_audit_global_proposals`:
     - **Track 1A (`global_config`):** e.g. `global_keyterms` (`CBC`, `HbA1c`, `USG whole abdomen`), `global_prompt_addenda`, silence/VAD tuning hints.
     - **Track 1B (`code_fix`):** e.g. pipeline bugs, audio cutoffs, missing tool integrations → exports an **Antigravity Fix Brief** (Markdown/JSON with failing call patterns, metrics, and target module paths).

### 5.2 Database Schema (New Supabase Migration)
- **`public.voice_audit_runs`**: `id`, `run_scope` (`weekly_cron` | `manual_oem` | `manual_clinic`), `period_start`, `period_end`, `clinics_scanned`, `calls_scanned`, `status`, `created_at`.
- **`public.voice_clinic_weekly_audits`**: `id`, `run_id`, `organization_id`, `quality_score` (`0–100`), `risk_tier` (`green` | `amber` | `red`), `total_calls`, `flagged_calls`, `booking_rate`, `short_hangup_rate`, `avg_latency_ms`, `summary`, `top_friction_points` (JSONB), `unmet_patient_intents` (JSONB), `digest_sent_at`, `created_at`.
- **`public.voice_audit_suggestions`** (Track 2 — Client-Scoped):
  - `id`, `audit_id`, `organization_id`, `track` (`clinic_config`), `category` (`custom_faq` | `doctor_alias` | `diagnostic_prep` | `greeting_tweak` | `language_mode` | `package_tweak`), `title`, `reason`, `evidence_count`, `proposed_patch` (JSONB validated against allowlist), `approval_token` (unique random token), `approval_token_expires_at`, `status` (`pending` | `approved_applied` | `dismissed` | `rolled_back`), `approved_by`, `approved_via` (`dashboard` | `email_link` | `whatsapp_link` | `oem_concierge`), `applied_at`, `previous_snapshot` (JSONB for 1-click rollback).
- **`public.voice_audit_global_proposals`** (Track 1 — OEM Only):
  - `id`, `run_id`, `proposal_type` (`global_config` | `code_fix`), `title`, `affected_clinics_count`, `affected_calls_count`, `anonymized_summary`, `proposed_rule_patch` (JSONB), `antigravity_brief` (TEXT), `status` (`pending` | `approved_deployed` | `exported` | `dismissed`), `approved_by`, `deployed_at`.
- **`public.platform_voice_rules`** (Global Runtime Config Read by `omnirelay-voice`):
  - `id`, `rule_key` (`global_keyterms` | `global_prompt_addenda` | `global_diagnostics_tips`), `rule_value` (JSONB), `version`, `updated_by`, `updated_at`.
- **Extend `voice_agent_configs` / `_persona_settings` JSONB**:
  - `custom_faqs`: `Array<{ question: string; answer: string; category?: string }>`
  - `doctor_aliases`: `Record<string, string[]>`
  - `diagnostic_prep_rules`: `Array<{ test_name: string; prep_instructions: string; home_collection_available?: boolean; home_collection_fee_inr?: number }>`

### 5.3 Live Voice Runtime Sync (`omnirelay-voice`)
- **`tools/supabase_client.py` & `tools/tenant_registry.py`:** Fetch `custom_faqs`, `doctor_aliases`, `diagnostic_prep_rules` from `voice_agent_configs` (`_persona_settings`) and cache `platform_voice_rules` (`60s` TTL).
- **`agents/agent_router.py` & `pipeline/factory.py`:**
  - Append clinic-approved `custom_faqs` and `diagnostic_prep_rules` into the dynamic system prompt for `receptionist`, `triage`, and `sales` personas.
  - Merge `doctor_aliases` + `global_keyterms` into STT `keyterm` hints at pipeline build time.
  - Append `global_prompt_addenda` cleanly to base instructions.

### 5.4 User Surfaces

#### A. Client Analytical Dashboard (`/app/agents` → "Voice Quality & AI Tune-Ups")
- Visible inside existing [AgentsClientView](file:///c:/Users/khurs/OneDrive/Desktop/Antigravity_Omnirelay/Omnirelay-main/app/app/agents/agents-client-view.tsx) alongside Recordings and Feedback Analytics:
  - Weekly Voice Quality Score card (`0–100`), trend, short hangup rate, unmet patient questions list.
  - **Pending AI Improvements** cards showing *"Why Maya suggested this (e.g., 14 callers asked this week)"*, exact diff preview, **[Approve & Push Live]** button, and **[Dismiss]** button.
  - **Applied Changes & Rollback** history showing every live update (`approved_via`, timestamp) with a **1-Click Undo / Rollback** button restoring `previous_snapshot`.
  - **"Run 7-Day Audit"** manual button for the clinic (rate-limited).

#### B. Email / WhatsApp 1-Click Confirmation (`Track 2`)
- Tier B/C clinics receive a clean Monday digest email (via `lib/email`) + WhatsApp summary containing top stats and signed 1-click links:
  - `GET /api/voice/audit/approve?token=...` (verifies unexpired single-use `approval_token`, shows clean confirmation page + **Confirm & Push Live** POST action so link-preview bots/scanners like WhatsApp/Outlook never accidentally trigger mutations on `GET`!).
  - Applying updates `voice_agent_configs` (`_persona_settings`), saves `previous_snapshot`, logs to `oem_audit_events`, and sends confirmation email.
- Tier A (`red` risk `< 65` score) clinics automatically create a high-priority entry in `/oem/alerts` so the Synthycon team calls them before deploying.

#### C. OEM Control Plane (`/oem/voice-audit`)
- New sidebar link under [OemLayout](file:///c:/Users/khurs/OneDrive/Desktop/Antigravity_Omnirelay/Omnirelay-main/app/oem/layout.tsx) gated by `is_oem_operator()`:
  - **Fleet Leaderboard Table:** All 100+ clinics sorted by `quality_score` / `risk_tier` (`Red` first), with 1-click drilldown to clinic friction points & concierge call script.
  - **Track 1A (Global Rules):** Proposals affecting `>= 3` clinics with **[Approve & Deploy Globally]** (writes `platform_voice_rules` + logs to `/oem/audit`).
  - **Track 1B (Core Code Bugs):** Proposals requiring Python/TS changes with **[Copy Antigravity Fix Brief]** (formatted prompt + failing signatures + target files).
  - **"Run Fleet Audit (Last 7 Days)"** button + automated Sunday 2:00 AM IST cron endpoint (`/api/cron/voice-audit`, protected by `CRON_SECRET`).

---

## 6. Security & Safety Guarantees

1. **Prefetch/Scanner-Safe Magic Links:** `GET /api/voice/audit/approve?token=...` renders a lightweight HTML/Next.js confirmation card; actual live deployment happens only on explicit `POST` submit (protecting against WhatsApp/email link-preview crawlers).
2. **Strict JSON Allowlist Validation:** `proposed_patch` is schema-validated (Zod) to allow only safe data keys (`custom_faqs`, `doctor_aliases`, `diagnostic_prep_rules`, `greeting_message`, `followup_language_mode`, `sales_packages`), stripping HTML/control chars and capping length so prompt injection or code execution is impossible.
3. **1-Click Rollback:** Every applied suggestion stores `previous_snapshot` in `voice_audit_suggestions`, enabling instant revert in `/app/agents` or `/oem`.
4. **Tenant Isolation & RLS:** `voice_clinic_weekly_audits` and `voice_audit_suggestions` enforce `private.is_organization_member(organization_id, 'member')` for reads and `owner`/`admin`/`doctor` for mutations; `voice_audit_global_proposals` and `platform_voice_rules` restrict writes strictly to `service_role` / `is_oem_operator()`.

---

## 7. What's Left to the Builder (Next Step After Approval)

Upon approval of this design specification, we will create the step-by-step implementation plan (`writing-plans`) covering:
1. Supabase migration for the 5 audit/rules tables + RLS.
2. Core audit engine (Stage 1 screener + Stage 2 clinic LLM evaluator + Stage 3 fleet aggregator + cron route).
3. Approval/rollback APIs + Email/WhatsApp digest sender + `/voice-audit/approve` confirmation page.
4. Client dashboard panel in `/app/agents` + OEM `/oem/voice-audit` page.
5. `omnirelay-voice` runtime loader (`platform_voice_rules` + `custom_faqs` / `diagnostic_prep_rules` / `doctor_aliases` injection) + full unit/integration tests.
