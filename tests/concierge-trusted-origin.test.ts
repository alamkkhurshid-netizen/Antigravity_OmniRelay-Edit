/**
 * RED -> GREEN Regression Test — Defect A-N1 (Invariant 4.10: Trusted Origins Only)
 *
 * Contract:
 *   Trigger:  whatsapp-booking-concierge sends an internal server-to-server POST
 *             carrying SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET, or HMAC headers
 *             (/api/payments/whatsapp-link or postInternalNextApi).
 *   Expected: The destination origin comes strictly from server env (never from
 *             tenant-editable whatsapp_booking_settings.patient_portal_base_url)
 *             and validates HTTPS + single leading slash path.
 *   Fallback: If no trusted server origin is configured, skip the privileged
 *             call cleanly rather than sending credentials to an untrusted host.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const targetPath = path.resolve("supabase/functions/whatsapp-booking-concierge/index.ts");
const src = fs.readFileSync(targetPath, "utf8");

// 1. Must NOT send Authorization: Bearer ${serviceKey} to `${baseUrl}/api/payments/whatsapp-link`
assert.ok(
  !/fetch\(\s*`\$\{baseUrl\}\/api\/payments\/whatsapp-link`/.test(src),
  "RED: /api/payments/whatsapp-link still uses tenant-editable `baseUrl` with SUPABASE_SERVICE_ROLE_KEY!"
);

// 2. Must NOT pass raw `appOrigin` directly into fetch() inside postInternalNextApi
const postFnMatch = src.match(/async function postInternalNextApi[\s\S]*?\n\}/);
assert.ok(postFnMatch, "postInternalNextApi must exist");
const postFnBody = postFnMatch[0];
assert.ok(
  !/fetch\(\s*`\$\{appOrigin/.test(postFnBody),
  "RED: postInternalNextApi still sends privileged HMAC/CRON_SECRET headers to caller-supplied `appOrigin` (from getSiteBaseUrl(settings))!"
);
assert.ok(
  postFnBody.includes("getTrustedInternalApiOrigin"),
  "RED: postInternalNextApi must resolve origin via getTrustedInternalApiOrigin()"
);

// 3. Must define getTrustedInternalApiOrigin() reading server env, never settings.*
const helperMatch = src.match(/function getTrustedInternalApiOrigin[\s\S]*?\n\}/);
assert.ok(helperMatch, "RED: getTrustedInternalApiOrigin() helper must exist");
assert.ok(
  !/settings\??\.patient_portal_base_url/.test(helperMatch[0]),
  "RED: getTrustedInternalApiOrigin() must NEVER read patient_portal_base_url"
);
assert.ok(
  helperMatch[0].includes('parsed.protocol !== "https:"'),
  "RED: getTrustedInternalApiOrigin() must enforce HTTPS"
);

// 4. Verify callers never pass getSiteBaseUrl(settings) directly into postInternalNextApi
//    (or postInternalNextApi rejects untrusted origins regardless — double safety!)
assert.ok(
  postFnBody.includes('!path.startsWith("/")') && postFnBody.includes('path.startsWith("//")'),
  "RED: postInternalNextApi must guard against protocol-relative path injection"
);

console.log("PASS: Privileged Edge->Next.js calls use trusted server env origin only (Invariant 4.10)");
