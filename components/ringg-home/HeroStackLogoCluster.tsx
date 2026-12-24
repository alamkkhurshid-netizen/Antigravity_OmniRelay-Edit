import type { CSSProperties } from "react";
import Image from "next/image";

type FanAppSpec = {
  id: string;
  label: string;
  src?: string;
  inlineBrand?: "google" | "instagram";
  zIndex: number;
  sizeClass: string;
  vars: [string, string, string, string, string, string, string];
};

const FAN_APPS: FanAppSpec[] = [
  {
    id: "instagram",
    label: "Instagram Business integration",
    inlineBrand: "instagram",
    zIndex: 5,
    sizeClass: "hidden sm:flex h-10 w-10 rounded-xl",
    vars: ["-138px", "-176px", "11px", "-13deg", "0.3", "0.65s", "0.72s"],
  },
  {
    id: "google-sheets",
    label: "Google Sheets sync",
    src: "/logos/google-sheets.svg",
    zIndex: 10,
    sizeClass: "hidden min-[380px]:flex sm:flex h-9 w-9 sm:h-10 sm:w-10 rounded-xl",
    vars: ["-112px", "-130px", "6px", "-9deg", "0.3", "0.62s", "0.58s"],
  },
  {
    id: "google",
    label: "Google Business Profile",
    inlineBrand: "google",
    zIndex: 16,
    sizeClass: "flex h-10 w-10 sm:h-11 sm:w-11 rounded-xl",
    vars: ["-74px", "-86px", "3px", "-6deg", "0.3", "0.6s", "0.46s"],
  },
  {
    id: "whatsapp",
    label: "Official WhatsApp Cloud API",
    src: "/logos/whatsapp.svg",
    zIndex: 22,
    sizeClass: "flex h-10 w-10 sm:h-11 sm:w-11 rounded-xl",
    vars: ["-38px", "-44px", "1px", "-4deg", "0.3", "0.58s", "0.34s"],
  },
  {
    id: "calendly",
    label: "Calendly scheduling",
    src: "/logos/calendly.svg",
    zIndex: 22,
    sizeClass: "flex h-10 w-10 sm:h-11 sm:w-11 rounded-xl",
    vars: ["38px", "44px", "1px", "4deg", "0.3", "0.58s", "0.38s"],
  },
  {
    id: "shopify",
    label: "Shopify commerce integration",
    src: "/logos/shopify.svg",
    zIndex: 16,
    sizeClass: "flex h-10 w-10 sm:h-11 sm:w-11 rounded-xl",
    vars: ["74px", "86px", "3px", "6deg", "0.3", "0.6s", "0.50s"],
  },
  {
    id: "supabase",
    label: "Supabase Postgres database",
    src: "/logos/supabase.svg",
    zIndex: 10,
    sizeClass: "hidden min-[380px]:flex sm:flex h-9 w-9 sm:h-10 sm:w-10 rounded-xl",
    vars: ["112px", "130px", "6px", "9deg", "0.3", "0.62s", "0.62s"],
  },
  {
    id: "myna",
    label: "Myna voice engine",
    src: "/logos/myna.png",
    zIndex: 5,
    sizeClass: "hidden sm:flex h-10 w-10 rounded-xl",
    vars: ["138px", "176px", "11px", "13deg", "0.3", "0.65s", "0.76s"],
  },
];

function stackVar(
  mx: string,
  dx: string,
  y: string,
  r: string,
  s: string,
  dur: string,
  delay: string
): CSSProperties {
  return {
    "--mx": mx,
    "--dx": dx,
    "--y": y,
    "--r": r,
    "--s": s,
    "--dur": dur,
    "--delay": delay,
  } as CSSProperties;
}

function renderBrandGlyph(app: FanAppSpec) {
  if (app.inlineBrand === "google") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 object-contain" aria-hidden="true">
        <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
      </svg>
    );
  }
  if (app.inlineBrand === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="ig-fan-grad" cx="30%" cy="107%" r="150%">
            <stop offset="0%" stopColor="#FDF497" />
            <stop offset="5%" stopColor="#FDF497" />
            <stop offset="45%" stopColor="#FD5949" />
            <stop offset="60%" stopColor="#D6249F" />
            <stop offset="90%" stopColor="#285AEB" />
          </radialGradient>
        </defs>
        <rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#ig-fan-grad)" />
        <circle cx="12" cy="12" r="4.2" stroke="white" strokeWidth="1.9" />
        <circle cx="17.2" cy="6.8" r="1.2" fill="white" />
      </svg>
    );
  }
  return (
    <Image
      src={app.src!}
      alt={app.label}
      width={24}
      height={24}
      className="h-5 w-5 sm:h-6 sm:w-6 object-contain"
    />
  );
}

export function HeroStackLogoCluster() {
  return (
    <div className="relative h-16 w-full flex items-center justify-center" aria-hidden="true">
      {FAN_APPS.map((app) => (
        <div
          key={app.id}
          className="absolute inset-0 flex items-center justify-center"
          style={{ zIndex: app.zIndex }}
        >
          <div
            style={stackVar(...app.vars)}
            className={`synthycon-stack-fan ${app.sizeClass} items-center justify-center border border-gray-200 bg-white shadow-[0_4px_12px_rgba(0,0,0,0.07)]`}
          >
            {renderBrandGlyph(app)}
          </div>
        </div>
      ))}

      {/* Center Hub: Synthycon */}
      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30 }}>
        <div
          style={stackVar("0px", "0px", "0px", "0deg", "0.6", "0.42s", "0s")}
          className="synthycon-stack-fan flex h-14 w-14 items-center justify-center rounded-2xl bg-[#071426] border border-slate-700/80 ring-4 ring-white shadow-[0_10px_28px_rgba(7,20,38,0.25)]"
        >
          <Image
            src="/brand/logos/synthycon-symbol-reverse.svg"
            alt="Synthycon"
            width={32}
            height={32}
            priority
            className="h-8 w-8 object-contain"
          />
        </div>
      </div>
    </div>
  );
}
