import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  mapMetaTemplateStatus,
  resolveClinicWhatsAppCredentials,
} from "../lib/whatsapp/meta-template-sync";

function makeMockAdmin(opts: {
  addr?: Record<string, unknown> | null;
  conn?: Record<string, unknown> | null;
  vaultToken?: string | null;
}): SupabaseClient {
  const makeQuery = (row: Record<string, unknown> | null) => ({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    in() {
      return this;
    },
    order() {
      return this;
    },
    limit() {
      return this;
    },
    maybeSingle: async () => ({ data: row, error: null }),
  });

  return {
    from(table: string) {
      if (table === "organizations_addresses") return makeQuery(opts.addr ?? null);
      if (table === "channel_connections") return makeQuery(opts.conn ?? null);
      return makeQuery(null);
    },
    rpc: async () => ({ data: opts.vaultToken ?? null, error: null }),
  } as unknown as SupabaseClient;
}

test("resolveClinicWhatsAppCredentials rejects path-traversal phoneNumberId and wabaId at source", async () => {
  const badPhone = await resolveClinicWhatsAppCredentials(
    makeMockAdmin({
      addr: { address: "12345/../../me", extra: { waba_id: "987654321098", access_token: "tok" } },
    }),
    "org-1"
  );
  assert.equal(badPhone, null);

  const badWaba = await resolveClinicWhatsAppCredentials(
    makeMockAdmin({
      addr: { address: "123456789012345", extra: { waba_id: "bad/waba?x=1", access_token: "tok" } },
    }),
    "org-1",
    { requireWabaId: true }
  );
  assert.equal(badWaba, null);

  const badOptionalWaba = await resolveClinicWhatsAppCredentials(
    makeMockAdmin({
      addr: { address: "123456789012345", extra: { waba_id: "bad/waba?x=1", access_token: "tok" } },
    }),
    "org-1",
    { requireWabaId: false }
  );
  assert.equal(badOptionalWaba, null);

  const whitespaceAddrFallback = await resolveClinicWhatsAppCredentials(
    makeMockAdmin({
      addr: { address: "   ", extra: { waba_id: "", access_token: "tok-safe" } },
      conn: { external_phone_number_id: "123456789012345", external_account_id: "987654321098" },
    }),
    "org-1",
    { requireWabaId: true }
  );
  assert.ok(whitespaceAddrFallback);
  assert.equal(whitespaceAddrFallback.phoneNumberId, "123456789012345");
  assert.equal(whitespaceAddrFallback.wabaId, "987654321098");

  const okNoWaba = await resolveClinicWhatsAppCredentials(
    makeMockAdmin({
      addr: { address: "123456789012345", extra: { waba_id: "", access_token: "tok-safe" } },
    }),
    "org-1",
    { requireWabaId: false }
  );
  assert.ok(okNoWaba);
  assert.equal(okNoWaba.phoneNumberId, "123456789012345");
});

test("resolveClinicWhatsAppCredentials normalizes malicious graph_api_version and env fallback safely", async () => {
  const prevEnv = process.env.WHATSAPP_CLOUD_API_VERSION;
  try {
    process.env.WHATSAPP_CLOUD_API_VERSION = "v999.0/evil";
    const fromEnv = await resolveClinicWhatsAppCredentials(
      makeMockAdmin({
        addr: {
          address: "123456789012345",
          extra: { waba_id: "987654321098" },
        },
        vaultToken: "vault-env-tok",
      }),
      "org-1"
    );
    assert.ok(fromEnv);
    assert.equal(fromEnv.graphVersion, "v24.0");
  } finally {
    if (prevEnv === undefined) delete process.env.WHATSAPP_CLOUD_API_VERSION;
    else process.env.WHATSAPP_CLOUD_API_VERSION = prevEnv;
  }

  const res = await resolveClinicWhatsAppCredentials(
    makeMockAdmin({
      addr: {
        address: "123456789012345",
        extra: { waba_id: "987654321098", graph_api_version: "v999.0/evil" },
      },
      vaultToken: "vault-tok-123",
    }),
    "org-1"
  );
  assert.ok(res);
  assert.equal(res.graphVersion, "v24.0");
  assert.equal(res.accessToken, "vault-tok-123");
});

test("mapMetaTemplateStatus maps Meta statuses canonically", () => {
  assert.equal(mapMetaTemplateStatus("APPROVED"), "approved");
  assert.equal(mapMetaTemplateStatus("REJECTED"), "rejected");
  assert.equal(mapMetaTemplateStatus("DISABLED"), "rejected");
  assert.equal(mapMetaTemplateStatus("LIMIT_EXCEEDED"), "rejected");
  assert.equal(mapMetaTemplateStatus("PAUSED"), "paused");
  assert.equal(mapMetaTemplateStatus("PENDING"), "submitted");
  assert.equal(mapMetaTemplateStatus(""), "submitted");
});

test("AppShell compact Trial/KYC banners preserve role='status', CTA hrefs, wrapping & critical mobile detail", () => {
  const src = readFileSync(path.join(process.cwd(), "components/app-shell.tsx"), "utf8");
  const statusMatches = src.match(/role="status"/g) ?? [];
  assert.ok(statusMatches.length >= 2);
  assert.match(src, /href=\{trialBanner\.href\}/);
  assert.match(src, /href=\{kycBanner\.href\}/);
  assert.match(src, /min-w-0 break-words text-xs font-bold/);
  assert.match(src, /trialBanner\.level === "past_due" \|\| trialBanner\.level === "expired"/);
  assert.match(src, /kycBanner\.level === "critical"\s*\?\s*"w-full leading-snug md:w-auto md:truncate"/);
});
