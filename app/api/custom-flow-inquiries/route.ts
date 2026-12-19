import { NextResponse } from "next/server";
import { escapeHtml, sendEmail } from "@/lib/email";
import { normalizeSandboxPhone } from "@/lib/sandbox/demo-engine";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      businessName?: string;
      industry?: string;
      countryCode?: string;
      phone?: string;
      workflowGoal?: string;
    };

    const name = String(body.name ?? "").trim();
    const businessName = String(body.businessName ?? "").trim();
    const industry = String(body.industry ?? "Healthcare & Clinics").trim().slice(0, 60);
    const countryCode = String(body.countryCode ?? "+91").trim();
    const phoneRaw = String(body.phone ?? "").trim();
    const workflowGoal = String(body.workflowGoal ?? "").trim();

    if (name.length < 2) {
      return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
    }
    if (businessName.length < 2) {
      return NextResponse.json({ error: "Please enter your clinic or business name." }, { status: 400 });
    }
    const parsedPhone = normalizeSandboxPhone(phoneRaw, countryCode);
    if (!parsedPhone.valid) {
      return NextResponse.json(
        { error: "Please enter a valid mobile or WhatsApp number with country code." },
        { status: 400 }
      );
    }
    if (workflowGoal.length < 5) {
      return NextResponse.json(
        { error: "Please briefly describe the Synthycon Voice flow you want to build." },
        { status: 400 }
      );
    }

    const requestCode = `FLW-${Math.floor(100000 + Math.random() * 900000)}`;
    const founderEmail = process.env.FOUNDER_ALERT_EMAIL || "support@synthycon.com";

    await sendEmail({
      from: process.env.NOTIFICATION_FROM_EMAIL || "support@omnirelay.in",
      to: [founderEmail],
      subject: `[Custom Voice Flow ${requestCode}] ${businessName} (${industry})`,
      templateId: "support_ticket",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
          <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0f766e;">Custom Synthycon Voice Flow Request</div>
          <h2 style="margin: 8px 0 16px;">${escapeHtml(businessName)} — ${escapeHtml(requestCode)}</h2>
          <p><strong>Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Industry:</strong> ${escapeHtml(industry)}</p>
          <p><strong>WhatsApp / Phone:</strong> ${escapeHtml(parsedPhone.e164)}</p>
          <div style="margin-top: 12px; padding: 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0;">
            <strong>Workflow Goal:</strong><br/>${escapeHtml(workflowGoal)}
          </div>
        </div>
      `,
    }).catch((err) => console.warn("[Custom Flow Inquiry] Email failed:", err));

    return NextResponse.json({
      success: true,
      requestCode,
      e164: parsedPhone.e164,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not submit request." },
      { status: 500 }
    );
  }
}
