"use client";

import { usePathname } from "next/navigation";
import { AutoLeadPopup } from "./AutoLeadPopup";
import { CookieConsentBanner } from "./CookieConsentBanner";
import { SynthyconVoiceWidget } from "./SynthyconVoiceWidget";

const INTERNAL_PREFIXES = [
  "/app",
  "/oem",
  "/admin",
  "/onboarding",
  "/patient",
  "/pay",
  "/doc",
  "/r/",
  "/voice-audit",
  "/acceptance",
  "/auth",
  "/booking",
  "/book/",
  "/verify/",
  "/camp/",
  "/legacy-home",
];

export function MarketingSiteChrome() {
  const pathname = usePathname() || "/";
  const isInternalApp = INTERNAL_PREFIXES.some((p) => pathname.startsWith(p));
  const isLogin = pathname.startsWith("/login");

  if (isInternalApp) {
    return null;
  }

  return (
    <>
      {!isLogin && <AutoLeadPopup />}
      {!isLogin && <SynthyconVoiceWidget />}
      <CookieConsentBanner />
    </>
  );
}
