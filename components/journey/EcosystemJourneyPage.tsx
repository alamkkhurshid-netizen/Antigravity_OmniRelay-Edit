"use client";

import Image from "next/image";
import Link from "next/link";
import s from "./journey.module.css";

const moments = [
  ["Monday evening", "Meera finds the clinic", "Unclear booking details", "Local search · South Kolkata", "Connect local profile to reception", "Clinic", "Evening OPD inquiry", "Local profile · specialty, hours and booking"],
  ["8:40 PM", "She calls after closing", "Reception closed", "Meera’s incoming call", "Inbound voice agent checks availability and books", "Patient", "Tue · 9:30 AM confirmed", "WhatsApp confirmation"],
  ["Before her first visit", "The clinic gives Meera a free Synthycon Care Pass", "Family health records are scattered", "Paper prescriptions · lab PDFs", "Give the patient a digital family diary", "Patient", "Meera’s Synthycon Care Pass", "A gift from her clinic · Free for the patient"],
  ["Setting up her diary", "Meera keeps a separate history for each parent", "Past records are hard to retrieve", "Meera’s prescription · her father’s lab report", "Scan with OCR and file by family profile", "Patient", "Saved prescriptions and lab reports", "Ready for future reference and the relevant doctor’s review"],
  ["8:00 AM", "Her doctor gets the schedule", "Separate chamber diaries", "Meera’s 9:30 booking", "Send the morning roster", "Doctor", "Meera · 9:30 AM · Chamber 02", "Visiting doctor’s schedule"],
  ["Elsewhere in the clinic · Chamber 03", "A doctor cancels the evening session", "Patients are still expecting to see the doctor", "Evening roster · Chamber 03", "Cancel every affected booking and automatically notify each patient", "Patient", "Your evening appointment is cancelled", "An outbound voice agent calls each affected patient to offer the next available slots"],
  ["On the rebooking call", "A patient chooses a replacement time", "The original visit has been cancelled", "Next available · Wednesday 10:30 AM", "Offer the slot and record the patient’s acceptance", "Clinic", "Wed · 10:30 AM confirmed", "Replacement appointment on the doctor’s roster"],
  ["Meanwhile · another patient", "A cancellation opens a chair", "Afternoon slot empty", "2:00 PM cancellation", "Offer slot to the waitlist", "Clinic", "2:00 PM · replacement accepted", "Meera keeps her 9:30 visit"],
  ["Tuesday morning", "Meera arrives for her visit", "Arrival unseen in chamber", "Reception · token 08", "Sync the live queue", "Doctor", "Token 08 · Meera ready", "Chamber 02"],
  ["During consultation", "The test plan goes home", "Spoken instructions fade", "“Follow up after tests”", "Draft MoM → doctor approves", "Patient", "Follow up after tests", "Care Pass · approved MoM + Rx"],
  ["Back at home", "Her prescription becomes a daily reminder", "Medication times are easy to forget", "Doctor-approved prescription", "Save the Rx and set medicine reminders", "Patient", "Medicine reminder in Synthycon Care Pass", "Original prescription stays in Meera’s diary"],
  ["After the tests", "Her report gets reviewed", "Lab PDF awaiting review", "Meera adds her report to Care Pass", "Route to Doctor Easy View", "Doctor", "Current + prior results", "Compare readings · approve guidance"],
  ["After review", "Meera knows the next step", "Guidance still at clinic", "Doctor-approved message", "Deliver to Patient Easy View", "Patient", "Reviewed report + next steps", "Care Pass · post-visit communication"],
  ["Between visits", "A home reading reaches her doctor", "Reading stays in notebook", "Mon 08:15 · 126/82 mmHg", "Sync Meera’s Care Pass log", "Doctor", "Mon 08:15 · 126/82 mmHg", "BP · blood sugar · weight"],
  ["Time to return", "Meera books directly from her diary", "Which doctor did she visit?", "Connected doctors she visited · clinic details", "Book from a doctor profile or choose a doctor at the clinic", "Clinic", "Follow-up appointment booked", "Book, cancel or reschedule in Care Pass"],
  ["Return visit", "Her history arrives with her", "Prior details scattered", "Meera’s follow-up booking", "Bring her records into one view", "Doctor", "Prior MoM + reports + home trends", "Same patient · next consultation"],
  ["Later that month", "The clinic adds a Saturday OPD", "New hours are only on the reception noticeboard", "Clinic uploads Saturday hours and doctor availability", "Publish the update and choose how to announce it", "Patient", "Saturday OPD · bookings open", "Clinic announcement in Synthycon Care Pass"],
  ["From announcement to appointment", "Meera books a Saturday visit for her father", "An announcement alone cannot reserve a slot", "Meera opens the clinic’s WhatsApp broadcast", "Check slots and book in WhatsApp", "Clinic", "Saturday · 10:00 AM confirmed", "Father’s appointment on the clinic roster"],
  ["After care", "The clinic hears how the visit went", "Feedback ends at the reception desk", "Meera completes her follow-up", "Request feedback by call or WhatsApp", "Clinic", "Meera’s feedback received", "Weekly and monthly feedback summaries"],
  ["Public feedback", "Meera shares her experience on Google", "Patients often forget to leave a review", "The clinic invites patients to leave an honest review", "Send an optional Google review link", "Clinic", "Meera chooses to post a Google review", "Her experience becomes visible to future patients"],
  ["The next local search", "Another family asks where to book", "Outdated hours or missing booking details", "“Which clinics in South Kolkata offer evening OPD?”", "Keep public profiles and specialty pages current", "Patient", "Clinic details and a booking link", "Google local search · AI search"],
  ["Visibility review", "The clinic checks how it appears", "Search visibility can change", "Updated public pages and Google reviews", "Monitor Google rankings and AI search mentions", "Clinic", "SEO & GEO visibility report", "Search placement varies by query and location"],
];

