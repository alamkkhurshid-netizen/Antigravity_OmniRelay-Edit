import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseUrl, supabasePublishableKey } from "./lib/supabase/config";

const CANONICAL_REDIRECT_HOSTS = new Set([
  "www.synthycon.com",
  "omnirelay.app",
  "www.omnirelay.app",
  "omnirelay.in",
  "www.omnirelay.in",
]);

export async function middleware(request: NextRequest) {
  const url = request.nextUrl.clone();
  const host = (request.headers.get("host") ?? "").toLowerCase().split(":")[0];

  // Canonical 301 redirect from legacy/www hostnames to apex https://synthycon.com
  if (
    CANONICAL_REDIRECT_HOSTS.has(host) &&
    !url.pathname.startsWith("/api/") &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    url.host = "synthycon.com";
    url.protocol = "https:";
    url.port = "";
    return NextResponse.redirect(url, 301);
  }

  const isApiRoute = url.pathname.startsWith('/api/');
  const isProtectedRoute =
    url.pathname.startsWith('/app') ||
    url.pathname.startsWith('/oem') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/onboarding');
  const isLoginRoute = url.pathname === '/login';
  const isCareRoot = host.startsWith("care.") && url.pathname === "/";
  const needsAuthCheck = !isApiRoute && (isProtectedRoute || isLoginRoute || isCareRoot);
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some(({ name }) => name.startsWith('sb-') && name.includes('-auth-token'));

  let supabaseResponse = NextResponse.next({
    request,
  });

  let user: { id: string } | null = null;
  if (needsAuthCheck && hasSupabaseCookie) {
    const supabase = createServerClient(
      supabaseUrl,
      supabasePublishableKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            supabaseResponse = NextResponse.next({
              request,
            });
            cookiesToSet.forEach(({ name, value, options }) =>
              supabaseResponse.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const { data } = await supabase.auth.getUser();
    user = data.user ? { id: data.user.id } : null;
  }

  // Dedicated CRM subdomain routing (e.g. care.synthycon.com)
  if (isCareRoot) {
    if (user) {
      url.pathname = "/app";
      return NextResponse.redirect(url);
    }
    url.pathname = "/login";
    url.searchParams.set("next", "/app");
    return NextResponse.redirect(url);
  }
  
  const safeNextPath = (raw: string | null | undefined, fallback = "/app"): string => {
    const val = String(raw || "").trim();
    if (!val.startsWith("/") || val.startsWith("//") || val.startsWith("/\\") || /[\r\n\0]/.test(val)) return fallback;
    if (val === "/login" || val.startsWith("/login?")) return fallback;
    return val;
  };

  // Protect specific UI directories
  if (isProtectedRoute && !user) {
    url.pathname = '/login';
    url.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from login unless explicitly switching/re-authenticating
  const allowSwitch =
    request.nextUrl.searchParams.get("switch") === "1" ||
    request.nextUrl.searchParams.get("reauth") === "1";
  if (isLoginRoute && user && !allowSwitch) {
    const nextDest = safeNextPath(request.nextUrl.searchParams.get('next'), '/app');
    const redirectUrl = new URL(nextDest, request.url);
    return NextResponse.redirect(redirectUrl);
  }

  // Security Headers & Content Security Policy (S2-08, S2-09)
  const cspHeader = `
    default-src 'self';
    script-src 'self' 'unsafe-eval' 'unsafe-inline' https://checkout.razorpay.com https://cdn.razorpay.com https://va.vercel-scripts.com https://connect.facebook.net https://*.fbcdn.net https://sdk.cashfree.com;
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.fbcdn.net;
    font-src 'self' https://fonts.gstatic.com data:;
    img-src 'self' data: blob: https:;
    media-src 'self' data: blob:;
    worker-src 'self' blob:;
    connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://*.razorpay.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://*.vercel-insights.com https://graph.facebook.com https://*.facebook.com https://connect.facebook.net https://*.cashfree.com https://cal.com https://*.cal.com;
    frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://www.facebook.com https://web.facebook.com https://business.facebook.com https://m.facebook.com https://*.cashfree.com https://cal.com https://*.cal.com;
    object-src 'none';
    base-uri 'self';
    form-action 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.cashfree.com;
    frame-ancestors 'none';
  `.replace(/\s{2,}/g, ' ').trim();

  supabaseResponse.headers.set('Content-Security-Policy', cspHeader);
  supabaseResponse.headers.set('X-Frame-Options', 'DENY');
  supabaseResponse.headers.set('X-Content-Type-Options', 'nosniff');
  supabaseResponse.headers.set('X-XSS-Protection', '1; mode=block');
  supabaseResponse.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  supabaseResponse.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  supabaseResponse.headers.set('Cross-Origin-Resource-Policy', 'same-site');
  supabaseResponse.headers.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), browsing-topics=()');
  supabaseResponse.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (images, svgs, etc)
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap\\.xml|robots\\.txt|llms\\.txt|data/meds/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|json|xml|txt|woff2|ico|webmanifest|mp3)$).*)',
  ],
};
