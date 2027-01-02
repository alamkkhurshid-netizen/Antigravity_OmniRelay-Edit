import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  BroadcastCampaignType,
  BroadcastChannelChoice,
  BroadcastSegment,
  LeaveChannelChoice,
  LeaveShift,
} from "@/lib/copilot/goal-card-previews";
import {
  fetchBroadcastPreview,
  fetchDoctorLeavePreview,
} from "@/lib/copilot/goal-card-loaders";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 16_384;
const MAX_BUCKETS = 2000;
const previewBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneExpiredBuckets(now: number) {
  if (previewBuckets.size < MAX_BUCKETS / 2) return;
  for (const [k, v] of previewBuckets.entries()) {
    if (v.resetAt <= now) previewBuckets.delete(k);
  }
  if (previewBuckets.size >= MAX_BUCKETS) {
    const firstKey = previewBuckets.keys().next().value;
    if (firstKey) previewBuckets.delete(firstKey);
  }
}

function consumeBucket(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  pruneExpiredBuckets(now);
  const entry = previewBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    previewBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

function readOptionalString(value: unknown, maxLen: number): string | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  if (trimmed.length > maxLen) return "invalid";
  return trimmed;
}

export async function POST(request: Request) {
  try {
    const { user, organization, memberRole, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!organization) {
      return NextResponse.json({ error: "Workspace setup required" }, { status: 400 });
    }

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 400 });
    }
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    if (!consumeBucket(`u:${user.id}`, 30, 60_000)) {
      return NextResponse.json({ error: "Too many preview requests. Please wait a moment." }, { status: 429 });
    }

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Request body must be a JSON object" }, { status: 400 });
    }
    const body = parsed as Record<string, unknown>;

    const kind = body.kind;
    if (typeof kind !== "string") {
      return NextResponse.json({ error: "Valid preview kind is required" }, { status: 400 });
    }

    const role = String(memberRole ?? "member").toLowerCase();
    const isAdminOrOwner = !isVisitingDoctorOnly && (role === "owner" || role === "admin");
    const admin = createAdminClient();

    if (kind === "doctor_leave") {
      if (!isAdminOrOwner && !isVisitingDoctorOnly) {
        return NextResponse.json(
          { error: "Only clinic owners, admins, or visiting doctors can preview doctor leave." },
          { status: 403 }
        );
      }
      if (!consumeBucket(`o:${organization.id}`, 60, 60_000)) {
        return NextResponse.json({ error: "Too many preview requests. Please wait a moment." }, { status: 429 });
      }

      const rawShift = body.shift ?? "full_day";
      if (typeof rawShift !== "string" || !["full_day", "morning", "evening"].includes(rawShift)) {
        return NextResponse.json({ error: "Invalid shift value" }, { status: 400 });
      }
      const rawChannel = body.channelChoice ?? "whatsapp";
      if (typeof rawChannel !== "string" || !["whatsapp", "whatsapp_voice", "substitute"].includes(rawChannel)) {
        return NextResponse.json({ error: "Invalid channelChoice value" }, { status: 400 });
      }
      const locVal = readOptionalString(body.locationId, 64);
      if (locVal === "invalid" || (locVal && locVal.length > 0 && !UUID_RE.test(locVal))) {
        return NextResponse.json({ error: "Invalid locationId" }, { status: 400 });
      }
      const doctorQuery = readOptionalString(body.doctorQuery, 80);
      if (doctorQuery === "invalid") {
        return NextResponse.json({ error: "Invalid doctorQuery" }, { status: 400 });
      }
      const dateIst = readOptionalString(body.dateIst, 20);
      if (dateIst === "invalid") {
        return NextResponse.json({ error: "Invalid dateIst" }, { status: 400 });
      }

      const preview = await fetchDoctorLeavePreview({
        admin,
        organizationId: organization.id,
        isAdminOrOwner,
        isVisitingDoctorOnly,
        doctorProfileId: doctorProfile?.id ?? null,
        dateIst: dateIst || null,
        shift: rawShift as LeaveShift,
        channelChoice: rawChannel as LeaveChannelChoice,
        doctorQuery: doctorQuery || null,
        locationId: locVal && locVal.length > 0 ? locVal : null,
      });

      return NextResponse.json(preview);
    }

    if (kind === "broadcast") {
      if (!isAdminOrOwner) {
        return NextResponse.json(
          { error: "Only clinic owners and admins can preview broadcasts." },
          { status: 403 }
        );
      }
      if (!consumeBucket(`o:${organization.id}`, 60, 60_000)) {
        return NextResponse.json({ error: "Too many preview requests. Please wait a moment." }, { status: 429 });
      }

      const rawType = body.campaignType ?? "care";
      if (typeof rawType !== "string" || !["care", "marketing"].includes(rawType)) {
        return NextResponse.json({ error: "Invalid campaignType value" }, { status: 400 });
      }
      const rawSegment = body.segment ?? "all";
      if (typeof rawSegment !== "string" || !["all", "dormant", "health"].includes(rawSegment)) {
        return NextResponse.json({ error: "Invalid segment value" }, { status: 400 });
      }
      const rawChannel = body.channelChoice ?? "whatsapp";
      if (typeof rawChannel !== "string" || !["whatsapp", "voice", "whatsapp_voice"].includes(rawChannel)) {
        return NextResponse.json({ error: "Invalid channelChoice value" }, { status: 400 });
      }
      const keyword = readOptionalString(body.keyword, 60);
      if (keyword === "invalid") {
        return NextResponse.json({ error: "Invalid keyword" }, { status: 400 });
      }
      const messageNote = readOptionalString(body.messageNote, 1000);
      if (messageNote === "invalid") {
        return NextResponse.json({ error: "Invalid messageNote" }, { status: 400 });
      }

      const preview = await fetchBroadcastPreview({
        admin,
        organizationId: organization.id,
        campaignType: rawType as BroadcastCampaignType,
        segment: rawSegment as BroadcastSegment,
        keyword: keyword ?? "",
        channelChoice: rawChannel as BroadcastChannelChoice,
        messageNote: messageNote ?? "",
      });

      return NextResponse.json(preview);
    }

    return NextResponse.json({ error: "Unsupported preview kind" }, { status: 400 });
  } catch (err) {
    console.error("[goal-preview] failed:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json({ error: "Preview service unavailable." }, { status: 500 });
  }
}
