type PartnerLogo = {
  name: string;
  src?: string;
  showLabel?: boolean;
  heightClass?: string;
};

export function EcosystemTrustStrip({
  variant = "light",
}: {
  variant?: "light" | "warm";
}) {
  const bg = variant === "warm" ? "bg-[#FAF7F2] border-amber-200/50" : "bg-slate-50/70 border-slate-100";

  const techPartners: PartnerLogo[] = [
    { name: "Meta", src: "/logos/meta.svg", heightClass: "h-5" },
    { name: "WhatsApp", src: "/logos/whatsapp.svg", showLabel: true, heightClass: "h-5" },
    { name: "Plivo", src: "/logos/plivo.svg", heightClass: "h-5" },
    { name: "Exotel" },
    { name: "Google Gemini", src: "/logos/gemini.svg", heightClass: "h-5" },
    { name: "Google Antigravity" },
    { name: "Sarvam AI", src: "/logos/sarvam.svg", heightClass: "h-4" },
    { name: "Pipecat", src: "/logos/pipecat.svg", showLabel: true, heightClass: "h-4" },
    { name: "LiveKit", src: "/logos/livekit.svg", heightClass: "h-4" },
    { name: "Deepgram", src: "/logos/deepgram.svg", showLabel: true, heightClass: "h-4" },
    { name: "Cartesia" },
    { name: "Groq" },
    { name: "Claude", src: "/logos/claude.svg", showLabel: true, heightClass: "h-4" },
    { name: "ChatGPT", src: "/logos/chatgpt.svg", showLabel: true, heightClass: "h-5" },
    { name: "Razorpay", src: "/logos/razorpay.svg", heightClass: "h-5" },
    { name: "Cashfree" },
    { name: "Supabase", src: "/logos/supabase.svg", showLabel: true, heightClass: "h-5" },
  ];

  const indiaRecognition = [
    { name: "DPIIT Recognized", src: "/logos/dpiit.png", width: "h-8 sm:h-9" },
    { name: "Startup India", src: "/logos/startup-india.png", width: "h-7 sm:h-8" },
    { name: "Make in India", src: "/logos/make-in-india.svg", width: "h-8 sm:h-9" },
  ];

  return (
    <section className={`border-y py-8 px-6 ${bg}`}>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            POWERED BY ENTERPRISE AI, TELECOM &amp; PAYMENT INFRASTRUCTURE
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-7 gap-y-4 sm:gap-x-9">
            {techPartners.map((logo) =>
              logo.src ? (
                <div
                  key={logo.name}
                  title={logo.name}
                  className="inline-flex items-center gap-2 opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0"
                >
                  <img
                    src={logo.src}
                    alt={logo.name}
                    loading="lazy"
                    className={`${logo.heightClass ?? "h-5"} w-auto object-contain`}
                  />
                  {logo.showLabel && (
                    <span className="text-xs font-bold tracking-tight text-slate-800">
                      {logo.name}
                    </span>
                  )}
                </div>
              ) : (
                <span
                  key={logo.name}
                  className="rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1 text-xs font-bold tracking-tight text-slate-700"
                >
                  {logo.name}
                </span>
              )
            )}
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <a
              href="#platform-pillars"
              className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/70 px-3.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition"
            >
              ✦ Self-Improving AI Model (Continuous Learning Loop)
            </a>
            <a
              href="#platform-pillars"
              className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/70 px-3.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition"
            >
              ✦ Executive Analytical Dashboard &amp; AI Copilot
            </a>
          </div>
        </div>

        <div className="border-t border-slate-200/70 pt-5 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            DPIIT &amp; Startup India Recognized · Built in India
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 sm:gap-x-12">
            {indiaRecognition.map((logo) => (
              <img
                key={logo.name}
                src={logo.src}
                alt={logo.name}
                title={logo.name}
                loading="lazy"
                className={`${logo.width} w-auto object-contain opacity-90 transition hover:opacity-100`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
