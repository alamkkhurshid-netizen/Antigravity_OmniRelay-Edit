import Image from "next/image";
import Link from "next/link";
import { CareJourneyPreview } from "@/components/landing/CareJourneyPreview";
import styles from "./connected-clinics.module.css";

function Logo() {
  return (
    <Image
      src="/brand/logos/synthycon-logo.svg"
      alt="Synthycon"
      width={156}
      height={42}
      unoptimized
    />
  );
}

const pathways = [
  {
    number: "01",
    time: "8:40 PM",
    title: "An evening call becomes tomorrow’s visit.",
    missing: "Reception has closed",
    action: "AI voice answers and checks availability",
    arrives: "Meera · 9:30 AM confirmed",
    person: "Patient + doctor",
  },
  {
    number: "02",
    time: "8:00 AM",
    title: "The doctor begins with a complete roster.",
    missing: "Chambers keep separate diaries",
    action: "A personal morning briefing goes out",
    arrives: "Meera · Chamber 02",
    person: "Doctor",
  },
  {
    number: "03",
    time: "During OPD",
    title: "Every schedule change reaches the right people.",
    missing: "An empty slot or cancelled session",
    action: "Waitlist offers and outbound rebooking",
    arrives: "Updated appointments",
    person: "Clinic + patients",
  },
  {
    number: "04",
    time: "After the visit",
    title: "Clinical context travels home and returns.",
    missing: "A plan, report or home reading sits alone",
    action: "Care Pass, MoM and Easy View connect",
    arrives: "The next consultation has context",
    person: "Doctor + patient",
  },
];

