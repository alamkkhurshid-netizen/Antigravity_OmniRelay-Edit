export function EcosystemTrustStrip({
  variant = "light",
}: {
  variant?: "light" | "warm";
}) {
  const bg = variant === "warm" ? "bg-[#FAF7F2] border-amber-200/50" : "bg-slate-50/70 border-slate-100";

  const techPartners = [
    { name: "Meta WhatsApp Cloud API", src: "/logos/meta.svg", width: "h-5 sm:h-6" },
    { name: "Plivo Telephony", src: "/logos/plivo.svg", width: "h-5 sm:h-6" },
    { name: "Sarvam AI", src: "/logos/sarvam.svg", width: "h-4 sm:h-5" },
    { name: "Pipecat Voice AI", src: "/logos/pipecat.svg", width: "h-5 sm:h-6" },
    { name: "Google Gemini", src: "/logos/gemini.svg", width: "h-5 sm:h-6" },
    { name: "Razorpay", src: "/logos/razorpay.svg", width: "h-5 sm:h-6" },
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
            Powered By Official Messaging, Voice AI &amp; Payment Infrastructure
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 sm:gap-x-12">
            {techPartners.map((logo) => (
              <img
                key={logo.name}
                src={logo.src}
                alt={logo.name}
                title={logo.name}
                loading="lazy"
                className={`${logo.width} w-auto object-contain opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0`}
              />
            ))}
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
