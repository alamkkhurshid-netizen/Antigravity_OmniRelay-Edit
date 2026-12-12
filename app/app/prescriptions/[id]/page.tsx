import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { getWorkspace } from "@/lib/workspace";
import { Brand } from "@/components/brand";
import { PrintButton } from "./print-button";
import {
  buildIndianSigSentence,
  computeCourseEndLabel,
  computeDispenseSummary,
  numberToWords,
  parseDurationDays,
  parseScheduleSlots,
} from "@/lib/rx/indian-rx-helpers";

type RxItemRow = {
  medicine_name: string;
  dosage: string | null;
  frequency: string;
  duration: string | null;
  instructions: string | null;
  sort_order: number;
  catalogue_snapshot?: {
    generic_name?: string | null;
    dose_form_name?: string | null;
    supplier_name?: string | null;
    entry_type?: string | null;
  } | null;
};

export default async function PrescriptionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, organization } = await getWorkspace();
  if (!organization) redirect("/login");

  const [
    { data: prescription },
    { data: profile },
    { data: doctorsList },
    { data: location },
  ] = await Promise.all([
    supabase
      .from("prescriptions")
      .select(
        "id,patient_id,appointment_id,prescription_number,issued_at,status,diagnosis,advice,tests_requested,follow_up_at,version,items:prescription_items(medicine_name,dosage,frequency,duration,instructions,sort_order,catalogue_snapshot),patient:patient_profiles(full_name,phone,email,age,date_of_birth,health_concern,locality,pincode)",
      )
      .eq("id", id)
      .eq("organization_id", organization.id)
      .maybeSingle(),
    supabase
      .from("onboarding_profiles")
      .select("business_name,primary_phone,email")
      .eq("organization_id", organization.id)
      .maybeSingle(),
    supabase
      .from("booking_resources")
      .select("id,name")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("created_at"),
    supabase
      .from("business_locations")
      .select("name,address,phone")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  ]);

  if (!prescription) notFound();

  const rawDiagnosis = prescription.diagnosis || "";
  const clinicalMatch = rawDiagnosis.match(/\[Clinical:\s*([^\]]+)\]/i);
  const rxByMatch = rawDiagnosis.match(/\[RxBy:\s*([^\]]+)\]/i);
  const allergiesVitals = clinicalMatch?.[1]?.trim() || null;
  const rxByNameTag = rxByMatch?.[1]?.trim() || null;
  const cleanDiagnosis = rawDiagnosis
    .replace(/\s*\[(?:Clinical|RxBy):[^\]]+\]/gi, "")
    .trim() || null;

  let linkedResourceId: string | null = null;
  if (prescription.appointment_id) {
    const { data: linkedAppt } = await supabase
      .from("appointments")
      .select("resource_id")
      .eq("id", prescription.appointment_id)
      .eq("organization_id", organization.id)
      .maybeSingle();
    linkedResourceId = linkedAppt?.resource_id ?? null;
  }

  const normalizedTag = rxByNameTag?.toLowerCase().replace(/^dr\.?\s*/i, "").trim();
  const business =
    (linkedResourceId ? (doctorsList ?? []).find((d) => d.id === linkedResourceId) : null) ??
    (normalizedTag
      ? (doctorsList ?? []).find((d) => d.name.toLowerCase().replace(/^dr\.?\s*/i, "").trim() === normalizedTag)
      : null) ??
    (doctorsList?.[0] ?? null);

  const { data: providerProfile } = business?.id
    ? await supabase
        .from("provider_profiles")
        .select("specialization,qualifications,registration_number,contact_phone")
        .eq("resource_id", business.id)
        .maybeSingle()
    : { data: null };

  const patientRaw = Array.isArray(prescription.patient) ? prescription.patient[0] : prescription.patient;
  const patient = patientRaw as {
    full_name?: string | null;
    phone?: string | null;
    age?: number | null;
    date_of_birth?: string | null;
    health_concern?: string | null;
    locality?: string | null;
    pincode?: string | null;
  } | null;

  const items = ([...(prescription.items ?? [])] as RxItemRow[]).sort((a, b) => a.sort_order - b.sort_order);
  const clinicName = profile?.business_name || organization.name;
  const clinicPhone = location?.phone || profile?.primary_phone || providerProfile?.contact_phone || "";
  const doctorRawName = business?.name || rxByNameTag || "Attending Physician";
  const doctorName = /^dr\.?\s/i.test(doctorRawName) ? doctorRawName : `Dr. ${doctorRawName}`;

  const locAddress =
    typeof location?.address === "object" && location.address
      ? [
          (location.address as Record<string, string>).line1,
          (location.address as Record<string, string>).city,
          (location.address as Record<string, string>).state,
          (location.address as Record<string, string>).postal_code,
        ]
          .filter(Boolean)
          .join(", ")
      : "";

  const patientAddress = [patient?.locality, patient?.pincode].filter(Boolean).join(", ");
  const dobDisplay = patient?.date_of_birth
    ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(patient.date_of_birth))
    : null;
  const patientDobAge = [dobDisplay ? `DOB ${dobDisplay}` : null, patient?.age != null ? `Age ${patient.age}` : null]
    .filter(Boolean)
    .join(" · ") || "—";

  const issuedDateLong = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(prescription.issued_at));

  const issuedDateShort = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(prescription.issued_at));

  const followUpLabel = prescription.follow_up_at
    ? new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }).format(new Date(prescription.follow_up_at))
    : null;

  const appBase = (process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com").replace(/\/+$/, "");
  const verifyQrDataUrl = await QRCode.toDataURL(`${appBase}/app/prescriptions/${prescription.id}`, {
    width: 112,
    margin: 1,
  }).catch(() => null);

  return (
    <main className="min-h-screen bg-slate-100 py-6 px-4 text-slate-900 print:bg-white print:p-0">
      <style>{`
        @page { size: A4; margin: 10mm 12mm; }
        @media print {
          body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .rx-page-break { break-before: page; page-break-before: always; }
        }
      `}</style>

      {/* Screen-only toolbar */}
      <header className="mx-auto mb-5 flex max-w-[820px] items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm print:hidden">
        <Brand />
        <div className="flex items-center gap-3">
          <a href="/app/contacts" className="text-xs font-semibold text-slate-600 hover:text-slate-900">
            ← Back to Patients
          </a>
          <PrintButton />
        </div>
      </header>

      {/* ==================== PAGE 1: OFFICIAL CLINICAL PRESCRIPTION ==================== */}
      <article className="mx-auto flex max-w-[820px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none min-h-[1040px] print:min-h-[270mm]">
        <div>
          {/* Top Clinic Banner */}
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0c4a6e] text-white font-bold text-lg">
                Rx
              </div>
              <div>
                <div className="text-lg font-bold tracking-tight text-slate-900">{clinicName}</div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#087fb9]">
                  Synthycon Digital Prescription
                </div>
              </div>
            </div>
            <div className="text-right text-[11px] leading-relaxed text-slate-600">
              <div className="font-semibold text-slate-800">
                {clinicName}
                {providerProfile?.specialization ? `, ${providerProfile.specialization}` : ""}
              </div>
              {locAddress && <div>{locAddress}</div>}
              {clinicPhone && <div>Phone {clinicPhone}</div>}
            </div>
          </div>

          {/* Document Title & Rx Metadata */}
          <div className="mt-5 flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Prescription</h1>
              {prescription.status && prescription.status !== "issued" && (
                <span className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                  {prescription.status}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-xs">
                <dt className="text-slate-500">Date of issue</dt>
                <dd className="font-semibold text-slate-900 text-right">{issuedDateLong}</dd>
                <dt className="text-slate-500">Rx ID</dt>
                <dd className="font-mono font-semibold text-slate-900 text-right">{prescription.prescription_number}</dd>
              </dl>
              {verifyQrDataUrl && (
                <img
                  src={verifyQrDataUrl}
                  alt={`QR verification for ${prescription.prescription_number}`}
                  width={56}
                  height={56}
                  className="rounded border border-slate-200 bg-white p-0.5"
                />
              )}
            </div>
          </div>

          {/* Prescriber & Patient Cards */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="rounded-lg border border-slate-200/80 bg-[#f3f7f9] p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">PRESCRIBER</div>
              <div className="mt-1 text-sm font-bold text-slate-900">{doctorName}</div>
              <div className="text-xs text-slate-600">
                {[providerProfile?.qualifications, providerProfile?.specialization].filter(Boolean).join(" · ") || clinicName}
              </div>
              <dl className="mt-3 grid grid-cols-[78px_1fr] gap-y-1 text-xs">
                <dt className="text-slate-500">NMC / Reg.</dt>
                <dd className="font-medium text-slate-800">{providerProfile?.registration_number || "Verified Clinician"}</dd>
                {locAddress && (
                  <>
                    <dt className="text-slate-500">Address</dt>
                    <dd className="text-slate-800">{locAddress}</dd>
                  </>
                )}
                {clinicPhone && (
                  <>
                    <dt className="text-slate-500">Phone</dt>
                    <dd className="text-slate-800">{clinicPhone}</dd>
                  </>
                )}
              </dl>
            </section>

            <section className="rounded-lg border border-slate-200/80 bg-[#f3f7f9] p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">PATIENT</div>
              <div className="mt-1 text-sm font-bold text-slate-900">{patient?.full_name || "Patient"}</div>
              <div className="text-xs text-slate-600">{patientDobAge}</div>
              <dl className="mt-3 grid grid-cols-[78px_1fr] gap-y-1 text-xs">
                <dt className="text-slate-500">Mobile</dt>
                <dd className="font-medium text-slate-800">{patient?.phone || "—"}</dd>
                <dt className="text-slate-500">Address</dt>
                <dd className="text-slate-800">{patientAddress || "—"}</dd>
                <dt className="text-slate-500">Assessment</dt>
                <dd className="font-medium text-slate-800">
                  {cleanDiagnosis || patient?.health_concern || "As noted below"}
                </dd>
                {allergiesVitals && (
                  <>
                    <dt className="text-slate-500">Clinical</dt>
                    <dd className="font-medium text-rose-700">{allergiesVitals}</dd>
                  </>
                )}
              </dl>
            </section>
          </div>

          {/* RX MEDICATIONS LIST */}
          <section className="mt-6">
            <div className="flex items-center justify-between border-b border-slate-300 pb-1.5">
              <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-widest text-[#0c4a6e]">
                <span>RX</span>
                <span className="text-slate-500">MEDICATIONS</span>
              </div>
              <span className="text-[11px] text-slate-500">
                {items.length} ({numberToWords(items.length)}) prescription{items.length === 1 ? "" : "s"} on this form
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {items.map((item, idx) => {
                const genericName = item.catalogue_snapshot?.generic_name || null;
                const sigSentence = buildIndianSigSentence(item.dosage, item.frequency, item.duration, item.instructions);
                const dispenseLabel = computeDispenseSummary(item.medicine_name, item.dosage, item.frequency, item.duration);
                const days = item.duration ? parseDurationDays(item.duration) : null;

                return (
                  <div key={`${item.sort_order}-${item.medicine_name}`} className="py-3.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="flex items-baseline gap-3">
                        <span className="w-5 text-xs font-bold text-[#0c4a6e]">{idx + 1}</span>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{item.medicine_name}</div>
                          {genericName && (
                            <div className="text-[11px] text-slate-500">Composition: {genericName}</div>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[#087fb9]">
                        Generic equivalent permitted
                      </span>
                    </div>

                    <div className="mt-2 ml-8 space-y-1 text-xs">
                      <div className="grid grid-cols-[76px_1fr]">
                        <span className="text-slate-500">Sig</span>
                        <span className="font-medium text-slate-900">{sigSentence}</span>
                      </div>
                      <div className="grid grid-cols-[76px_1fr]">
                        <span className="text-slate-500">Dispense</span>
                        <span className="font-semibold text-slate-900">
                          {dispenseLabel}
                          {days ? (
                            <span className="ml-6 font-normal text-slate-500">
                              Duration <strong className="text-slate-900">{days} days</strong>
                            </span>
                          ) : null}
                          {item.frequency ? (
                            <span className="ml-6 font-normal text-slate-500">
                              Regimen <strong className="text-slate-900">{item.frequency}</strong>
                            </span>
                          ) : null}
                        </span>
                      </div>
                      {cleanDiagnosis && (
                        <div className="grid grid-cols-[76px_1fr]">
                          <span className="text-slate-500">Indication</span>
                          <span className="text-slate-700">{cleanDiagnosis}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-200 pt-2 text-[11px] italic text-slate-400">
              No entries follow.
            </div>
          </section>

          {(prescription.tests_requested || prescription.advice) && (
            <section className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2">
              {prescription.tests_requested && (
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Tests Requested</div>
                  <p className="mt-0.5 text-slate-800 whitespace-pre-line">{prescription.tests_requested}</p>
                </div>
              )}
              {prescription.advice && (
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Clinical Advice</div>
                  <p className="mt-0.5 text-slate-800 whitespace-pre-line">{prescription.advice}</p>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Prescriber Signature & Page 1 Footer */}
        <div className="mt-8">
          <div className="grid grid-cols-2 gap-10">
            <div>
              <div className="h-9 border-b border-slate-400" />
              <div className="mt-1.5 text-[11px] text-slate-500">Prescriber signature</div>
              <div className="text-xs font-bold text-slate-900">{doctorName}</div>
              {providerProfile?.registration_number && (
                <div className="text-[11px] text-slate-600">Reg. No: {providerProfile.registration_number}</div>
              )}
            </div>
            <div>
              <div className="flex h-9 items-end border-b border-slate-400 pb-1 text-xs font-medium text-slate-800">
                {issuedDateShort}
              </div>
              <div className="mt-1.5 text-[11px] text-slate-500">Date</div>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-slate-500">
            Digitally issued via Synthycon Health OS (v{prescription.version}). Valid with clinician authorisation or QR verification.
          </p>

          <footer className="mt-5 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[10px] text-slate-500">
            <span>
              {patient?.full_name || "Patient"}
              {patient?.phone ? ` · ${patient.phone}` : ""}
            </span>
            <span>
              Rx ID {prescription.prescription_number} · Page 1 of 2
            </span>
          </footer>
        </div>
      </article>

      {/* ==================== PAGE 2: PATIENT AFTER-VISIT MEDICATION SCHEDULE ==================== */}
      <article className="rx-page-break mx-auto mt-8 flex max-w-[820px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:mt-0 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none min-h-[1040px] print:min-h-[270mm]">
        <div>
          {/* Top Clinic Banner */}
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0c4a6e] text-white font-bold text-lg">
                Rx
              </div>
              <div>
                <div className="text-lg font-bold tracking-tight text-slate-900">{clinicName}</div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#087fb9]">
                  Patient Medication Guide
                </div>
              </div>
            </div>
            <div className="text-right text-[11px] leading-relaxed text-slate-600">
              <div className="font-semibold text-slate-800">
                {clinicName}
                {providerProfile?.specialization ? `, ${providerProfile.specialization}` : ""}
              </div>
              {locAddress && <div>{locAddress}</div>}
              {clinicPhone && <div>Phone {clinicPhone}</div>}
            </div>
          </div>

          {/* After-Visit Summary Heading */}
          <div className="mt-5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#087fb9]">AFTER-VISIT SUMMARY</div>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Your medication schedule</h2>
            <p className="mt-1 text-xs text-slate-500">
              {patient?.full_name || "Patient"}
              {patientDobAge !== "—" ? ` · ${patientDobAge}` : ""} · Visit on {issuedDateLong} with {doctorName}
            </p>
            <p className="mt-3 text-sm text-slate-700">
              Follow the daily schedule below and finish the full prescribed course even if you start feeling better.
            </p>
          </div>

          {/* 4-Slot Time-of-Day Visual Grid */}
          <section className="mt-5 overflow-hidden rounded-lg border border-slate-200">
            <div className="grid grid-cols-[2.2fr_1fr_1fr_1fr_1fr] bg-[#f3f7f9] px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <div>MEDICINE</div>
              <div className="text-center">MORNING</div>
              <div className="text-center">NOON</div>
              <div className="text-center">EVENING</div>
              <div className="text-center">BEDTIME</div>
            </div>
            <div className="divide-y divide-slate-200">
              {items.map((item) => {
                const slots = parseScheduleSlots(item.frequency, item.dosage, item.instructions);
                const genericName = item.catalogue_snapshot?.generic_name || null;
                return (
                  <div
                    key={`grid-${item.sort_order}-${item.medicine_name}`}
                    className="grid grid-cols-[2.2fr_1fr_1fr_1fr_1fr] items-center px-4 py-3 text-xs"
                  >
                    <div className="pr-3">
                      <div className="font-bold text-slate-900">{item.medicine_name}</div>
                      <div className="text-[11px] text-slate-500">
                        {genericName || item.instructions || "As prescribed"}
                      </div>
                      {slots.asNeeded && (
                        <div className="mt-0.5 text-[11px] font-semibold text-amber-700">{slots.asNeeded}</div>
                      )}
                    </div>
                    <div className="text-center font-bold text-[#087fb9]">{slots.morning || ""}</div>
                    <div className="text-center font-bold text-[#087fb9]">{slots.noon || ""}</div>
                    <div className="text-center font-bold text-[#087fb9]">{slots.evening || ""}</div>
                    <div className="text-center font-bold text-[#087fb9]">{slots.bedtime || ""}</div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* How to Take Them */}
          <section className="mt-6">
            <h3 className="text-base font-bold text-slate-900">How to take them</h3>
            <div className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
              {items.map((item) => {
                const sig = buildIndianSigSentence(item.dosage, item.frequency, item.duration, item.instructions);
                const courseEnd = computeCourseEndLabel(prescription.issued_at, item.duration);
                return (
                  <div key={`how-${item.sort_order}-${item.medicine_name}`} className="grid grid-cols-1 gap-2 py-2.5 text-xs sm:grid-cols-[180px_1fr]">
                    <div className="font-bold text-slate-900">{item.medicine_name}</div>
                    <div>
                      <div className="text-slate-800">{sig}</div>
                      {courseEnd && <div className="mt-0.5 text-[11px] text-slate-500">{courseEnd}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Next Steps & Red-Flag Warning */}
          <section className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Next steps</h3>
              <div className="mt-3 space-y-3 text-xs">
                <div>
                  <div className="font-bold text-[#087fb9]">{issuedDateShort}</div>
                  <div className="font-bold text-slate-900">Pick up your medicines</div>
                  <p className="text-slate-600">Show Page 1 at your pharmacy. Ask if generic salt equivalents are needed.</p>
                </div>
                {prescription.tests_requested && (
                  <div>
                    <div className="font-bold text-[#087fb9]">Recommended tests</div>
                    <div className="font-bold text-slate-900">Complete diagnostic investigations</div>
                    <p className="text-slate-600 whitespace-pre-line">{prescription.tests_requested}</p>
                  </div>
                )}
                {followUpLabel && (
                  <div>
                    <div className="font-bold text-[#087fb9]">{followUpLabel}</div>
                    <div className="font-bold text-slate-900">Follow-up visit with {doctorName}</div>
                    <p className="text-slate-600">Bring lab reports and this medication schedule to your review visit.</p>
                  </div>
                )}
                {prescription.advice && (
                  <div>
                    <div className="font-bold text-slate-900">Doctor&apos;s advice</div>
                    <p className="text-slate-600 whitespace-pre-line">{prescription.advice}</p>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">When to get help</h3>
              <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-700">
                <p>
                  <strong className="text-rose-700">Call 108 or visit the nearest emergency hospital</strong> if your face, lips, tongue, or throat swell, or if you have severe trouble breathing or chest pain.
                </p>
                <p>
                  <strong className="text-slate-900">
                    Contact {clinicName}
                    {clinicPhone ? ` at ${clinicPhone}` : ""}
                  </strong>{" "}
                  if symptoms do not improve, fever persists, or you notice a rash, dizziness, or persistent stomach upset.
                </p>
              </div>
            </div>
          </section>
        </div>

        <footer className="mt-8 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[10px] text-slate-500">
          <span>
            {patient?.full_name || "Patient"}
            {patient?.phone ? ` · ${patient.phone}` : ""}
          </span>
          <span>
            Rx ID {prescription.prescription_number} · Page 2 of 2
          </span>
        </footer>
      </article>
    </main>
  );
}
