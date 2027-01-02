# Release Knowledge Record: `2027-01-02-copilot-slice1-ai-home`

- **Date:** 2027-01-02
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **AI-First `/app` Command Center (`S1-T1`, `S1-T2`):** Added pure SQL morning snapshot (`lib/copilot/morning-snapshot.ts`) and `<AiCommandHome />` (`components/dashboard/ai-command-home.tsx`) with `✕ Classic CRM` toggle (role-aware default per `userId`/`orgId`/`role`: Owner/Admin → AI Home, Reception → Classic CRM, Visiting Doctor stays on `/app/my-chambers`). Zero LLM calls on open; separates `onlinePaid`, `payAtClinicExpected`, `collected`, `pending`, and `refunded`; groups duplicate `operational_events`; explicitly surfaces `partialErrors` instead of showing fake zeros.
- **Billing Top-Up Deep Link & Production Minimum (`S1-T3`):** Wired `/app/billing?action=topup&amount=1000&source=copilot` scroll/pre-select/highlight + closed-loop confirmation copy in `app/app/billing/page.tsx` & `active-wallet.tsx`. Enforced **₹1,000 minimum in production** (`₹10` retained in test/sandbox mode) in `app/api/billing/razorpay-topup/route.ts`.
- **Self-Explaining Alert Surfaces (`S1-T4`):** Added Zero-PHI `<AskCopilotButton />` to `app/app/operations/page.tsx`, `app/app/integrations/whatsapp-connect.tsx`, and `app/app/error.tsx`.
- **Campaign Upload Copy Truth Fix (`S1-T5`):** Updated `app/app/campaigns/campaign-workspace.tsx` from misleading `100MB`/`5MB` to match the live `10 MB` server/bucket limit in `app/api/campaigns/upload/route.ts`.

## Safe Operating Limits
- Zero DB migrations applied in Slice 1 (expand-only workflow engine reserved for Slice 3).
- No autonomous card/wallet charges: Owners confirm checkout manually, and balance updates only after verified gateway webhook reconciliation.
- Strict role-based RSC scoping: `member` accounts receive zeroed revenue/wallet/operational alert data and cannot access `/app/billing`.
- Production Cashfree `returnUrl`/`notifyUrl` origins are strictly pinned to `NEXT_PUBLIC_APP_URL` / exact HTTPS allowlist (no wildcard `.vercel.app`).
- Failed SQL reads never masquerade as `0`.

## Verification Performed
- `npx tsc --noEmit` (`TSC_EXIT=0`).
- `npx tsx --test tests/*.test.ts` (**58/58 passed, 0 failed**, including `no_show` exclusion, `feeInr` math, and `member` role zeroing).
- Dual Santa Method Round 2 audit: `code-reviewer` **`GO`** + `security-reviewer` **`GO`**.
- `npm run knowledge:release-gate` verified on commit.
- Note (`R-35`): Live authenticated browser click-through was not run from CLI; verify `/app` AI Home toggle and `/app/billing?action=topup&amount=1000&source=copilot` in production after Vercel deploys.
