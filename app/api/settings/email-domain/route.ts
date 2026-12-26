import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import {
  extractEmailAddress,
  extractEmailDomain,
  isFreeWebmailDomain,
  resolveEmailSender,
  sendEmail,
  escapeHtml,
} from "@/lib/email";

const RESEND_DOMAINS_URL = "https://api.resend.com/domains";

export async function POST(request: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { organization, user } = gate;

    const emailEnt = await checkFeatureEntitlement(organization.id, "email_campaigns_enabled");
    if (!emailEnt.allowed) {
      return NextResponse.json(
        { error: emailEnt.reason || "Custom email domains require Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: "verify_domain" | "test_send";
      customFromEmail?: string;
      replyToEmail?: string;
      senderName?: string;
      mode?: "platform_reply_to" | "custom_domain";
      testRecipient?: string;
    };

    const action = body.action || "verify_domain";
    const apiKey = process.env.RESEND_API_KEY;
    const extra = ((organization.extra || {}) as Record<string, unknown>) || {};

    if (action === "test_send") {
      const recipient = extractEmailAddress(body.testRecipient || user.email || "");
      if (!recipient.includes("@")) {
        return NextResponse.json({ error: "Enter a valid recipient email for the test send." }, { status: 400 });
      }

      const previewExtra: Record<string, unknown> = {
        ...extra,
        email_sender: {
          ...((extra.email_sender as Record<string, unknown>) || {}),
          mode: body.mode || ((extra.email_sender as Record<string, unknown>)?.mode as string) || "platform_reply_to",
          senderName: body.senderName ?? ((extra.email_sender as Record<string, unknown>)?.senderName as string),
          replyToEmail: body.replyToEmail ?? ((extra.email_sender as Record<string, unknown>)?.replyToEmail as string),
          customFromEmail: body.customFromEmail ?? ((extra.email_sender as Record<string, unknown>)?.customFromEmail as string),
        },
      };

      const resolved = resolveEmailSender({
        orgName: organization.name,
        orgExtra: previewExtra,
        fallbackReplyTo: user.email || undefined,
      });

      const sendRes = await sendEmail({
        from: resolved.from,
        replyTo: resolved.replyTo,
        to: recipient,
        subject: `[Test] Email configuration for ${organization.name}`,
        organizationId: organization.id,
        templateId: "support_ticket",
        html: `
          <div style="font-family:sans-serif;max-width:560px;padding:20px;border:1px solid #e2e8f0;border-radius:10px;">
            <h2 style="margin-top:0;color:#0d9488;">Synthycon Email Sender Test</h2>
            <p>This test confirms your email configuration for <strong>${escapeHtml(organization.name)}</strong>.</p>
            <p><strong>Active Mode:</strong> ${escapeHtml(resolved.mode)}</p>
            <p><strong>From Header:</strong> <code>${escapeHtml(resolved.from)}</code></p>
            <p><strong>Reply-To Header:</strong> <code>${escapeHtml(resolved.replyTo || "(none)")}</code></p>
          </div>
        `,
      });

      if (!sendRes.success) {
        return NextResponse.json({ error: sendRes.error || "Test email failed." }, { status: 502 });
      }

      return NextResponse.json({
        ok: true,
        simulated: Boolean(sendRes.simulated),
        messageId: sendRes.messageId || null,
        resolved,
      });
    }

    // --- action === "verify_domain" ---
    const customEmail = extractEmailAddress(body.customFromEmail);
    if (!customEmail.includes("@")) {
      return NextResponse.json({ error: "Enter a valid sender email (e.g. care@yourclinic.in)." }, { status: 400 });
    }
    if (isFreeWebmailDomain(customEmail)) {
      return NextResponse.json(
        {
          error:
            "Free webmail domains (Gmail, Yahoo, Outlook) cannot be verified as a custom sender domain. Choose Option 1 (Synthycon Domain + Reply-To) instead.",
        },
        { status: 400 }
      );
    }

    const domainName = extractEmailDomain(customEmail);
    const reservedDomains = ["omnirelay.in", "synthycon.com", "resend.dev", "resend.com"];
    if (!domainName || reservedDomains.some((d) => domainName === d || domainName.endsWith(`.${d}`))) {
      return NextResponse.json(
        { error: "Platform and shared system domains cannot be claimed as a custom clinic domain." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const { data: conflictOrgs } = await admin
      .from("organizations")
      .select("id, extra")
      .neq("id", organization.id)
      .limit(500);
    const claimedByAnother = (conflictOrgs ?? []).some((row) => {
      const es = ((row.extra as Record<string, unknown> | null)?.email_sender ?? {}) as Record<string, unknown>;
      const otherEmail = extractEmailAddress(typeof es.customFromEmail === "string" ? es.customFromEmail : "");
      return otherEmail.includes("@") && extractEmailDomain(otherEmail) === domainName && Boolean(es.customDomainVerified);
    });
    if (claimedByAnother) {
      return NextResponse.json(
        { error: "This email domain is already verified and claimed by another organization." },
        { status: 409 }
      );
    }

    if (!apiKey) {
      return NextResponse.json({
        ok: true,
        simulated: true,
        domain: domainName,
        status: "pending",
        verified: false,
        records: [],
        message: "RESEND_API_KEY is not configured in this environment. Add it to verify domains live.",
      });
    }

    const headers = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    };

    // 1. Check existing domains in Resend
    const listRes = await fetch(RESEND_DOMAINS_URL, { headers });
    const listData = (await listRes.json().catch(() => ({}))) as {
      data?: Array<{ id: string; name: string; status: string }>;
    };
    let domainObj = (listData.data || []).find((d) => d.name.toLowerCase() === domainName);

    // 2. Register domain in Resend if missing
    if (!domainObj) {
      const createRes = await fetch(RESEND_DOMAINS_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: domainName }),
      });
      const created = (await createRes.json().catch(() => ({}))) as {
        id?: string;
        name?: string;
        status?: string;
        message?: string;
      };
      if (!createRes.ok || !created.id) {
        return NextResponse.json(
          { error: created.message || "Failed to register domain with Resend." },
          { status: 502 }
        );
      }
      domainObj = { id: created.id, name: created.name || domainName, status: created.status || "not_started" };
    }

    // 3. Trigger verification check if not yet verified
    if (domainObj.status !== "verified") {
      await fetch(`${RESEND_DOMAINS_URL}/${domainObj.id}/verify`, { method: "POST", headers }).catch(() => null);
    }

    // 4. Fetch full domain details including DNS records
    const detailRes = await fetch(`${RESEND_DOMAINS_URL}/${domainObj.id}`, { headers });
    const detail = (await detailRes.json().catch(() => ({}))) as {
      id?: string;
      name?: string;
      status?: string;
      records?: Array<{ record: string; name: string; type: string; value: string; status?: string }>;
    };

    const verified = detail.status === "verified";
    const currentSender = (extra.email_sender as Record<string, unknown>) || {};
    await admin
      .from("organizations")
      .update({
        extra: {
          ...extra,
          email_sender: {
            ...currentSender,
            mode: verified ? "custom_domain" : currentSender.mode || "platform_reply_to",
            customFromEmail: customEmail,
            customDomainVerified: verified,
            resendDomainId: domainObj.id,
          },
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", organization.id);

    return NextResponse.json({
      ok: true,
      domain: domainName,
      domainId: domainObj.id,
      status: detail.status || domainObj.status,
      verified,
      records: detail.records || [],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to process email domain request.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
