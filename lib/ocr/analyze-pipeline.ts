import type { SupabaseClient } from "@supabase/supabase-js";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";
import { matchIndianMedicines } from "./indian-drug-matcher";
import { normalizeLabParameters } from "./lab-normalizer";
import { getClinicalOcrProvider } from "./provider";
import type { ParsedDocumentSummary, ParsedLabResult } from "./types";

const MAX_REMOTE_DOC_BYTES = 10 * 1024 * 1024;

export async function analyzeAndCacheDocument(params: {
  admin: SupabaseClient;
  documentId: string;
  force?: boolean;
  inlineBase64?: string;
  inlineMimeType?: string;
}): Promise<
  | { ok: true; cached: boolean; summary: ParsedDocumentSummary }
  | { ok: false; status: number; error: string }
> {
  const { admin, documentId, force = false } = params;

  const { data: doc, error: docErr } = await admin
    .from("patient_documents")
    .select(
      "id, organization_id, patient_id, document_type, title, storage_bucket, storage_path, mime_type, network_doctor_id, ocr_status, parsed_summary"
    )
    .eq("id", documentId)
    .maybeSingle();

  if (docErr || !doc) {
    return { ok: false, status: 404, error: "Document not found." };
  }

  // "Parse Once, Cache Forever"
  if (!force && doc.ocr_status === "completed" && doc.parsed_summary) {
    return {
      ok: true,
      cached: true,
      summary: doc.parsed_summary as ParsedDocumentSummary,
    };
  }

  const provider = getClinicalOcrProvider();
  if (!provider) {
    return { ok: false, status: 503, error: "Vision engine is not configured." };
  }

  let base64Data = (params.inlineBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
  const mimeType = String(
    params.inlineMimeType || doc.mime_type || "application/pdf"
  ).toLowerCase();

  if (!base64Data) {
    const signedUrl = await signClinicalObjectUrl({
      supabaseOrAdmin: admin,
      storageBucket: doc.storage_bucket,
      storagePath: doc.storage_path,
      expiresInSeconds: 300,
    });
    if (!signedUrl) {
      return { ok: false, status: 404, error: "Stored clinical file could not be accessed." };
    }
    const fetchRes = await fetch(signedUrl, { signal: AbortSignal.timeout(15000) }).catch(
      () => null
    );
    if (!fetchRes?.ok) {
      return { ok: false, status: 502, error: "Unable to read clinical file from storage." };
    }
    const buf = Buffer.from(await fetchRes.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_REMOTE_DOC_BYTES) {
      return {
        ok: false,
        status: 422,
        error: "Document exceeds inline analysis size limit (7 MB).",
      };
    }
    base64Data = buf.toString("base64");
  }

  // Atomic Compare-And-Swap (CAS) claim to prevent duplicate concurrent Gemini calls
  if (!force) {
    const staleCutoff = new Date(Date.now() - 90_000).toISOString();
    const { data: claimed } = await admin
      .from("patient_documents")
      .update({ ocr_status: "processing", ocr_started_at: new Date().toISOString() })
      .eq("id", doc.id)
      .or(`ocr_status.is.null,ocr_status.in.(none,pending,failed),and(ocr_status.eq.processing,or(ocr_started_at.is.null,ocr_started_at.lt.${staleCutoff}))`)
      .select("id")
      .maybeSingle();
    if (!claimed) {
      const { data: freshDoc } = await admin
        .from("patient_documents")
        .select("parsed_summary")
        .eq("id", doc.id)
        .maybeSingle();
      return {
        ok: true,
        cached: true,
        summary: ((freshDoc?.parsed_summary ?? doc.parsed_summary) ?? {
          version: 1,
          kind: "lab_report",
          headline: "Analysis already in progress.",
          clinician_digest: "Analysis in progress.",
          overall_confidence: 0,
          provider: "pending",
          analyzed_at: new Date().toISOString(),
          follow_up_days: null,
          allergies_detected: [],
        }) as ParsedDocumentSummary,
      };
    }
  } else {
    await admin
      .from("patient_documents")
      .update({ ocr_status: "processing", ocr_started_at: new Date().toISOString() })
      .eq("id", doc.id);
  }

  try {
    const visionOut = await provider.extractClinicalDocument({
      base64Data,
      mimeType,
      documentTypeHint: doc.document_type,
      escalateIfUnclear: true,
    });

    // Fetch patient profile concerns/allergies + prior parsed lab observations across ALL historical reports
    const [{ data: profileRow }, { data: priorDocs }, { data: priorObsRows }] = await Promise.all([
      admin
        .from("patient_profiles")
        .select("phone, health_concern, patient_summary")
        .eq("id", doc.patient_id)
        .maybeSingle(),
      admin
        .from("patient_documents")
        .select("id, parsed_summary, created_at")
        .eq("patient_id", doc.patient_id)
        .eq("ocr_status", "completed")
        .not("parsed_summary->lab", "is", null)
        .neq("id", doc.id)
        .order("created_at", { ascending: false })
        .limit(5),
      admin
        .from("patient_lab_observations")
        .select("canonical_code, value_numeric, value_display, unit_canonical")
        .eq("patient_id", doc.patient_id)
        .neq("document_id", doc.id)
        .order("observed_at", { ascending: false })
        .limit(120),
    ]);

    const priorLabDoc = (priorDocs ?? []).find(
      (p: any) => p.parsed_summary && p.parsed_summary.lab
    );
    let priorLabSummary: ParsedLabResult | null = priorLabDoc?.parsed_summary?.lab ?? null;

    // Merge longitudinal observations so deltas still work even across different lab panels
    if (Array.isArray(priorObsRows) && priorObsRows.length > 0) {
      const seenCodes = new Set<string>();
      const obsParams = [];
      for (const row of priorObsRows) {
        const code = String(row.canonical_code || "").trim();
        if (!code || seenCodes.has(code)) continue;
        seenCodes.add(code);
        obsParams.push({
          key: code,
          name: code,
          value_numeric: typeof row.value_numeric === "number" ? row.value_numeric : null,
          value_display: String(row.value_display || ""),
          unit: String(row.unit_canonical || ""),
          reference_range: "",
          status: "normal" as const,
          delta_from_previous: null,
          delta_direction: null,
          patient_note: null,
        });
      }
      if (obsParams.length > 0) {
        priorLabSummary = {
          ...(priorLabSummary ?? {
            report_title: "Prior Lab",
            lab_name: null,
            report_date: null,
            summary_headline: "",
            clinician_digest: "",
            patient_takeaways: [],
            abnormal_count: 0,
            critical_flag: false,
            follow_up_cues: [],
          }),
          parameters: obsParams,
        };
      }
    }

    const knownAllergies = [...visionOut.allergies_detected];
    if (profileRow?.health_concern && /allerg/i.test(String(profileRow.health_concern))) {
      knownAllergies.push(String(profileRow.health_concern));
    }

    const labResult =
      visionOut.lab_parameters.length > 0 || visionOut.kind === "lab_report"
        ? normalizeLabParameters({
            rawParams: visionOut.lab_parameters,
            priorLabSummary,
            reportTitle: visionOut.report_title || String(doc.title || "Lab Report"),
            labName: visionOut.lab_name,
            reportDate: visionOut.report_date,
            visionTakeaways: visionOut.patient_takeaways,
            followUpCues: visionOut.follow_up_instructions,
          })
        : null;

    let rxResult = null;
    if (visionOut.rx_medicines.length > 0) {
      const matched = await matchIndianMedicines({
        admin,
        organizationId: String(doc.organization_id),
        rawMedicines: visionOut.rx_medicines,
        knownAllergies,
      });
      rxResult = {
        medicines: matched,
        diagnosis_context: visionOut.diagnosis_context,
        doctor_name: visionOut.doctor_name,
        follow_up_days: visionOut.follow_up_days,
        advice: visionOut.follow_up_instructions[0] ?? null,
        overall_confidence: visionOut.confidence,
      };
    }

    const dischargeResult =
      visionOut.follow_up_instructions.length > 0 || visionOut.warning_signs.length > 0
        ? {
            follow_up_instructions: visionOut.follow_up_instructions,
            warning_signs: visionOut.warning_signs,
            follow_up_days: visionOut.follow_up_days,
          }
        : null;

    const abnormalCount = labResult?.abnormal_count ?? 0;
    const criticalFlag = labResult?.critical_flag ?? false;

    const clinicianDigest =
      labResult?.clinician_digest ||
      (rxResult
        ? `${rxResult.medicines.length} medicine(s) extracted from Rx`
        : visionOut.patient_takeaways[0] || visionOut.report_title);

    const headline =
      labResult?.summary_headline ||
      (rxResult
        ? `${rxResult.medicines.length} medicine(s) identified — tap to review & confirm.`
        : visionOut.patient_takeaways[0] || visionOut.report_title);

    const summary: ParsedDocumentSummary = {
      version: 1,
      kind: visionOut.kind,
      headline,
      clinician_digest: clinicianDigest,
      overall_confidence: Number(visionOut.confidence.toFixed(3)),
      provider: visionOut.provider_used,
      analyzed_at: new Date().toISOString(),
      follow_up_days: visionOut.follow_up_days,
      allergies_detected: knownAllergies.slice(0, 6),
      rx: rxResult,
      lab: labResult,
      discharge: dischargeResult,
    };

    const { error: completeErr } = await admin
      .from("patient_documents")
      .update({
        ocr_status: "completed",
        ocr_provider: visionOut.provider_used,
        ocr_confidence: Number(visionOut.confidence.toFixed(3)),
        parsed_summary: summary,
        abnormal_count: abnormalCount,
        critical_flag: criticalFlag,
        parsed_at: summary.analyzed_at,
      })
      .eq("id", doc.id);

    if (completeErr) {
      console.error("[OCR Pipeline] Failed to save completed summary:", completeErr.message);
      return { ok: false, status: 500, error: "Failed to persist analyzed report summary." };
    }

    // Persist longitudinal lab observations & shadow AI usage ledger (non-blocking)
    if (labResult && labResult.parameters.length > 0) {
      try {
        const parseObservedAt = (raw: string | null | undefined, fallback: string): string => {
          const s = String(raw || "").trim();
          if (!s) return fallback;
          const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          if (dmy) {
            const d = Number(dmy[1]);
            const m = Number(dmy[2]);
            const y = Number(dmy[3]);
            if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
              const dt = new Date(Date.UTC(y, m - 1, d));
              if (!Number.isNaN(dt.getTime()) && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
                return dt.toISOString();
              }
            }
          }
          const parsed = new Date(s);
          return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
        };

        const observedAtIso = parseObservedAt(labResult.report_date, summary.analyzed_at);
        const dedupedObs = new Map<string, Record<string, unknown>>();
        for (const p of labResult.parameters) {
          if (!dedupedObs.has(p.key)) {
            dedupedObs.set(p.key, {
              organization_id: doc.organization_id,
              patient_id: doc.patient_id,
              document_id: doc.id,
              canonical_code: p.key,
              raw_name_normalized: p.key,
              system_group: p.system_group ?? "other",
              value_numeric: p.value_numeric,
              value_display: p.value_display,
              unit_canonical: p.unit,
              ref_low: p.ref_low ?? null,
              ref_high: p.ref_high ?? null,
              severity_tier: p.severity_tier ?? "normal",
              pct_out_of_range: p.pct_out_of_range ?? null,
              observed_at: observedAtIso,
            });
          }
        }
        const { error: obsErr } = await admin
          .from("patient_lab_observations")
          .upsert(Array.from(dedupedObs.values()), { onConflict: "document_id,raw_name_normalized" });
        if (obsErr) {
          console.error("[OCR Pipeline] patient_lab_observations upsert error:", obsErr.message);
        }
      } catch (obsEx) {
        console.error("[OCR Pipeline] patient_lab_observations error:", obsEx);
      }
    }

    try {
      const billingPeriod = new Date().toISOString().slice(0, 7);
      await admin.from("ai_usage_ledger").upsert(
        {
          organization_id: doc.organization_id,
          patient_id: doc.patient_id,
          document_id: doc.id,
          event_type: "ocr_extract",
          provider: visionOut.provider_used,
          billable: true,
          billing_period: billingPeriod,
          idempotency_key: `ocr:${doc.id}:v1`,
        },
        { onConflict: "idempotency_key" }
      );
    } catch {
      // Non-blocking if migration pending
    }

    // Emit priority notification if critical out-of-range lab values detected
    if (criticalFlag && doc.organization_id) {
      try {
        const recipients = new Set<string>();
        if (doc.network_doctor_id) {
          const { data: nd } = await admin
            .from("network_doctors")
            .select("user_id")
            .eq("id", doc.network_doctor_id)
            .maybeSingle();
          if (nd?.user_id) recipients.add(String(nd.user_id));
        }
        const { data: clinicStaff } = await admin
          .from("agents")
          .select("user_id")
          .eq("organization_id", doc.organization_id)
          .eq("ai", false)
          .not("user_id", "is", null)
          .limit(6);
        for (const ag of clinicStaff ?? []) {
          if (ag.user_id) recipients.add(String(ag.user_id));
        }
        if (recipients.size > 0) {
          await admin.from("app_notifications").insert(
            Array.from(recipients).map((uid) => ({
              organization_id: doc.organization_id,
              recipient_user_id: uid,
              notification_type: "record_uploaded",
              priority: "high",
              title: `Critical Lab Flag: ${doc.title || "Report"}`.slice(0, 160),
              body: clinicianDigest.slice(0, 200),
              href: `/app/contacts?patient=${doc.patient_id}&tab=summary`,
              entity_type: "patient_document",
              entity_id: doc.id,
              escalation_level: 1,
            }))
          );
        }
      } catch {
        // Non-blocking notification failure
      }
    }

    return { ok: true, cached: false, summary };
  } catch (err) {
    await admin
      .from("patient_documents")
      .update({ ocr_status: "failed" })
      .eq("id", doc.id);
    console.error("[OCR_ANALYZE] Document parse failed:", err);
    return {
      ok: false,
      status: 422,
      error: "Could not extract structured parameters from this document.",
    };
  }
}