export function ConnectedClinicsPage() {
  return (
    <div className={styles.site} id="top">
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <header className={styles.header}>
        <Link href="/" aria-label="Synthycon home">
          <Logo />
        </Link>
        <nav aria-label="Main navigation">
          <a href="#journey">How it works</a>
          <Link href="/clinics">For clinics</Link>
          <Link href="/for-doctors">For doctors</Link>
          <Link href="/pricing">Pricing</Link>
        </nav>
        <Link className={styles.headerCta} href="/book-a-demo">
          Book a live demo <span>↗</span>
        </Link>
      </header>

      <main id="main">
        <section className={styles.hero}>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <span className={styles.eyebrow}>THE OUTPATIENT CONNECTION LAYER</span>
              <h1>
                Everything around a visit, <em>finally connected.</em>
              </h1>
              <p>
                A patient calls after hours. A doctor’s schedule changes. A lab report arrives at
                home. Synthycon carries each moment to the next person who needs it.
              </p>
              <div className={styles.heroActions}>
                <a href="#journey">
                  Watch the journey <span>↓</span>
                </a>
                <Link href="/login?mode=signup">Explore the platform ↗</Link>
              </div>
              <div className={styles.heroFacts}>
                <span>
                  <b>24/7</b> AI voice
                </span>
                <span>
                  <b>Voice + WhatsApp</b> patient concierge
                </span>
                <span>
                  <b>Clinic · Doctor · Patient</b> one care journey
                </span>
              </div>
            </div>

            <div
              className={styles.heroCanvas}
              aria-label="An after-hours call becoming a confirmed appointment on the patient phone and doctor roster"
            >
              <div className={styles.canvasHeader}>
                <span>MONDAY · 8:40 PM</span>
                <span className={styles.onAir}>● AI RECEPTION ACTIVE</span>
              </div>
              <div className={styles.incoming}>
                <span>INCOMING CALL</span>
                <strong>“Can I see the doctor tomorrow?”</strong>
                <small>Meera · clinic reception is closed</small>
              </div>
              <div className={styles.canvasBridge}>
                <span>SYNTHYCON ANSWERS</span>
                <div>
                  <i />
                  Live roster checked
                  <i />
                </div>
              </div>
              <div className={styles.confirmations}>
                <article>
                  <span>PATIENT · WHATSAPP</span>
                  <strong>Tuesday · 9:30 AM</strong>
                  <small>Appointment confirmed</small>
                </article>
                <article>
                  <span>DOCTOR · MORNING ROSTER</span>
                  <strong>Meera · 9:30 AM</strong>
                  <small>Chamber 02</small>
                </article>
              </div>
              <div className={styles.canvasFooter}>
                One appointment. Two people informed. Before the clinic opens.
              </div>
            </div>
          </div>
        </section>

        <section className={styles.principle}>
          <p>
            Outpatient care moves between people, channels and visits.{" "}
            <strong>Synthycon keeps the information moving with it.</strong>
          </p>
          <div>
            <span>01 · ACCESS</span>
            <span>02 · OPERATIONS</span>
            <span>03 · CONTINUITY</span>
            <span>04 · GROWTH</span>
          </div>
        </section>

        <section id="journey" className={styles.journey}>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>THE CONNECTED JOURNEY</span>
            <h2>Follow what would have fallen through.</h2>
            <p>
              Each handoff has a visible gap, a specific action and a record at the destination. The
              same visit continues from inquiry to follow-up.
            </p>
          </div>
          <div className={styles.pathways}>
            {pathways.map((item) => (
              <article key={item.number}>
                <div className={styles.pathTime}>
                  <small>{item.number}</small>
                  <b>{item.time}</b>
                </div>
                <div className={styles.pathMain}>
                  <h3>{item.title}</h3>
                  <div className={styles.pathFlow}>
                    <span>{item.missing}</span>
                    <i>→</i>
                    <strong>{item.action}</strong>
                    <i>→</i>
                    <b>{item.arrives}</b>
                  </div>
                </div>
                <small className={styles.pathPerson}>
                  REACHES {item.person.toUpperCase()}
                </small>
              </article>
            ))}
          </div>
        </section>

        <CareJourneyPreview variant="clinic" />

        <section className={styles.operations} id="clinic">
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>THE CLINIC VIEW</span>
            <h2>A working day that holds together.</h2>
            <p>
              Bookings, arrivals and cancellations update the same operational picture for reception
              and visiting doctors.
            </p>
          </div>
          <div className={styles.operationalBoard}>
            <div className={styles.boardTop}>
              <span>CLINIC CLOUD · TUESDAY</span>
              <span>LIVE OPD BOARD</span>
            </div>
            <div className={styles.boardBody}>
              <div className={styles.schedule}>
                <div>
                  <span>09:30</span>
                  <strong>Meera</strong>
                  <small>Arrived · Token 08</small>
                </div>
                <div>
                  <span>14:00</span>
                  <strong>Slot released</strong>
                  <small>Patient cancelled</small>
                </div>
                <div>
                  <span>14:00</span>
                  <strong>New patient accepted</strong>
                  <small>Waitlist offer confirmed</small>
                </div>
              </div>
              <div className={styles.exception}>
                <span>CHAMBER 03 · DOCTOR UNAVAILABLE</span>
                <strong>Every affected patient receives an update.</strong>
                <p>
                  Appointments are cancelled, notices go out, and outbound voice offers the next
                  available times. An accepted replacement returns to the roster.
                </p>
                <div>
                  Session change <i>→</i> Patient notice <i>→</i> Next slot
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.care} id="care">
          <div className={styles.careHeading}>
            <span className={styles.eyebrow}>SYNTHYCON · A GIFT FROM THE CLINIC</span>
            <h2>Meera leaves with more than a prescription.</h2>
            <p>
              Her free Care Pass is a family health diary. It connects appointments, medicines,
              reports and readings from home to the right doctor at the next visit.
            </p>
          </div>
          <div className={styles.careDisplays}>
            <article className={styles.patientApp}>
              <span>SYNTHYCON · FAMILY</span>
              <h3>Health, held together.</h3>
              <div className={styles.family}>
                <b>Meera</b>
                <b>Mother</b>
                <b>Father</b>
              </div>
              <div className={styles.appRow}>
                Appointments <strong>Book · cancel · reschedule</strong>
              </div>
              <div className={styles.appRow}>
                Documents <strong>Prescription · OCR · reports</strong>
              </div>
              <div className={styles.appRow}>
                Daily health <strong>BP · sugar · weight</strong>
              </div>
              <div className={styles.appRow}>
                Reminders <strong>Medicines · vaccinations</strong>
              </div>
            </article>
            <div className={styles.careExchange}>
              <div>
                <small>DOCTOR → PATIENT</small>
                <strong>Approved MoM + digital Rx</strong>
                <span>“Follow up after tests”</span>
              </div>
              <div>
                <small>PATIENT → DOCTOR</small>
                <strong>Report + home reading</strong>
                <span>Mon 08:15 · 126/82 mmHg</span>
              </div>
              <div>
                <small>DOCTOR → PATIENT</small>
                <strong>Reviewed next step</strong>
                <span>Doctor Easy View → Patient Easy View</span>
              </div>
            </div>
          </div>
          <div className={styles.returnRecord}>
            <span>NEXT CONSULTATION</span>
            <strong>Prior MoM + reviewed reports + Meera’s dated home readings</strong>
            <span>Doctor has the context to review with her ↗</span>
          </div>
        </section>

        <section className={styles.reputation} id="growth">
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>THE GROWTH LOOP</span>
            <h2>
              Satisfaction builds reputation.
              <br />
              <em>Reputation brings the next inquiry.</em>
            </h2>
            <p>
              Follow-up feedback helps the clinic improve. Honest reviews and current public
              information help another family discover the clinic.
            </p>
          </div>
          <div className={styles.reputationFlow}>
            <div>
              <small>LISTEN</small>
              <strong>Patient feedback</strong>
              <p>Ask every patient and learn from the response.</p>
            </div>
            <div>
              <small>SHARE</small>
              <strong>Clinic announcements</strong>
              <p>
                Reach connected patients through Synthycon Care Pass, opted-in WhatsApp and outbound voice.
              </p>
            </div>
            <div>
              <small>BE FOUND</small>
              <strong>Google Maps · SEO · GEO</strong>
              <p>
                Keep clinic profiles, doctor hours and booking paths current. Monitor how the
                clinic appears in search and AI answers.
              </p>
            </div>
            <div>
              <small>CAPTURE</small>
              <strong>Next inquiry</strong>
              <p>Answer the next call and carry it into a confirmed appointment.</p>
            </div>
          </div>
        </section>

        <section className={styles.closing}>
          <Logo />
          <h2>
            From the first call
            <br />
            to the next consultation.
          </h2>
          <p>Connect clinic opportunity, doctor workflow and patient care around every visit.</p>
          <div>
            <Link href="/book-a-demo">Book a live demo ↗</Link>
            <Link href="/pricing">View clinic pricing →</Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <Logo />
        <span>Illustrative patient and interface records</span>
        <nav>
          <Link href="/security">Security</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/contact">Contact</Link>
        </nav>
      </footer>
    </div>
  );
}
