import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";

function encryptToken(raw: string, secret: string): string {
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const stateStr = searchParams.get("state");
  const error = searchParams.get("error");
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

  if (error) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=gbp_auth_failed`);
  }
  if (!code || !stateStr) {
    return NextResponse.json({ error: "Missing code or state" }, { status: 400 });
  }

  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = `${baseUrl}/api/auth/gbp/callback`;
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "Google OAuth is not configured on this server." }, { status: 500 });
  }

  const [payloadB64, signature] = stateStr.split(".");
  if (!payloadB64 || !signature) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=invalid_state`);
  }

  const expectedSig = crypto.createHmac("sha256", clientSecret).update(payloadB64).digest("hex");
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=tampered_state`);
  }

  let state: { organizationId: string; locationId: string; userId: string; provider?: string; nonce: string; exp: number };
  try {
    state = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=corrupt_state`);
  }

  if (
    state.provider !== "google_gbp" ||
    !UUID_RE.test(state.organizationId) ||
    !UUID_RE.test(state.locationId) ||
    !state.exp ||
    Date.now() > state.exp
  ) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=state_expired`);
  }

  const sessionSupabase = await createClient();
  const { data: { user: activeUser } } = await sessionSupabase.auth.getUser();
  if (!activeUser || activeUser.id !== state.userId) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=session_mismatch`);
  }

  const adminClient = createAdminClient();
  const { data: nonceRow } = await adminClient
    .from("oauth_nonces")
    .select("provider, resource_id")
    .eq("nonce", state.nonce)
    .eq("user_id", state.userId)
    .eq("organization_id", state.organizationId)
    .maybeSingle();

  if (!nonceRow || nonceRow.provider !== "google_gbp" || nonceRow.resource_id !== state.locationId) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=invalid_nonce_provider`);
  }

  const { data: consumedSuccessfully, error: nonceRpcError } = await adminClient.rpc("consume_oauth_nonce", {
    p_nonce: state.nonce,
    p_user_id: state.userId,
    p_org_id: state.organizationId,
  });
  if (nonceRpcError || !consumedSuccessfully) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=replay_detected`);
  }

  const [{ data: memberRecord, error: memberErr }, { data: ownedLoc }] = await Promise.all([
    adminClient
      .from("agents")
      .select("id, extra")
      .eq("organization_id", state.organizationId)
      .eq("user_id", state.userId)
      .maybeSingle(),
    adminClient
      .from("business_locations")
      .select("id")
      .eq("id", state.locationId)
      .eq("organization_id", state.organizationId)
      .maybeSingle(),
  ]);

  const extra = (memberRecord?.extra as Record<string, any>) || {};
  const role = extra.role || "member";
  const status = extra.status || "active";
  const isAdmin = !memberErr && memberRecord && status === "active" && (role === "admin" || role === "owner");
  if (!isAdmin || !ownedLoc) {
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=unauthorized_tenant`);
  }

  try {
    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    if (!tokenRes.ok) {
      throw new Error("Token exchange failed");
    }

    const tokenData = await tokenRes.json();
    const { data: existing, error: existingErr } = await adminClient
      .from("gbp_connections")
      .select("id, refresh_token_encrypted")
      .eq("organization_id", state.organizationId)
      .eq("location_id", state.locationId)
      .maybeSingle();

    if (existingErr) throw existingErr;

    const encSecret = process.env.OAUTH_ENCRYPTION_KEY || clientSecret;
    const encryptedRefresh = tokenData.refresh_token
      ? encryptToken(String(tokenData.refresh_token), encSecret)
      : existing?.refresh_token_encrypted || null;
    const nowIso = new Date().toISOString();

    if (existing) {
      const { error: updateErr } = await adminClient
        .from("gbp_connections")
        .update({
          api_status: "pending_approval",
          refresh_token_encrypted: encryptedRefresh,
          last_synced_at: nowIso,
          last_error: null,
          connected_by: state.userId,
          updated_at: nowIso,
        })
        .eq("id", existing.id);
      if (updateErr) throw updateErr;
    } else {
      const { error: insertErr } = await adminClient.from("gbp_connections").insert({
        organization_id: state.organizationId,
        location_id: state.locationId,
        api_status: "pending_approval",
        refresh_token_encrypted: encryptedRefresh,
        last_synced_at: nowIso,
        connected_by: state.userId,
      });
      if (insertErr) throw insertErr;
    }

    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&success=gbp_connected`);
  } catch (err) {
    console.error("[GBP OAuth] Failed storing connection:", err);
    return NextResponse.redirect(`${baseUrl}/app/reviews?tab=gbp&error=gbp_store_failed`);
  }
}
