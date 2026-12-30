import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get("organizationId") || "";
  const locationId = searchParams.get("locationId") || "";

  if (!UUID_RE.test(organizationId) || !UUID_RE.test(locationId)) {
    return NextResponse.json({ error: "Valid organizationId and locationId are required" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized: Please sign in" }, { status: 401 });
  }

  const { data: isMember, error: memberError } = await supabase.rpc("is_organization_member", {
    target_organization_id: organizationId,
    minimum_role: "admin",
  });
  if (memberError) {
    return NextResponse.json({ error: "Authorization service unavailable" }, { status: 503 });
  }
  if (!isMember) {
    return NextResponse.json({ error: "Forbidden: Admin privileges required" }, { status: 403 });
  }

  const adminClient = createAdminClient();
  const { data: ownedLocation } = await adminClient
    .from("business_locations")
    .select("id")
    .eq("id", locationId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!ownedLocation) {
    return NextResponse.json({ error: "Location does not belong to this organization" }, { status: 403 });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "Google OAuth is not configured on this server." }, { status: 500 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const redirectUri = `${baseUrl}/api/auth/gbp/callback`;

  const statePayload = {
    organizationId,
    locationId,
    userId: user.id,
    provider: "google_gbp",
    nonce: crypto.randomUUID(),
    exp: Date.now() + 10 * 60 * 1000,
  };

  const payloadB64 = Buffer.from(JSON.stringify(statePayload)).toString("base64url");
  const signature = crypto.createHmac("sha256", clientSecret).update(payloadB64).digest("hex");
  const signedState = `${payloadB64}.${signature}`;

  const { error: nonceInsertError } = await adminClient.from("oauth_nonces").insert({
    nonce: statePayload.nonce,
    user_id: user.id,
    organization_id: organizationId,
    resource_id: locationId,
    provider: "google_gbp",
    expires_at: new Date(statePayload.exp).toISOString(),
  });

  if (nonceInsertError) {
    return NextResponse.json({ error: "Failed to initialize secure authorization session" }, { status: 500 });
  }

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.append("client_id", clientId);
  authUrl.searchParams.append("redirect_uri", redirectUri);
  authUrl.searchParams.append("response_type", "code");
  authUrl.searchParams.append("scope", "https://www.googleapis.com/auth/business.manage");
  authUrl.searchParams.append("access_type", "offline");
  authUrl.searchParams.append("prompt", "consent");
  authUrl.searchParams.append("state", signedState);

  return NextResponse.redirect(authUrl.toString());
}
