# Release Knowledge Record: `2027-01-02-maya-sales-and-ask-copilot`

- **Date:** 2027-01-02
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Action Centre Zero-PHI `Ask Copilot` Button (`3a99dd2`):** Reusable `<AskCopilotButton />`, strict Zero-PHI sanitizer/allowlist (`lib/copilot/ask-copilot-event.ts`), unclipped keyboard-accessible `⋯` menu for `Reject & Train`, Clinic Core Product Guide fallback, and read-only `explainAlert` mode (`propose_*` stripped + `<untrusted_alert_data>` tags).
- **Maya Website AI Sales Consultant & Knowledge Desk:** Deterministic plan & 0% markup WhatsApp cost calculator (`lib/ai/public-plan-calculator.ts`), verified live public route sync in `lib/ai/synthycon-public-rag.ts`, fixed GEO add-on parity in `lib/ai/sales-rag-50.json`, and hardened `app/api/public-voice-concierge/route.ts` (sentence-boundary clipping, history/lang validation, formatted-phone redaction, global LLM/STT/TTS caps, MIME & origin guards, anti-injection & controls-aligned compliance rules).

## Safe Operating Limits
- Zero patient data, credentials, or production tokens included.
- Clinic Copilot checks wallet balances and directs owners to `/app/billing` — it never charges cards or recharges wallets autonomously.
- Website concierge aligns messaging with DPDP, HIPAA, ISO 27001, and SOC 2 security controls without claiming formal certification or BAA.

## Verification Performed
- `npx tsc --noEmit` (`TSC_EXIT=0`), `npx tsx --test tests/*.test.ts` (53/53 PASS, including live `app/.../page.tsx` route parity and `monthly`/`comma`/Turn-2 sizing assertions), Round 1 dual audit (`code-reviewer` + `security-reviewer`) + Round 2 `code-reviewer` blocker (`latest[3]`) fixed and verified (Round 2 `security-reviewer` hit external 429 quota after Round 1 fixes were applied and verified directly), and `npm run knowledge:release-gate`.
