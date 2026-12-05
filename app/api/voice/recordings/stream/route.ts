import { NextRequest, NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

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

    const relPath = request.nextUrl.searchParams.get("path")?.trim() || "";
    if (!relPath || relPath.includes("..") || !relPath.endsWith(".mp3")) {
      return NextResponse.json({ error: "Invalid recording path" }, { status: 400 });
    }

    // Strict tenant isolation: clinic can only stream its own org_id recordings
    const [pathOrg] = relPath.split("/");
    if (pathOrg !== organization.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const engineUrl = (process.env.VOICE_ENGINE_URL || "https://130.210.29.75.sslip.io").replace(/\/$/, "");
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
