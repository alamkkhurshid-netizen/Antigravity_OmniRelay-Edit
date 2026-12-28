import { NextResponse } from "next/server";

function resolveAllowedOrigin(request: Request): string {
  const fallback = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
  try {
    const reqUrl = new URL(request.url);
    const host = reqUrl.hostname.toLowerCase();
    if (
      host === "synthycon.com" ||
      host === "www.synthycon.com" ||
      host === "care.synthycon.com" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".vercel.app")
    ) {
      return reqUrl.origin;
    }
  } catch {
    // keep env default
  }
  return fallback;
}

function sanitizeRelativeTarget(raw: string | null | undefined, fallback = "/onboarding"): string {
  const val = String(raw || "").trim();
  if (!val.startsWith("/") || val.startsWith("//") || val.startsWith("/\\") || /[\r\n\0]/.test(val)) {
    return fallback;
  }
  return val;
}

async function handleCashfreeReturn(request: Request): Promise<NextResponse> {
  const origin = resolveAllowedOrigin(request);
  const reqUrl = new URL(request.url);
  const targetPath = sanitizeRelativeTarget(reqUrl.searchParams.get("target"), "/onboarding");
  const dest = new URL(targetPath, origin);

  // Preserve query parameters (except wrapper 'target')
  for (const [k, v] of reqUrl.searchParams.entries()) {
    if (k === "target") continue;
    if (v && !v.includes("{subscription_id}") && !v.includes("{order_id}")) {
      dest.searchParams.set(k, v);
    }
  }

  // Extract Cashfree POST form/JSON return parameters if present
  if (request.method === "POST") {
    const ctype = (request.headers.get("content-type") || "").toLowerCase();
    const incomingParams: Array<[string, string]> = [];
    try {
      if (ctype.includes("application/json")) {
        const json = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        for (const [k, v] of Object.entries(json)) {
          if (typeof v === "string" || typeof v === "number") incomingParams.push([k, String(v)]);
        }
      } else {
        const form = await request.formData().catch(() => null);
        if (form) {
          for (const [k, v] of form.entries()) {
            if (typeof v === "string") incomingParams.push([k, v]);
          }
        }
      }
    } catch {
      // Non-fatal: still convert POST -> 303 GET redirect with URL query params
    }

    for (const [rawKey, rawVal] of incomingParams) {
      const k = rawKey.trim();
      const v = rawVal.trim();
      if (!v || v.length > 200) continue;
      if (k === "cf_subscription_id" || k === "subscription_id") {
        if (!dest.searchParams.get("subscription_id")) {
          dest.searchParams.set("subscription_id", v);
        }
      } else if (k === "cf_order_id" || k === "order_id") {
        if (!dest.searchParams.get("order_id")) {
          dest.searchParams.set("order_id", v);
        }
      } else if (["txStatus", "order_status", "subscription_status"].includes(k)) {
        dest.searchParams.set(k, v);
      }
    }
  }

  // 303 See Other converts Cashfree's cross-site POST -> GET so SameSite=Lax session cookies
  // are attached cleanly and Next.js Page routes never throw HTTP 405.
  return NextResponse.redirect(dest.toString(), {
    status: 303,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function GET(request: Request) {
  return handleCashfreeReturn(request);
}

export async function POST(request: Request) {
  return handleCashfreeReturn(request);
}
