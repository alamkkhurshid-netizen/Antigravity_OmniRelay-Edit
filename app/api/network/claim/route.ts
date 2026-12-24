import crypto from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function maskPhone(phone?: string | null) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.length < 4) return null;
  return `***-***-${digits.slice(-4)}`;
}

function maskEmail(email?: string | null) {
  const value = String(email ?? "").trim();
  const at = value.indexOf("@");
  if (at <= 1) return null;
  return `${value[0]}***${value.slice(at - 1)}`;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const admin = createAdminClient();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "lookup");
  const docCode = String(body.doc_code ?? "").trim().toUpperCase();

  if (!docCode) {
    return NextResponse.json({ error: "Doctor ID (DOC-XXXXXX) is required." }, { status: 400 });
  }

  const { data: doc } = await admin
    .from("network_doctors")
    .select("id, doc_code, user_id, full_name, specialty, phone_e164, email, claim_status")
    .eq("doc_code", docCode)
    .maybeSingle();

  if (!doc) {
    return NextResponse.json({ error: `Doctor ID ${docCode} was not found.` }, { status: 404 });
  }

  const { data: links } = await admin
    .from("doctor_clinic_links")
    .select("id, organization_id, role, status, payment_mode, org:organizations(id, name, cln_code)")
    .eq("doctor_id", doc.id)
    .in("status", ["active", "pending"]);

  const linkedClinics = (links ?? []).map((l: any) => {
    const org = Array.isArray(l.org) ? l.org[0] : l.org;
    return {
      clinic_name: org?.name ?? "Clinic",
      cln_code: org?.cln_code ?? null,
      role: l.role,
      status: l.status,
    };
  });

  const userEmail = String(user.email ?? "").trim().toLowerCase();
  const userPhoneDigits = String(user.phone ?? "").replace(/\D/g, "").slice(-10);
  const docPhoneDigits = String(doc.phone_e164 ?? "").replace(/\D/g, "").slice(-10);
  const docEmail = String(doc.email ?? "").trim().toLowerCase();

  const directIdentityMatch =
    (Boolean(docEmail) && userEmail === docEmail) ||
    (Boolean(docPhoneDigits) && userPhoneDigits.length === 10 && userPhoneDigits === docPhoneDigits) ||
    doc.user_id === user.id;

  if (action === "lookup") {
    return NextResponse.json({
      ok: true,
      doctor: {
        id: doc.id,
        doc_code: doc.doc_code,
        full_name: doc.full_name,
        specialty: doc.specialty,
        claim_status: doc.claim_status,
        masked_phone: maskPhone(doc.phone_e164),
        masked_email: maskEmail(doc.email),
        already_yours: doc.user_id === user.id,
        direct_match: directIdentityMatch,
        requires_otp: !directIdentityMatch && Boolean(docEmail),
        has_contact_for_claim: Boolean(docEmail) || Boolean(docPhoneDigits && userPhoneDigits === docPhoneDigits),
      },
      linked_clinics: directIdentityMatch ? linkedClinics : [],
    });
  }

  if (action === "request_otp") {
    if (doc.user_id && doc.user_id !== user.id) {
      return NextResponse.json({ error: "This Doctor ID is already claimed by another account." }, { status: 409 });
    }
    if (!docEmail) {
      return NextResponse.json({ error: "No verified email is registered on this Doctor ID." }, { status: 400 });
    }
    const recentCutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: recentCount } = await admin
      .from("doctor_claim_challenges")
      .select("id", { count: "exact", head: true })
      .eq("doctor_id", doc.id)
      .eq("user_id", user.id)
      .gte("created_at", recentCutoff);
    if ((recentCount ?? 0) >= 3) {
      return NextResponse.json({ error: "Too many verification codes requested. Wait 15 minutes." }, { status: 429 });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    await admin.from("doctor_claim_challenges").insert({
      doctor_id: doc.id,
      user_id: user.id,
      otp_code: otpCode,
    });

    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.NOTIFICATION_FROM_EMAIL || "Synthycon <notifications@omnirelay.in>";
    if (apiKey && docEmail) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [docEmail],
          subject: `Verify your Synthycon Doctor ID (${doc.doc_code}): ${otpCode}`,
          html: `<p>Your 6-digit verification code to claim <strong>${doc.doc_code}</strong> is:</p><h2>${otpCode}</h2><p>Valid for 15 minutes.</p>`,
        }),
      }).catch(() => null);
    }

    return NextResponse.json({
      ok: true,
      sent_to_email: Boolean(apiKey && docEmail),
      masked_email: maskEmail(doc.email),
    });
  }

  if (action === "claim") {
    if (doc.user_id && doc.user_id !== user.id) {
      return NextResponse.json({ error: "This Doctor ID is already claimed by another account." }, { status: 409 });
    }

    const otpCode = String(body.otp_code ?? "").trim();

    let verified = directIdentityMatch;
    if (!verified && otpCode && /^\d{6}$/.test(otpCode)) {
      const { data: challenge } = await admin
        .from("doctor_claim_challenges")
        .select("id, otp_code, attempts")
        .eq("doctor_id", doc.id)
        .eq("user_id", user.id)
        .is("verified_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (challenge) {
        const attempts = Number((challenge as { attempts?: number }).attempts ?? 0);
        if (attempts >= 5) {
          return NextResponse.json(
            { error: "Maximum OTP verification attempts exceeded. Request a new code." },
            { status: 429 }
          );
        }
        const storedBuf = Buffer.from(String(challenge.otp_code || ""), "utf8");
        const suppliedBuf = Buffer.from(otpCode, "utf8");
        const otpMatch = storedBuf.length === suppliedBuf.length && crypto.timingSafeEqual(storedBuf, suppliedBuf);
        if (otpMatch) {
          verified = true;
          await admin
            .from("doctor_claim_challenges")
            .update({ verified_at: new Date().toISOString() })
            .eq("id", challenge.id);
        } else {
          await admin
            .from("doctor_claim_challenges")
            .update({ attempts: attempts + 1 })
            .eq("id", challenge.id);
        }
      }
    }

    if (!verified) {
      return NextResponse.json(
        { error: "Sign in with the email/phone registered on this Doctor ID, or enter the 6-digit email OTP." },
        { status: 403 }
      );
    }

    let claimQuery = admin
      .from("network_doctors")
      .update({
        user_id: user.id,
        claim_status: "claimed",
        email: doc.email || (userEmail || null),
        updated_at: new Date().toISOString(),
      })
      .eq("id", doc.id);

    claimQuery = doc.user_id ? claimQuery.eq("user_id", user.id) : claimQuery.is("user_id", null);

    const { data: claimedRow, error: updateErr } = await claimQuery.select("id").maybeSingle();

    if (updateErr || !claimedRow) {
      return NextResponse.json(
        { error: updateErr?.message || "This Doctor ID was already claimed by another user." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      ok: true,
      doctor: { id: doc.id, doc_code: doc.doc_code, full_name: doc.full_name },
      linked_clinics: linkedClinics,
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
