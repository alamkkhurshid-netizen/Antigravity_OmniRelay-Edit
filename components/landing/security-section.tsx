import { ShieldCheck, Lock, Cpu, Radio, Database } from "lucide-react";

const STACK_GROUPS = [
  {
    icon: Cpu,
    title: "AI & Speech Models",
    items: [
      "Google Gemini",
      "OpenAI (ChatGPT)",
      "Groq (Ultra-Low Latency)",
      "Sarvam AI (EN / HI / BN STT & TTS)",
      "Cartesia Sonic TTS",
      "Deepgram",
      "Pipecat Real-Time Pipeline",
    ],
  },
  {
    icon: Radio,
    title: "Telecom & Messaging",
    items: [
      "Plivo (Primary Voice)",
      "Exotel (Redundant Failover)",
      "Meta WhatsApp Cloud API",
      "Google Calendar Sync",
    ],
  },
  {
    icon: Database,
    title: "Payments & Cloud Core",
    items: [
      "Razorpay & Cashfree",
      "Supabase (PostgreSQL + RLS + Vault)",
      "Redis Session Locks",
      "Next.js on Vercel",
      "Oracle Cloud (OCI) Voice Engine",
    ],
  },
];

const PRIVACY_PILLARS = [
  {
    title: "End-to-End Transport & Storage Encryption",
    desc: "All voice media streams (WSS), webhooks/APIs (HTTPS/TLS), and credentials (Supabase Vault / AES-256 at rest) are encrypted across transit and storage.",
  },
  {
    title: "Strict Tenant Isolation (Supabase RLS)",
    desc: "Every clinic and business is partitioned at the database row level by organization ID—one tenant can never read another tenant's patients or calls.",
  },
  {
    title: "Zero-Trust Webhooks & AI Guardrails",
    desc: "Cryptographic signature verification (X-Plivo-Signature-V3, X-Hub-Signature-256), deterministic backend tools (no LLM SQL access), and output sanitization.",
  },
  {
    title: "India DPDP & TRAI DND Compliance",
    desc: "Real-time TRAI DND scrubbing, automatic PII redaction in call logs, 30-day auto-purge on voice recordings, and your clinic data never trains public models.",
  },
];

export function SecuritySection() {
  return (
    <section id="security-stack" className="py-16 px-6 bg-slate-50 border-y border-slate-100">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-3xl mx-auto text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Trusted Stack &amp; Client Data Privacy
          </span>
          <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Enterprise AI &amp; Telecom Stack — Built Around Zero-Trust Privacy
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            We combine best-in-class AI, Indian speech, and telecom infrastructure with strict healthcare-grade security controls.{" "}
            <strong className="text-slate-900">Your patient and business data belongs 100% to you and never trains public models.</strong>
          </p>
        </div>

        {/* Technology Stack */}
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {STACK_GROUPS.map((group) => {
            const Icon = group.icon;
            return (
              <div key={group.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#087fb9]/10 text-[#087fb9]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{group.title}</h3>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {group.items.map((item) => (
                    <span
                      key={item}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Client Data Privacy & Security Architecture */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {PRIVACY_PILLARS.map((item) => (
            <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <Lock className="h-4 w-4 shrink-0 text-emerald-600 mt-1" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
