# OmniRelay / SynthyCon Engineering Discipline

Every code change or SQL migration in this repository MUST follow these mandatory rules before completion or deployment:

## 1. Never Copy-Paste Over Existing SQL Functions Blindly
Before writing `CREATE OR REPLACE FUNCTION` for any existing RPC or trigger (`set_initial_trial_plan`, `activate_saas_subscription`, `upsert_onboarding_state`, `enforce_location_plan_limit`, `complete_workspace_onboarding`, `import_doctor_roster_v2`):
- Read the **latest** migration defining that function completely.
- Diff every column write, return early-exit branch, and exception handler so previously fixed guarantees (`virtual_number`, `whatsapp_booking_settings`, `phone`, `google_review_url`, `mandate_attached`) are never dropped.
- Route shared post-onboarding/activation state syncing through **`private.sync_onboarding_foundation(p_organization_id)`** — never duplicate provisioning across 4 files.

## 2. Single Source of Truth for Shared Config & UI State
- **Plivo DID**: Always resolve through `lib/voice/forwarding.ts` (`resolveSharedPlivoDid()` / `'08031008500'`). Never hardcode `''` or legacy DIDs (`08047283676`, `08047291019`) when activating `voice_agent_configs`.
- **Voice Config Reads**: Any server/page component reading `voice_agent_configs` MUST unpack `operating_hours._persona_settings` consistently with `/api/voice/config` GET.
- **WhatsApp Callback URL**: Always use `getWhatsAppWebhookCallbackUrl()` and validate `https://` for `whatsapp_booking_settings.patient_portal_base_url`.
- **Truthful UI Status**: Never display `"Live"` when `channel_connections.status` is only `"connected"` / `"pending_registration"`.

## 3. No Silent Failure Swallowing on Critical Writes
- Never wrap DB inserts/updates for tenant onboarding, billing, or channel provisioning in bare `catch {}` or `EXCEPTION WHEN OTHERS THEN NULL` unless a secondary fallback guarantees reconciliation or logs an alert to `operational_events`.

## 4. Required Verification Gate (Before Reporting Ready)
Do NOT rely solely on file-regex tests (`assert.match` on source text). Before finishing any PR/task touching SQL, onboarding, billing, WhatsApp, Voice AI, or CRM settings:
1. Run static & contract checks:
   ```powershell
   npm run verify:gate
   ```
2. When local Docker Postgres (`supabase_db_Omnirelay-main`) is available, run the real transactional DB E2E test (`BEGIN ... ROLLBACK`):
   ```powershell
   npm run verify:db-e2e
   ```
3. Run the affected unit tests and `npm run typecheck`. Only report tests as passing after running them on the final code.

## 5. Token & Context Hygiene (No Full-Repo Scans)
- Never scan the entire repository or run recursive searches across `node_modules/`, `.next/`, `dist/`, `build/`, `.turbo/`, `.vercel/`, `coverage/`, `*.tsbuildinfo`, or hidden directories (enforced via `.geminiignore`).
- Rely on the session summary and only read the exact files and line ranges needed for the active task (`StartLine`/`EndLine` slices). Use targeted symbol searches inside specific subdirectories, or ask the user if context from an outside file is needed.
