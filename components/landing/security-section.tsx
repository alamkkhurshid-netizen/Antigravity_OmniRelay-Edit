export function SecuritySection() {
  const complianceItems = [
    {
      name: "SOC 2 Type II (Cloud & Voice Infra)",
      src: "/logos/compliance/soc2.svg",
      caption: "Infrastructure Partner Standard",
    },
    {
      name: "GDPR Aligned Controls",
      src: "/logos/compliance/gdpr.svg",
      caption: "Consent & Erasure Ready",
    },
    {
      name: "HIPAA-Ready Architecture",
      src: "/logos/compliance/hipaa.svg",
      caption: "Encrypted Clinical Vault",
    },
    {
      name: "PCI-DSS Payment Gateways",
      src: "/logos/compliance/pci-dss.svg",
      caption: "Via Razorpay & Cashfree",
    },
  ];

  return (
    <section className="py-14 bg-white border-b border-slate-200/70">
      <div className="max-w-5xl mx-auto px-6 text-center">
        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#087fb9]">
          DPDP Act 2023 · TRAI DND · PostgreSQL RLS
        </span>
        <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#071426] mb-3">
          Enterprise-Grade Security &amp; Patient Data Isolation
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed max-w-3xl mx-auto">
          Your clinic and customer records remain 100% yours. Synthycon runs on Supabase, Vercel,
          Plivo, Razorpay &amp; Cashfree (infrastructure partners carrying SOC 2 Type II / ISO 27001
          / PCI-DSS certifications) and enforces PostgreSQL RLS, DPDP consent tracking, and
          dial-time TRAI NDNC scrubbing.{" "}
          <strong className="text-[#071426]">
            Synthycon itself is not yet independently SOC 2 / ISO certified and does not issue HIPAA
            BAAs. Your data never trains public models.
          </strong>
        </p>

        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 items-center justify-items-center">
          {complianceItems.map((item) => (
            <div
              key={item.name}
              className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-4 w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.src}
                alt={item.name}
                title={item.name}
                loading="lazy"
                className="h-9 w-auto object-contain opacity-90"
              />
              <span className="text-[11px] font-semibold text-slate-600">
                {item.caption}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
