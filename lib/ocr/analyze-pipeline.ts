import type { SupabaseClient } from "@supabase/supabase-js";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";
import { matchIndianMedicines } from "./indian-drug-matcher";
import { normalizeLabParameters } from "./lab-normalizer";
import { getClinicalOcrProvider } from "./provider";
import type { ParsedDocumentSummary, ParsedLabResult } from "./types";

const MAX_REMOTE_DOC_BYTES = 7 * 1024 * 1024;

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

  await admin
    .from("patient_documents")
    .update({ ocr_status: "processing" })
    .eq("id", doc.id);

  try {
    const visionOut = await provider.extractClinicalDocument({
      base64Data,
      mimeType,
      documentTypeHint: doc.document_type,
      escalateIfUnclear: true,
    });

    // Fetch patient profile concerns/allergies + prior parsed lab report for delta trends
    const [{ data: profileRow }, { data: priorDocs }] = await Promise.all([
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
        .neq("id", doc.id)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const priorLabDoc = (priorDocs ?? []).find(
      (p: any) => p.parsed_summary && p.parsed_summary.lab
    );
    const priorLabSummary: ParsedLabResult | null = priorLabDoc?.parsed_summary?.lab ?? null;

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

    await admin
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
