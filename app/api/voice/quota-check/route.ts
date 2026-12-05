import { NextRequest, NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { timingSafeTokenEqual } from "@/lib/voice/security";

export const dynamic = "force-dynamic";

function isVoiceEngineAuthorized(req: NextRequest): boolean {
  const authHeader = req.headers.get("authorization") || req.headers.get("x-api-key") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const apiKey = process.env.VOICE_ENGINE_API_KEY || process.env.OMNIRELAY_VOICE_API_KEY;
  return timingSafeTokenEqual(token, apiKey);
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    let orgId = url.searchParams.get("organization_id") || url.searchParams.get("org_id") || "";

    if (!isVoiceEngineAuthorized(req)) {
      const { supabase, organization } = await getWorkspace();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !organization) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      orgId = organization.id;
    }

    if (!orgId) {
      return NextResponse.json({ error: "organization_id is required" }, { status: 400 });
    }

    const status = await getVoiceQuotaStatus(orgId);
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
