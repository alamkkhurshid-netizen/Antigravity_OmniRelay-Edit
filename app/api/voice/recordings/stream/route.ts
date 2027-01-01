import { NextRequest, NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import {
  getActorVoiceRole,
  isValidRecordingRelPath,
  recordVoiceTranscriptAccessAudit,
} from "@/lib/voice/security";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { canViewTranscripts } = await getActorVoiceRole(supabase, organization.id, user.id);
    if (!canViewTranscripts) {
      return NextResponse.json(
        { error: "Forbidden: Clinical call recordings are restricted to workspace owners and doctors." },
        { status: 403 }
      );
    }

    const relPath = request.nextUrl.searchParams.get("path")?.trim() || "";
    if (!isValidRecordingRelPath(relPath, organization.id)) {
      return NextResponse.json({ error: "Invalid or forbidden recording path" }, { status: 403 });
    }

    const { data: recRow } = await supabase
      .from("voice_call_logs")
      .select("id")
      .eq("org_id", organization.id)
      .eq("recording_path", relPath)
      .maybeSingle();
    if (recRow?.id) {
      await recordVoiceTranscriptAccessAudit(organization.id, user.id, [recRow.id], request);
    }

    const engineUrl = (process.env.VOICE_ENGINE_URL || process.env.VOICE_AGENT_SERVER_URL || "").trim().replace(/\/+$/, "");
    if (!engineUrl) {
      return NextResponse.json({ error: "VOICE_ENGINE_URL is not configured on the server." }, { status: 503 });
    }
    const apiKey =
      process.env.VOICE_ENGINE_API_KEY ||
      process.env.OMNIRELAY_VOICE_API_KEY ||
      process.env.VOICE_API_KEY ||
      process.env.OMNIRELAY_API_KEY ||
      "";
    const upstreamHeaders: Record<string, string> = {};
    if (apiKey) upstreamHeaders["X-API-Key"] = apiKey;
    const rangeHeader = request.headers.get("range");
    if (rangeHeader) upstreamHeaders["Range"] = rangeHeader;

    const upstream = await fetch(`${engineUrl}/api/voice/recordings/${relPath}`, {
      headers: upstreamHeaders,
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ error: "Recording unavailable" }, { status: upstream.status });
    }

    const resHeaders = new Headers();
    resHeaders.set("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
    resHeaders.set("Accept-Ranges", "bytes");
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) resHeaders.set("Content-Length", contentLength);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) resHeaders.set("Content-Range", contentRange);

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: resHeaders,
    });
  } catch (err: any) {
    console.error("[VOICE_RECORDING_STREAM] Error:", err);
    return NextResponse.json({ error: "Failed to stream recording" }, { status: 500 });
  }
}
