# Release Knowledge Record: `2027-01-02-copilot-page-context`

- **Date:** 2027-01-02
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Page-Context-Aware Clinic Copilot (`app/api/clinic-copilot/route.ts`, `components/omni-relay-guide.tsx`, `lib/copilot/error-explainer.ts`):** Passes sanitized active `/app/*` pathname into Copilot so operators and doctors can ask about the screen they are on (~10 tokens/call).
- **₹0 Instant Fast-Path for Known Meta & Ops Error Codes:** Reuses `whatsappFailure()` from `lib/whatsapp-delivery.ts` (e.g., `131026`, `131047`, `132001`, `190`) plus common clinic codes (`wallet_low`, `whatsapp_not_live`, `voice_quota_exhausted`) to return crisp 3-part plain-English explanations immediately without calling Gemini (while letting patient lookup / count / follow-up questions pass through to Gemini + live tools).
- **Broadened `operational_events` Visibility (`lib/copilot/clinic-tools.ts`):** `get_action_centre_and_ops_summary` now includes up to 12 unresolved `operational_events` across all sources (strictly gated to `isOwnerOrAdmin`) enriched with plain-English `knownExplanation` metadata.
- **Team Operations `Ask Copilot` Button (`app/app/team/team-operations.tsx`):** Added `<AskCopilotButton />` on each Operations Health alert row passing structured `errorCode` and `eventSource`.

## Safe Operating Limits
- Zero patient data, credentials, or raw DOM HTML sent to LLMs.
- Unresolved clinic-wide `operational_events` remain strictly hidden from `member` and visiting-doctor roles.

## Verification Performed
- `npx tsc --noEmit` (`TSC_EXIT=0`), `npx tsx --test tests/*.test.ts` (56/56 PASS), and `npm run knowledge:release-gate`.
