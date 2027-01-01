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

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read `antislop.md` (core) and then the skill for the task:
- UI / visual: `skills/antislop-ui/SKILL.md`
- Copy & text: `skills/antislop-copywriting/SKILL.md`
- People: `skills/antislop-human/SKILL.md`
- Mobile / responsive: `skills/antislop-layoutmobile/SKILL.md`
- Code comments: `skills/antislop-code/SKILL.md`
- Pixel clone or measured design spec: `skills/antislop-pixel/SKILL.md`
Before starting UI, web, copy, or code comment work, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice. For a task with no UI, copy, interface, or comment surface, do not load or apply antislop and do not ask the mode question.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: download `antislop.md` again, or run `npx antislop-ai --update` if it was installed as skill folders.
<!-- antislop:end -->
