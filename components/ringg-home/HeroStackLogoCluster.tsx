import type { CSSProperties } from "react";
import Image from "next/image";
import { Calendar, CreditCard, FileSpreadsheet, Globe, Phone } from "lucide-react";

function stackVar(
  x: string,
  y: string,
  r: string,
  s: string,
  dur: string,
  delay: string
): CSSProperties {
  return {
    "--x": x,
    "--y": y,
    "--r": r,
    "--s": s,
    "--dur": dur,
    "--delay": delay,
  } as CSSProperties;
}

export function HeroStackLogoCluster() {
  return (
    <div className="relative h-14 w-full flex items-center justify-center" aria-hidden="true">
      <div className="hidden sm:flex absolute inset-0 items-center justify-center" style={{ zIndex: 5 }}>
        <div
          style={stackVar("-106px", "8px", "-12deg", "0.3", "0.65s", "0.72s")}
          className="synthycon-stack-fan flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-emerald-600 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
        >
          <FileSpreadsheet className="w-4 h-4" />
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10 }}>
        <div
          style={stackVar("-70px", "4px", "-8deg", "0.3", "0.6s", "0.58s")}
          className="synthycon-stack-fan flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
        >
          <Image src="/logos/whatsapp.svg" alt="" width={22} height={22} className="h-5 w-5" />
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20 }}>
        <div
          style={stackVar("-36px", "1px", "-4deg", "0.3", "0.6s", "0.42s")}
          className="synthycon-stack-fan flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-sky-600 shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
        >
          <Calendar className="w-5 h-5" />
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30 }}>
        <div
          style={stackVar("0px", "0px", "0deg", "0.6", "0.42s", "0s")}
          className="synthycon-stack-fan flex h-12 w-12 items-center justify-center rounded-2xl bg-[#071426] border border-slate-700/80 shadow-[0_8px_24px_rgba(7,20,38,0.22)]"
        >
          <Image
            src="/brand/logos/synthycon-symbol-reverse.svg"
            alt="Synthycon"
            width={28}
            height={28}
            priority
            className="h-7 w-7"
          />
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20 }}>
        <div
          style={stackVar("36px", "1px", "4deg", "0.3", "0.6s", "0.48s")}
          className="synthycon-stack-fan flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-indigo-600 shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
        >
          <Globe className="w-5 h-5" />
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10 }}>
        <div
          style={stackVar("70px", "4px", "8deg", "0.3", "0.6s", "0.64s")}
          className="synthycon-stack-fan flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-[#0F766E] shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
        >
          <Phone className="w-4 h-4" />
        </div>
      </div>

      <div className="hidden sm:flex absolute inset-0 items-center justify-center" style={{ zIndex: 5 }}>
        <div
          style={stackVar("106px", "8px", "12deg", "0.3", "0.65s", "0.78s")}
          className="synthycon-stack-fan flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-amber-600 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
        >
          <CreditCard className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
