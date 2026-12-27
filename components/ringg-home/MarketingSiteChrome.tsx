"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const AutoLeadPopup = dynamic(
  () => import("./AutoLeadPopup").then((m) => m.AutoLeadPopup),
  { ssr: false }
);
const CookieConsentBanner = dynamic(
  () => import("./CookieConsentBanner").then((m) => m.CookieConsentBanner),
  { ssr: false }
);
const SynthyconVoiceWidget = dynamic(
  () => import("./SynthyconVoiceWidget").then((m) => m.SynthyconVoiceWidget),
  { ssr: false }
);
const SynthyconGuide = dynamic(
  () => import("../omni-relay-guide").then((m) => m.SynthyconGuide),
  { ssr: false }
);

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
      {(isLogin || pathname.startsWith("/pricing")) && (
        <SynthyconGuide copilotAllowed={false} guideOnly={true} />
      )}
      <CookieConsentBanner />
    </>
  );
}
