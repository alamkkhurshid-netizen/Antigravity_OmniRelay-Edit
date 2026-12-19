import { NextResponse } from "next/server";
import { escapeHtml, sendEmail } from "@/lib/email";
import { normalizeSandboxPhone } from "@/lib/sandbox/demo-engine";

function formatCalendarWindow(dateStr: string, timeLabel: string): { startUtc: string; endUtc: string } | null {
  // Parse YYYY-MM-DD and 12-hour IST label like "10:30 AM" into Google Calendar UTC string
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(timeLabel.trim());
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  let hour = Number(timeMatch[1]) % 12;
  if (timeMatch[3].toUpperCase() === "PM") hour += 12;
  const minute = Number(timeMatch[2]);

  // IST is UTC+05:30 -> subtract 330 minutes
  const utcMs = Date.UTC(year, month - 1, day, hour, minute) - 330 * 60 * 1000;
  const start = new Date(utcMs);
  const end = new Date(utcMs + 30 * 60 * 1000);
  if (Number.isNaN(start.getTime())) return null;

  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}00Z`;

  return { startUtc: fmt(start), endUtc: fmt(end) };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "submit" | "schedule";
      name?: string;
      email?: string;
      countryCode?: string;
      phone?: string;
      role?: string;
      companyName?: string;
      website?: string;
      notes?: string;
      source?: string;
      requestCode?: string;
      schedulePlatform?: "google_meet" | "zoom";
      scheduledDate?: string;
      scheduledTime?: string;
      timezone?: string;
    };

    const action = body.action === "schedule" ? "schedule" : "submit";
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim();
    const countryCode = String(body.countryCode ?? "+91").trim();
    const phoneRaw = String(body.phone ?? "").trim();
    const role = String(body.role ?? "Founder / CEO").trim().slice(0, 60);
    const companyName = String(body.companyName ?? "").trim();
    const website = String(body.website ?? "").trim().slice(0, 140);
    const notes = String(body.notes ?? "").trim().slice(0, 1000);
    const source = String(body.source ?? "book_a_demo").trim().slice(0, 60);

    if (name.length < 2) {
      return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid work email address." }, { status: 400 });
    }
    const parsedPhone = normalizeSandboxPhone(phoneRaw, countryCode);
    if (!parsedPhone.valid) {
      return NextResponse.json(
        { error: "Please enter a valid phone or WhatsApp number." },
        { status: 400 }
      );
    }
    if (companyName.length < 2) {
      return NextResponse.json({ error: "Please enter your clinic or company name." }, { status: 400 });
    }

    const requestCode = String(body.requestCode ?? "").trim() || `DEM-${Math.floor(100000 + Math.random() * 900000)}`;
    const founderEmail = process.env.FOUNDER_ALERT_EMAIL || "connect@synthycon.com";

    if (action === "schedule") {
      const platform = body.schedulePlatform === "zoom" ? "zoom" : "google_meet";
      const platformLabel = platform === "zoom" ? "Zoom Meeting" : "Google Meet";
      const scheduledDate = String(body.scheduledDate ?? "").trim();
      const scheduledTime = String(body.scheduledTime ?? "").trim();
      const timezone = String(body.timezone ?? "IST (Asia/Kolkata)").trim().slice(0, 50);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) || scheduledTime.length < 4) {
        return NextResponse.json(
          { error: "Please choose a valid appointment date and time slot." },
          { status: 400 }
        );
      }

      const calWindow = formatCalendarWindow(scheduledDate, scheduledTime);
      const calendarTitle = `Synthycon Walkthrough (${platformLabel}) — ${companyName}`;
      const calendarDetails = `Demo walkthrough for ${name} (${companyName}, ${parsedPhone.e164}). Platform: ${platformLabel}. Ref: ${requestCode}. WhatsApp Desk: +91 93304 83304.`;
      const googleCalendarUrl = calWindow
        ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(calendarTitle)}&dates=${calWindow.startUtc}/${calWindow.endUtc}&details=${encodeURIComponent(calendarDetails)}&location=${encodeURIComponent(platformLabel)}`
        : null;

      await Promise.all([
        sendEmail({
          to: [founderEmail],
          subject: `[Appointment ${requestCode}] ${platformLabel} on ${scheduledDate} at ${scheduledTime} — ${companyName}`,
          templateId: "support_ticket",
          html: `
            <div style="font-family: sans-serif; max-width: 600px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
              <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0f766e;">${escapeHtml(platformLabel)} Demo Appointment</div>
              <h2 style="margin: 8px 0 16px;">${escapeHtml(companyName)} — ${escapeHtml(requestCode)}</h2>
              <p><strong>Platform:</strong> ${escapeHtml(platformLabel)}</p>
              <p><strong>Date &amp; Time:</strong> ${escapeHtml(scheduledDate)} · ${escapeHtml(scheduledTime)} (${escapeHtml(timezone)})</p>
              <p><strong>Contact:</strong> ${escapeHtml(name)} (${escapeHtml(role)})</p>
              <p><strong>Email:</strong> ${escapeHtml(email)}</p>
              <p><strong>Phone / WhatsApp:</strong> ${escapeHtml(parsedPhone.e164)}</p>
              ${website ? `<p><strong>Website:</strong> ${escapeHtml(website)}</p>` : ""}
              ${notes ? `<p><strong>Notes:</strong> ${escapeHtml(notes)}</p>` : ""}
            </div>
          `,
        }).catch((err) => console.warn("[Contact Demo Schedule] Founder email failed:", err)),
        sendEmail({
          to: [email],
          subject: `Your Synthycon ${platformLabel} Walkthrough (${scheduledDate} · ${scheduledTime})`,
          templateId: "support_ticket",
          html: `
            <div style="font-family: sans-serif; max-width: 600px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
              <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #4f46e5;">Synthycon Solutions Team</div>
              <h2 style="margin: 8px 0 14px;">Walkthrough Request Confirmed (${escapeHtml(requestCode)})</h2>
              <p>Hi ${escapeHtml(name)},</p>
              <p>We have logged your <strong>${escapeHtml(platformLabel)}</strong> walkthrough request for <strong>${escapeHtml(companyName)}</strong>:</p>
              <ul>
                <li><strong>Date:</strong> ${escapeHtml(scheduledDate)}</li>
                <li><strong>Time:</strong> ${escapeHtml(scheduledTime)} (${escapeHtml(timezone)})</li>
                <li><strong>Platform:</strong> ${escapeHtml(platformLabel)}</li>
              </ul>
              <p>Our team will share the live ${escapeHtml(platformLabel)} join link shortly before the session. Need anything sooner? Reply to this email or WhatsApp us at <strong>+91 93304 83304</strong>.</p>
            </div>
          `,
        }).catch((err) => console.warn("[Contact Demo Schedule] Visitor email failed:", err)),
      ]);

      return NextResponse.json({
        success: true,
        requestCode,
        e164: parsedPhone.e164,
        platformLabel,
        scheduledDate,
        scheduledTime,
        googleCalendarUrl,
      });
    }

    await sendEmail({
      to: [founderEmail],
      subject: `[Demo / Contact ${requestCode}] ${companyName} (${role})`,
      templateId: "support_ticket",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
          <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #4f46e5;">Synthycon Lead (${escapeHtml(source)})</div>
          <h2 style="margin: 8px 0 16px;">${escapeHtml(companyName)} — ${escapeHtml(requestCode)}</h2>
          <p><strong>Full Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Work Email:</strong> ${escapeHtml(email)}</p>
          <p><strong>Phone / WhatsApp:</strong> ${escapeHtml(parsedPhone.e164)}</p>
          <p><strong>Role:</strong> ${escapeHtml(role)}</p>
          ${website ? `<p><strong>Website:</strong> ${escapeHtml(website)}</p>` : ""}
          ${notes ? `<div style="margin-top: 12px; padding: 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0;"><strong>Requirement / Notes:</strong><br/>${escapeHtml(notes)}</div>` : ""}
        </div>
      `,
    }).catch((err) => console.warn("[Contact Demo] Founder email failed:", err));

    return NextResponse.json({
      success: true,
      requestCode,
      e164: parsedPhone.e164,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not submit your request." },
      { status: 500 }
    );
  }
}
