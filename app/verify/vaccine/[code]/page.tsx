import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ShieldAlert, Syringe } from "lucide-react";
import { createServiceAdminClient } from "@/lib/patient/security";
import {
  maskRecipientName,
  renderVaccineQrDataUrl,
  verifyVaccineCertificateSignature,
} from "@/lib/immunization/certificate";
import { PrintCertificateButton } from "@/components/immunization/print-certificate-button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Immunization Verification | Synthycon",
  robots: { index: false, follow: false },
};

export default async function VerifyVaccineCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const cleanCode = decodeURIComponent(String(code || "")).trim().toUpperCase();

  let verified = false;
  let record: any = null;
  let clinicName = "Synthycon Verified Clinic";
  let maskedName = "Patient";
  let qrDataUrl = "";

  if (/^SYN-VAC-[A-F0-9]{10}$/.test(cleanCode)) {
    const admin = createServiceAdminClient();
    if (admin) {
      const { data: rec } = await admin
        .from("immunization_records")
        .select("*")
        .eq("certificate_code", cleanCode)
        .eq("status", "completed")
        .maybeSingle();

      if (rec && rec.administered_at && rec.certificate_sig) {
        verified = verifyVaccineCertificateSignature({
          certificateCode: cleanCode,
          signature: String(rec.certificate_sig),
          organizationId: String(rec.organization_id),
          patientId: String(rec.patient_id),
          vaccineName: String(rec.vaccine_name),
          administeredDateIso: String(rec.administered_at),
          doseLabel: rec.dose_label ? String(rec.dose_label) : null,
          batchLotNumber: rec.batch_lot_number ? String(rec.batch_lot_number) : null,
        });

        if (verified) {
          record = rec;
          const [{ data: org }, { data: pat }] = await Promise.all([
            admin
              .from("organizations")
              .select("name")
              .eq("id", rec.organization_id)
              .maybeSingle(),
            admin
              .from("patient_profiles")
              .select("full_name")
              .eq("id", rec.patient_id)
              .maybeSingle(),
          ]);
          if (org?.name) clinicName = String(org.name);
          if (pat?.full_name) maskedName = maskRecipientName(String(pat.full_name));

          const baseUrl =
            process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://synthycon.com";
          qrDataUrl = await renderVaccineQrDataUrl(`${baseUrl}/verify/vaccine/${cleanCode}`);
        }
      }
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-xl space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#071426]"
          >
            <Syringe className="size-4 text-[#199A8E]" /> SYNTHYCON IMMUNIZATION REGISTRY
          </Link>
          {verified && <PrintCertificateButton />}
        </div>

        {!verified || !record ? (
          <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm space-y-3">
            <ShieldAlert className="mx-auto size-12 text-rose-500" />
            <h1 className="text-xl font-extrabold text-slate-900">
              Certificate Not Verified
            </h1>
            <p className="text-xs text-slate-600">
              The certificate code <span className="font-mono font-bold">{cleanCode || "UNKNOWN"}</span>{" "}
              could not be validated against Synthycon clinical immunization records.
            </p>
          </div>
        ) : (
          <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
            <header className="bg-[#071426] px-6 py-5 text-white flex items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="size-3" /> Cryptographically Verified
                </span>
                <h1 className="mt-1.5 text-lg font-extrabold">{clinicName}</h1>
                <p className="text-xs text-slate-300">Official Digital Vaccination Certificate</p>
              </div>
              {qrDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`QR Verification ${cleanCode}`}
                  className="size-20 rounded-xl bg-white p-1 shrink-0"
                />
              )}
            </header>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Recipient
                  </span>
                  <strong className="text-sm text-slate-900">{maskedName}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Certificate ID
                  </span>
                  <strong className="font-mono text-xs text-[#087fb9]">{cleanCode}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Vaccine &amp; Dose
                  </span>
                  <strong className="text-slate-900">{record.vaccine_name}</strong>
                  <div className="text-[11px] text-slate-500">{record.dose_label}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Date Administered
                  </span>
                  <strong className="text-slate-900">
                    {new Date(record.administered_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Kolkata",
                    })}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Brand / Batch Lot
                  </span>
                  <strong className="text-slate-900">
                    {record.brand_name || "Standard Formulary"}
                    {record.batch_lot_number ? ` · Lot ${record.batch_lot_number}` : ""}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Route / Clinician
                  </span>
                  <strong className="text-slate-900">
                    {record.route || "IM"}
                    {record.injection_site ? ` (${record.injection_site})` : ""}
                  </strong>
                  <div className="text-[11px] text-slate-500">
                    {record.administered_by_name || "Clinic Care Team"}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Verified via Synthycon Tamper-Proof Clinical Signature. Recipient name is masked on public QR views for DPDP privacy protection; full name appears inside the signed Patient Care Pass.
              </p>
            </div>
          </article>
        )}
      </div>
    </main>
  );
}
