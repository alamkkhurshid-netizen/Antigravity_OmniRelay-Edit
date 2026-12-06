# Synthycon Voice Engine Audit & Continuous Learning Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the automated weekly & on-demand Synthycon Voice Engine Audit Loop across Supabase, `Omnirelay-main` (`/app/agents`, `/oem/voice-audit`, Email/WhatsApp 1-click confirmation), and `omnirelay-voice` (live dynamic FAQs, doctor aliases, diagnostic prep rules, and global platform rules).

**Architecture:** A 3-stage audit funnel (`Stage 1` deterministic screener → `Stage 2` per-clinic LLM evaluator → `Stage 3` anonymized fleet aggregator) stores weekly scorecards and schema-validated improvement patches in Supabase. Clinics approve Track 2 suggestions in `/app/agents` or via a scanner-safe Email/WhatsApp link (`GET` preview → `POST` deploy) which writes to `voice_agent_configs` with rollback snapshots; OEM operators control Track 1 global rules in `/oem/voice-audit` (`platform_voice_rules`) and export Antigravity Fix Briefs for core code changes.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript, Zod), Supabase (PostgreSQL + RLS), Python FastAPI (`omnirelay-voice`), Gemini/Groq structured JSON evaluation, `node:test`, `pytest`.

**Spec:** [2026-12-06-synthycon-voice-audit-loop-design.md](file:///c:/Users/khurs/OneDrive/Desktop/Antigravity_Omnirelay/Omnirelay-main/docs/superpowers/specs/2026-12-06-synthycon-voice-audit-loop-design.md)

## Global Constraints

- Preserve backward compatibility with `voice_agent_configs` (`operating_hours._persona_settings` JSONB fallback).
- Schema-validate all `proposed_patch` payloads via strict Zod allowlist (`custom_faqs`, `doctor_aliases`, `diagnostic_prep_rules`, `greeting_message`, `followup_language_mode`, `sales_packages`); reject arbitrary keys or HTML/control characters.
- Magic approval links MUST be prefetch/scanner-safe: `GET` renders preview only; `POST` mutates `voice_agent_configs` and consumes `approval_token`.
- Keep per-clinic LLM audit bounded (`<= 40` flagged/sampled redacted transcripts per clinic per weekly run).
- Zero raw patient PII inside `voice_audit_global_proposals` or `platform_voice_rules`.
- `omnirelay-voice` caches `platform_voice_rules` and tenant configs for `60s` so live call setup adds `< 10ms`.

## Review Focus

1. Email/WhatsApp link-preview bots hitting `GET /voice-audit/approve?token=...` must NEVER trigger live config mutations or consume the token.
2. Expired, tampered, or already-consumed `approval_token` returns a clear `400/410` UI state without leaking org data.
3. Rolling back an applied suggestion restores the exact `previous_snapshot` inside `voice_agent_configs._persona_settings` without wiping unrelated settings.
4. Weekly Stage 1/Stage 2 runner skips clinics with `0` calls cleanly and never fails the entire 100-clinic batch if one clinic's LLM call errors.
5. `omnirelay-voice` handles empty or missing `platform_voice_rules` / `custom_faqs` gracefully with zero call startup errors.

---

### Task 1: Supabase Migration & Patch Validator Schema

**Files:**
- Create: `Omnirelay-main/supabase/migrations/20261206010000_synthycon_voice_audit_loop.sql`
- Create: `Omnirelay-main/lib/voice/audit-schema.ts`
- Test: `Omnirelay-main/tests/voice-audit-schema.test.mjs`

- [ ] **Step 1: Write failing unit tests for Zod allowlist & snapshot patch validation** in `Omnirelay-main/tests/voice-audit-schema.test.mjs` covering valid `custom_faqs`/`diagnostic_prep_rules`/`doctor_aliases`, rejection of unknown keys (`__proto__`, `system_override`), HTML stripping, and rollback snapshot merge.
- [ ] **Step 2: Run test to verify it fails:** `cd Omnirelay-main && node --test tests/voice-audit-schema.test.mjs`
- [ ] **Step 3: Create migration `20261206010000_synthycon_voice_audit_loop.sql`** defining `voice_audit_runs`, `voice_clinic_weekly_audits`, `voice_audit_suggestions`, `voice_audit_global_proposals`, `platform_voice_rules`, indexes, and RLS (`private.is_organization_member` for clinic reads, `is_oem_operator()` / `service_role` for global rules).
- [ ] **Step 4: Implement `lib/voice/audit-schema.ts`** exporting `VoicePatchSchema`, `sanitizeAuditPatch()`, `applyPatchToPersonaSettings()`, and `rollbackPersonaSettings()`.
- [ ] **Step 5: Run tests (`node --test tests/voice-audit-schema.test.mjs`) and verify pass; commit.**

---

### Task 2: 3-Stage Weekly Audit Engine & Cron Route

**Files:**
- Create: `Omnirelay-main/lib/voice/audit-engine.ts`
- Create: `Omnirelay-main/app/api/cron/voice-audit/route.ts`
- Modify: `Omnirelay-main/vercel.json` (add `"path": "/api/cron/voice-audit", "schedule": "30 20 * * 6"`)
- Test: `Omnirelay-main/tests/voice-audit-engine.test.mjs`

- [ ] **Step 1: Write failing tests** for Stage 1 deterministic signal screening (hangup rate, latency spikes `> 1800ms`, negative feedback, `<= 40` transcript cap, `red`/`amber`/`green` tier scoring) and Stage 3 global aggregation (`>= 3` clinics threshold, zero PII leakage).
- [ ] **Step 2: Run `node --test tests/voice-audit-engine.test.mjs` and confirm failure.**
- [ ] **Step 3: Implement `lib/voice/audit-engine.ts`**:
  - `screenClinicWeeklyCalls(admin, orgId, sinceIso, untilIso)`
  - `evaluateClinicAuditWithAI(clinicInput)` (structured JSON output validated through `sanitizeAuditPatch`, graceful heuristic fallback if LLM key unavailable)
  - `aggregateGlobalProposals(clinicAudits)` (outputs Track 1A `global_config` and Track 1B `code_fix` Antigravity briefs)
  - `runVoiceAuditPipeline({ scope, organizationId? })` (writes `voice_audit_runs`, `voice_clinic_weekly_audits`, `voice_audit_suggestions`, `voice_audit_global_proposals`, and inserts `/oem/alerts` notifications for `red` tier clinics).
- [ ] **Step 4: Implement `app/api/cron/voice-audit/route.ts`** (verified via `CRON_SECRET`) and register schedule in `vercel.json`.
- [ ] **Step 5: Run tests and verify pass; commit.**

---

### Task 3: Clinic & OEM Audit APIs + Scanner-Safe Email/WhatsApp Approval

**Files:**
- Create: `Omnirelay-main/app/api/voice/audit/route.ts` (`GET` clinic audit + suggestions; `POST` manual 7-day audit trigger / approve / dismiss / rollback)
- Create: `Omnirelay-main/app/api/voice/audit/approve/route.ts` (`POST` token-based approval applying `proposed_patch` + saving `previous_snapshot`)
- Create: `Omnirelay-main/app/voice-audit/approve/page.tsx` (scanner-safe confirmation UI: `GET` previews, button submits `POST`)
- Create: `Omnirelay-main/lib/voice/audit-digest.ts` (weekly Email via `lib/email` + WhatsApp digest builder for Tier A/B/C)
- Create: `Omnirelay-main/app/api/oem/voice-audit/route.ts` (`GET` fleet leaderboard + Track 1 proposals; `POST` run fleet audit, deploy Track 1A to `platform_voice_rules`, or mark Track 1B exported)
- Test: `Omnirelay-main/tests/voice-audit-routes.test.mjs`

- [ ] **Step 1: Write failing tests** verifying RBAC (`owner`/`admin`/`doctor` on clinic actions, `is_oem_operator` on OEM actions), scanner-safe `GET` vs `POST` token approval, expiry handling, and rollback snapshot restoration.
- [ ] **Step 2: Run test to verify failure.**
- [ ] **Step 3: Implement the API routes, `/voice-audit/approve` confirmation page, and digest sender.**
- [ ] **Step 4: Run `node --test tests/voice-audit-routes.test.mjs` + `npm run typecheck` check on modified files; commit.**

---

### Task 4: Client Analytics UI (`/app/agents`) & OEM Control Plane (`/oem/voice-audit`)

**Files:**
- Create: `Omnirelay-main/app/app/agents/voice-audit-panel.tsx`
- Modify: `Omnirelay-main/app/app/agents/voice-dashboard.tsx` (embed `VoiceAuditPanel` in client Voice AI Analytics view)
- Create: `Omnirelay-main/app/oem/voice-audit/page.tsx`
- Create: `Omnirelay-main/components/oem/oem-voice-audit-client.tsx`
- Modify: `Omnirelay-main/app/oem/layout.tsx` (add `Voice Audit` link to OEM sidebar)

- [ ] **Step 1: Build `VoiceAuditPanel`** showing weekly Quality Score (`0–100`), risk badge, unmet patient demands, Pending AI Tune-Up cards (`Approve & Push Live` / `Dismiss`), Applied History (`Undo / Rollback`), and `Run 7-Day Audit` button.
- [ ] **Step 2: Integrate `VoiceAuditPanel`** cleanly into `voice-dashboard.tsx`.
- [ ] **Step 3: Build `/oem/voice-audit`** with Fleet Leaderboard (all clinics sorted Red-first), Track 1A Global Rule deployer (`Approve & Deploy Globally`), Track 1B (`Copy Antigravity Fix Brief`), and `Run Fleet Audit Now` trigger; add link in `app/oem/layout.tsx`.
- [ ] **Step 4: Verify TypeScript compilation cleanly on all new/edited components; commit.**

---

### Task 5: Live Voice Runtime Sync in `omnirelay-voice`

**Files:**
- Modify: `omnirelay-voice/tools/supabase_client.py` (add cached `get_platform_voice_rules()` with `60s` TTL)
- Modify: `omnirelay-voice/tools/tenant_registry.py` (preserve `custom_faqs`, `doctor_aliases`, `diagnostic_prep_rules` in `register_tenant_config()`)
- Modify: `omnirelay-voice/agents/agent_router.py` (inject clinic `custom_faqs`, `diagnostic_prep_rules`, and `global_prompt_addenda` into dynamic prompts)
- Modify: `omnirelay-voice/pipeline/factory.py` (merge `doctor_aliases` + `global_keyterms` into STT hints)
- Test: `omnirelay-voice/tests/test_voice_audit_runtime_sync.py`

- [ ] **Step 1: Write failing pytest tests** verifying `custom_faqs`, `diagnostic_prep_rules`, `doctor_aliases`, and `platform_voice_rules` (`global_keyterms` + `global_prompt_addenda`) flow into `AgentRouter` and pipeline STT hints, and degrade gracefully when empty.
- [ ] **Step 2: Run `.venv\Scripts\python.exe -m pytest tests/test_voice_audit_runtime_sync.py -v --noconftest` to confirm failure.**
- [ ] **Step 3: Implement `get_platform_voice_rules()` (`60s` cache), `tenant_registry` fields, prompt injection in `agent_router.py`, and keyterm merge in `factory.py`.**
- [ ] **Step 4: Run full verification suites across both `omnirelay-voice` and `Omnirelay-main`; commit.**
