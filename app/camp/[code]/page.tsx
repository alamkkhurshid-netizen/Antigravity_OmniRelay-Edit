"use client";

import { use, useEffect, useState } from "react";
import { Calendar, CheckCircle2, Loader2, MapPin, Syringe } from "lucide-react";

type PublicDriveInfo = {
  drive_code: string;
  title: string;
  drive_type: string;
  vaccine_name: string;
  location_name: string | null;
  drive_date: string;
  status: string;
  clinic_name: string;
  spots_remaining: number | null;
};

export default function PublicCampRegistrationPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const cleanCode = decodeURIComponent(String(code || "")).trim().toUpperCase();

  const [drive, setDrive] = useState<PublicDriveInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [registered, setRegistered] = useState<{
    already_registered?: boolean;
    certificate_code?: string | null;
  } | null>(null);

  useEffect(() => {
    fetch(`/api/public/camp/${encodeURIComponent(cleanCode)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.drive) {
          setLoadError(String(json.error || "Vaccination camp link is invalid or closed."));
        } else {
          setDrive(json.drive);
        }
      })
      .catch(() => setLoadError("Unable to load camp details."))
      .finally(() => setLoading(false));
  }, [cleanCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch(`/api/public/camp/${encodeURIComponent(cleanCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          age: age ? Number(age) : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(String(json.error || "Could not complete registration."));
      } else {
        setRegistered(json);
      }
    } catch {
      setSubmitError("Network error submitting registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F8FA] px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-md space-y-4">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-[11px] font-bold text-teal-800">
            <Syringe className="size-3.5" /> SYNTHYCON VACCINATION DRIVE
          </span>
        </div>

        {loading ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
            <Loader2 className="mx-auto size-6 animate-spin text-[#199A8E] mb-2" /> Loading camp schedule...
          </div>
        ) : loadError || !drive ? (
          <div className="rounded-3xl bg-white border border-rose-200 p-8 text-center space-y-2">
            <h1 className="text-lg font-extrabold text-slate-900">Camp Not Available</h1>
            <p className="text-xs text-slate-600">{loadError}</p>
          </div>
        ) : (
          <section className="overflow-hidden rounded-3xl bg-white border border-slate-200 shadow-lg">
            <header className="bg-[#071426] p-6 text-white space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                {drive.clinic_name}
              </p>
              <h1 className="text-xl font-extrabold">{drive.title}</h1>
              <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Syringe className="size-3.5 text-teal-400" /> {drive.vaccine_name}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5 text-teal-400" /> {drive.drive_date}
                </span>
                {drive.location_name && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 text-teal-400" /> {drive.location_name}
                  </span>
                )}
              </div>
              {drive.spots_remaining !== null && (
                <div className="pt-1 text-[11px] font-semibold text-teal-200">
                  {drive.spots_remaining} slot(s) remaining
                </div>
              )}
            </header>

            <div className="p-6">
              {registered ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-2">
                  <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
                  <h2 className="text-base font-extrabold text-emerald-950">
                    {registered.already_registered ? "Already Registered!" : "Camp Slot Confirmed!"}
                  </h2>
                  <p className="text-xs text-emerald-800">
                    Show your registered mobile number at the check-in desk on {drive.drive_date}. Your verified QR Vaccine Certificate will be sent directly to WhatsApp after administration.
                  </p>
                  {registered.certificate_code && (
                    <a
                      href={`/verify/vaccine/${registered.certificate_code}`}
                      className="inline-block mt-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white"
                    >
                      Open Certificate ({registered.certificate_code})
                    </a>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter recipient full name"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">10-Digit WhatsApp Mobile Number</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Age (Optional)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Years"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  {submitError && (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {submitError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#199A8E] py-3 text-xs font-extrabold text-white hover:bg-[#137c72] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Confirming Slot..." : "Register for Vaccine Drive"}
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
