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
    <section className="py-12 bg-slate-50 border-y border-slate-100">
      <div className="max-w-4xl mx-auto px-6 text-center">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
          DPDP Act 2023 · TRAI DND · PostgreSQL RLS
        </span>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 mb-4">
          Enterprise-Grade Security &amp; Healthcare Privacy
        </h2>
        <p className="text-sm text-slate-500 leading-relaxed max-w-3xl mx-auto">
          Your business and patient data belongs to you. Synthycon enforces strict PostgreSQL tenant partitioning (RLS), DPDP-aligned consent controls, TRAI DND voice scrubbing, zero-retention metadata logging, and PCI-DSS compliant payment processing via Razorpay &amp; Cashfree. <strong>Your data never trains public models.</strong>
        </p>

        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 items-center justify-items-center">
          {complianceItems.map((item) => (
            <div
              key={item.name}
              className="flex flex-col items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 w-full"
            >
              <img
                src={item.src}
                alt={item.name}
                title={item.name}
                loading="lazy"
                className="h-9 w-auto object-contain opacity-85"
              />
              <span className="text-[10px] font-semibold text-slate-500">
                {item.caption}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