function Logo() {
  return <Image src="/brand/logos/synthycon-logo.svg" unoptimized width={140} height={40} alt="Synthycon" />;
}

export function EcosystemJourneyPage() {
  return (
    <div className={s.page}>
      <header>
        <Link href="/" aria-label="Synthycon home">
          <Logo />
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/clinics">For Clinics</Link>
          <Link href="/for-doctors">For Doctors</Link>
          <Link href="/pricing">Pricing</Link>
        </nav>
        <Link className={s.headerCta} href="/book-a-demo">
          Book a live demo ↗
        </Link>
      </header>

      <main>
        <section className={s.hero}>
          <div>
            <small>Meera’s journey · Kolkata</small>
            <h1>
              One call.
              <br />
              <em>A connected course of care.</em>
            </h1>
          </div>
          <div className={s.art}>
            <Image src="/care-story/call-portrait.webp" alt="Meera calling the closed clinic" width={545} height={515} priority />
            <Image src="/care-story/home-portrait.webp" alt="Meera recording her blood pressure at home" width={465} height={535} />
          </div>
        </section>

        <div className={s.overview}>
          <Logo />
          <span>Booking → Clinic gives Care Pass → Family diary → Doctor review → Follow-up → Feedback &amp; discovery</span>
        </div>

        <section aria-label="Meera’s continuous care journey" className={s.spine}>
          {moments.map(([time, title, gap, source, action, who, record, context]) => (
            <article
              key={title}
              className={s.scene}
              id={time === "Elsewhere in the clinic · Chamber 03" ? "doctor-cancellation" : undefined}
            >
              <div className={s.title}>
                <small>{time}</small>
                <h2>{title}</h2>
              </div>

              <div className={s.flow}>
                <div className={s.source}>
                  <small>Connection break</small>
                  <strong>{gap}</strong>
                  <span>{source}</span>
                </div>
                <div className={s.crossing}>
                  <div className={s.arc} aria-hidden="true">
                    <i />
                  </div>
                  <div className={s.action}>
                    <Logo />
                    <b>{action}</b>
                  </div>
                </div>
                <div className={s.record}>
                  <small>Reaches the {who.toLowerCase()}</small>
                  <strong>{record}</strong>
                  <span>{context}</span>
                </div>
              </div>

              {time === "Later that month" && (
                <section className={s.campaign} aria-label="One clinic update across three channels">
                  <small>Clinic campaign</small>
                  <h3>Saturday OPD · bookings open</h3>
                  <div>
                    {[
                      ["Synthycon Care Pass broadcast", "Publish the clinic’s latest notice to all its patients in the app."],
                      ["WhatsApp broadcast", "Send the announcement to subscribed patients with a booking link."],
                      ["Outbound voice agent", "Run a promotional calling campaign for patients who opted in to marketing calls."],
                    ].map(([channel, chAction]) => (
                      <div key={channel}>
                        <strong>{channel}</strong>
                        <span>{chAction}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {time === "The next local search" && (
                <section className={s.pass} aria-label="Clinic discovery">
                  <small>Public clinic information</small>
                  <h3>From a local question to the clinic profile</h3>
                  <dl>
                    <div>
                      <dt>Google search · SEO</dt>
                      <dd>Updated specialty pages, clinic hours, location and booking details.</dd>
                    </div>
                    <div>
                      <dt>AI search · GEO</dt>
                      <dd>Public clinic facts that AI search services can discover and cite in answers.</dd>
                    </div>
                  </dl>
                  <span>Meera’s lab reports, home readings and private feedback stay outside the public search content.</span>
                </section>
              )}

              {time === "Before her first visit" && (
                <section className={s.pass} aria-label="Digital health diary">
                  <small>A gift from your clinic</small>
                  <h3>Synthycon Care Pass</h3>
                  <span>Meera’s family health diary · Free for patients</span>
                  <dl>
                    {[
                      ["Family profiles", "Meera · Mother · Father"],
                      ["Medical records", "Prescriptions · Lab reports · OCR scanning"],
                      ["Home health", "Blood pressure · Weight · Blood sugar"],
                      ["Care team", "Visited doctors · Clinics · Appointments"],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              {time === "Meanwhile · another patient" && (
                <aside>Afternoon waitlist branch ↩ Back to Meera’s morning visit</aside>
              )}
            </article>
          ))}
        </section>
      </main>

      <footer>
        <Logo />
        <span>Illustrative patient journey</span>
        <nav>
          <Link href="/clinics">For Clinics</Link>
          <Link href="/for-doctors">For Doctors</Link>
          <Link href="/book-a-demo">Book a Demo</Link>
        </nav>
      </footer>
    </div>
  );
}
