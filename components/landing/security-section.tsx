export function SecuritySection() {
  return (
    <section className="py-10 bg-slate-50 border-y border-slate-100">
      <div className="max-w-3xl mx-auto px-6 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 mb-4">
          Enterprise-Grade Security & Privacy
        </h2>
        <p className="text-sm text-slate-500 leading-relaxed">
          Your business and patient data belongs to you. Synthycon enforces strict PostgreSQL tenant partitioning (RLS), DPDP-aligned consent controls, zero-retention metadata logging, and PCI-DSS compliant payment processing via Razorpay &amp; Cashfree. <strong>Your data never trains public models.</strong>
        </p>
      </div>
    </section>
  );
}
