"use client";

import type { ReactNode } from "react";

const MAIN_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com"
).replace(/\/+$/, "");

function navigateHome(e: React.MouseEvent<HTMLAnchorElement>) {
  if (typeof window === "undefined") return;
  const host = window.location.hostname.toLowerCase();
  if (!host.startsWith("care.")) {
    e.preventDefault();
    window.location.assign("/");
  }
}

export function MainSiteLink({
  className = "",
  children,
  title,
  ariaLabel,
}: {
  className?: string;
  children: ReactNode;
  title?: string;
  ariaLabel?: string;
}) {
  return (
    <a
      href={`${MAIN_SITE_URL}/`}
      onClick={navigateHome}
      className={className}
      title={title}
      aria-label={ariaLabel}
    >
      {children}
    </a>
  );
}

export function Brand({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <MainSiteLink
      className={`product-brand ${compact ? "compact" : ""} ${className}`}
      title="Return to Synthycon Home"
      ariaLabel="Synthycon Home"
    >
      {/* The supplied brand raster must be rendered directly in Sites/Vinext. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={compact ? "/brand/logos/synthycon-symbol.svg" : "/brand/logos/synthycon-logo.svg"}
        alt="Synthycon"
      />
    </MainSiteLink>
  );
}
