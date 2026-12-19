import type { CSSProperties } from "react";
import Image from "next/image";

type ClusterTheme = "light" | "boot";

type FanAppSpec = {
  id: string;
  src?: string;
  inlineBrand?: "google" | "meta";
  zIndex: number;
  lightClass: string;
  bootClass: string;
  lightVars: [string, string, string, string, string, string, string];
  bootVars: [string, string, string, string, string, string, string];
};

const FAN_APPS: FanAppSpec[] = [
  {
    id: "meta",
    inlineBrand: "meta",
    zIndex: 4,
    lightClass: "hidden md:flex h-11 w-11 rounded-xl",
    bootClass: "hidden md:flex h-12 w-12 rounded-2xl",
    lightVars: ["-160px", "-264px", "16px", "-15deg", "0.28", "0.66s", "0.48s"],
    bootVars: ["-180px", "-312px", "20px", "-16deg", "0.25", "0.68s", "0.52s"],
  },
  {
    id: "google-sheets",
    src: "/logos/google-sheets.svg",
    zIndex: 10,
    lightClass: "hidden min-[380px]:flex sm:flex h-9 w-9 sm:h-12 sm:w-12 rounded-xl",
    bootClass: "hidden min-[380px]:flex sm:flex h-11 w-11 sm:h-[54px] sm:w-[54px] rounded-xl sm:rounded-2xl",
    lightVars: ["-130px", "-204px", "10px", "-12deg", "0.3", "0.64s", "0.38s"],
    bootVars: ["-144px", "-240px", "12px", "-12deg", "0.28", "0.64s", "0.42s"],
  },
  {
    id: "google",
    inlineBrand: "google",
    zIndex: 16,
    lightClass: "flex h-10 w-10 sm:h-[52px] sm:w-[52px] rounded-xl sm:rounded-2xl",
    bootClass: "flex h-12 w-12 sm:h-[58px] sm:w-[58px] rounded-2xl",
    lightVars: ["-94px", "-142px", "5px", "-9deg", "0.32", "0.62s", "0.28s"],
    bootVars: ["-104px", "-166px", "6px", "-9deg", "0.3", "0.62s", "0.32s"],
  },
  {
    id: "whatsapp",
    src: "/logos/whatsapp.svg",
    zIndex: 22,
    lightClass: "flex h-11 w-11 sm:h-14 sm:w-14 rounded-2xl",
    bootClass: "flex h-[52px] w-[52px] sm:h-16 sm:w-16 rounded-2xl",
    lightVars: ["-52px", "-78px", "2px", "-5deg", "0.35", "0.6s", "0.18s"],
    bootVars: ["-58px", "-90px", "2px", "-5deg", "0.32", "0.6s", "0.22s"],
  },
  {
    id: "calendly",
    src: "/logos/calendly.svg",
    zIndex: 22,
    lightClass: "flex h-11 w-11 sm:h-14 sm:w-14 rounded-2xl",
    bootClass: "flex h-[52px] w-[52px] sm:h-16 sm:w-16 rounded-2xl",
    lightVars: ["52px", "78px", "2px", "5deg", "0.35", "0.6s", "0.21s"],
    bootVars: ["58px", "90px", "2px", "5deg", "0.32", "0.6s", "0.25s"],
  },
  {
    id: "shopify",
    src: "/logos/shopify.svg",
    zIndex: 16,
    lightClass: "flex h-10 w-10 sm:h-[52px] sm:w-[52px] rounded-xl sm:rounded-2xl",
    bootClass: "flex h-12 w-12 sm:h-[58px] sm:w-[58px] rounded-2xl",
    lightVars: ["94px", "142px", "5px", "9deg", "0.32", "0.62s", "0.31s"],
    bootVars: ["104px", "166px", "6px", "9deg", "0.3", "0.62s", "0.35s"],
  },
  {
    id: "supabase",
    src: "/logos/supabase.svg",
    zIndex: 10,
    lightClass: "hidden min-[380px]:flex sm:flex h-9 w-9 sm:h-12 sm:w-12 rounded-xl",
    bootClass: "hidden min-[380px]:flex sm:flex h-11 w-11 sm:h-[54px] sm:w-[54px] rounded-xl sm:rounded-2xl",
    lightVars: ["130px", "204px", "10px", "12deg", "0.3", "0.64s", "0.41s"],
    bootVars: ["144px", "240px", "12px", "12deg", "0.28", "0.64s", "0.45s"],
  },
  {
    id: "myna",
    src: "/logos/myna.png",
    zIndex: 4,
    lightClass: "hidden md:flex h-11 w-11 rounded-xl",
    bootClass: "hidden md:flex h-12 w-12 rounded-2xl",
    lightVars: ["160px", "264px", "16px", "15deg", "0.28", "0.66s", "0.51s"],
    bootVars: ["180px", "312px", "20px", "16deg", "0.25", "0.68s", "0.55s"],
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

function renderBrandGlyph(app: FanAppSpec, isBoot: boolean) {
  if (app.inlineBrand === "meta") {
    return (
      <svg viewBox="0 0 24 16" className={isBoot ? "h-6 w-7" : "h-5 w-6"} fill="none" aria-hidden="true">
        <path
          d="M6.2 2C3.5 2 1.8 4.4 1.8 7.5c0 3 1.7 5.5 4.2 5.5 1.8 0 3.1-1 4.8-3.7l1.2-1.9 1.2 1.9c1.7 2.7 3 3.7 4.8 3.7 2.5 0 4.2-2.5 4.2-5.5C22.2 4.4 20.5 2 17.8 2c-1.8 0-3.1 1-4.6 3.3L12 7.2 10.8 5.3C9.3 3 8 2 6.2 2Zm0 2.3c1 0 1.8.7 2.9 2.4l1.6 2.5-1.4 2.1c-.9 1.3-1.8 1.9-2.9 1.9-1.3 0-2.3-1.3-2.3-3.7 0-2.3 1-5.2 2.1-5.2Zm11.6 0c1.1 0 2.1 2.9 2.1 5.2 0 2.4-1 3.7-2.3 3.7-1.1 0-2-.6-2.9-1.9l-1.4-2.1 1.6-2.5c1.1-1.7 1.9-2.4 2.9-2.4Z"
          fill="#0081FB"
        />
      </svg>
    );
  }
  if (app.inlineBrand === "google") {
    return (
      <svg viewBox="0 0 24 24" className={isBoot ? "h-6 w-6 sm:h-7 sm:w-7" : "h-5 w-5 sm:h-6 sm:w-6"} aria-hidden="true">
        <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
      </svg>
    );
  }
  return (
    <Image
      src={app.src!}
      alt=""
      width={32}
      height={32}
      className={isBoot ? "h-6 w-6 sm:h-8 sm:w-8 object-contain" : "h-5 w-5 sm:h-7 sm:w-7 object-contain"}
    />
  );
}

export function HeroStackLogoCluster({ theme = "light" }: { theme?: ClusterTheme }) {
  const isBoot = theme === "boot";
  const centerVars = isBoot
    ? stackVar("0px", "0px", "0px", "0deg", "0.42", "0.52s", "0s")
    : stackVar("0px", "0px", "0px", "0deg", "0.52", "0.48s", "0s");

  return (
    <div
      className={`relative w-full mx-auto flex items-center justify-center select-none ${
        isBoot ? "h-32 sm:h-36 max-w-3xl" : "h-24 sm:h-28 max-w-2xl"
      }`}
      aria-hidden="true"
    >
      {/* Subtle connector track that draws outward as the app tiles open */}
      <div
        className={`synthycon-arc-open pointer-events-none absolute inset-x-8 sm:inset-x-10 top-1/2 -translate-y-1/2 h-[2px] rounded-full bg-gradient-to-r from-transparent ${
          isBoot ? "via-teal-400/45" : "via-teal-500/25"
        } to-transparent`}
      />

      {FAN_APPS.map((app) => {
        const vars = isBoot ? app.bootVars : app.lightVars;
        return (
          <div
            key={app.id}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            style={{ zIndex: app.zIndex }}
          >
            <div
              style={stackVar(...vars)}
              className={`synthycon-stack-fan items-center justify-center bg-white ${
                isBoot
                  ? `${app.bootClass} border border-white/85 shadow-[0_14px_34px_rgba(0,0,0,0.42)]`
                  : `${app.lightClass} border border-slate-200/90 shadow-[0_10px_24px_rgba(15,23,42,0.09)]`
              }`}
            >
              {renderBrandGlyph(app, isBoot)}
            </div>
          </div>
        );
      })}

      {/* Center Core Hub: Prominent Synthycon Brand Mark + Opening Pulse Ring */}
      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30 }}>
        <div className="relative flex items-center justify-center">
          <span
            className={`synthycon-hub-pulse pointer-events-none absolute rounded-2xl border-2 ${
              isBoot
                ? "h-20 w-20 sm:h-24 sm:w-24 border-teal-400/65 bg-teal-400/15"
                : "h-16 w-16 sm:h-[74px] sm:w-[74px] border-[#0F766E]/45 bg-[#0F766E]/10"
            }`}
          />
          <div
            style={centerVars}
            className={`synthycon-stack-fan relative flex items-center justify-center rounded-2xl bg-[#071426] ${
              isBoot
                ? "h-20 w-20 sm:h-24 sm:w-24 border border-teal-300/50 ring-4 ring-teal-400/15 shadow-[0_0_52px_rgba(20,184,166,0.35)]"
                : "h-16 w-16 sm:h-[74px] sm:w-[74px] border border-teal-400/35 ring-4 ring-white shadow-[0_14px_34px_rgba(7,20,38,0.28)]"
            }`}
          >
            <Image
              src="/brand/logos/synthycon-symbol-reverse.svg"
              alt="Synthycon"
              width={48}
              height={48}
              priority
              className={isBoot ? "h-11 w-11 sm:h-13 sm:w-13 object-contain" : "h-9 w-9 sm:h-10 sm:w-10 object-contain"}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
