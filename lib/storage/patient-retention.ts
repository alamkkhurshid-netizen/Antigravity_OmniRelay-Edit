import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteClinicalObject } from "./clinical-vault";

export const PATIENT_MAX_REPORTS = 10;
export const PATIENT_REPORT_MAX_AGE_DAYS = 365 * 3; // 3 years

type StoredDocRow = {
  id: string;
  patient_id: string;
  storage_bucket: string | null;
  storage_path: string | null;
  created_at: string;
};

async function deleteDocumentRowsAndObjects(
  admin: SupabaseClient,
  rows: StoredDocRow[]
): Promise<number> {
  if (rows.length === 0) return 0;

  await Promise.allSettled(
    rows
      .filter((r) => r.storage_bucket && r.storage_path)
      .map((r) =>
        deleteClinicalObject({
          supabaseOrAdmin: admin,
          storageBucket: String(r.storage_bucket),
          storagePath: String(r.storage_path),
        })
      )
  );

  const ids = rows.map((r) => r.id);
  const { error } = await admin.from("patient_documents").delete().in("id", ids);
  if (error) {
    console.error("[PATIENT_RETENTION] Delete error:", error.message);
    return 0;
  }
  return ids.length;
}

/**
 * Enforces per-patient retention: keeps at most `maxCount` (10) newest reports
 * and removes any report older than `maxAgeDays` (3 years).
 */
export async function enforcePatientDocumentRetention(params: {
  admin: SupabaseClient;
  patientId: string;
  maxCount?: number;
  maxAgeDays?: number;
}): Promise<number> {
  const maxCount = params.maxCount ?? PATIENT_MAX_REPORTS;
  const maxAgeDays = params.maxAgeDays ?? PATIENT_REPORT_MAX_AGE_DAYS;
  const cutoffIso = new Date(Date.now() - maxAgeDays * 86_400_000).toISOString();

  const { data, error } = await params.admin
    .from("patient_documents")
    .select("id, patient_id, storage_bucket, storage_path, created_at")
    .eq("patient_id", params.patientId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !data || data.length === 0) return 0;

  const toDelete = (data as StoredDocRow[]).filter(
    (doc, idx) => idx >= maxCount || doc.created_at < cutoffIso
  );

  return deleteDocumentRowsAndObjects(params.admin, toDelete);
}

/**
 * Daily cron sweep: deletes all patient_documents older than 3 years and
 * trims any patient with more than 10 reports down to their latest 10.
 */
export async function runPatientDocumentRetentionSweep(params: {
  admin: SupabaseClient;
  maxCount?: number;
  maxAgeDays?: number;
}): Promise<{ expiredDeleted: number; overflowDeleted: number }> {
  const maxCount = params.maxCount ?? PATIENT_MAX_REPORTS;
  const maxAgeDays = params.maxAgeDays ?? PATIENT_REPORT_MAX_AGE_DAYS;
  const cutoffIso = new Date(Date.now() - maxAgeDays * 86_400_000).toISOString();

  const { data: expiredRows } = await params.admin
    .from("patient_documents")
    .select("id, patient_id, storage_bucket, storage_path, created_at")
    .lt("created_at", cutoffIso)
    .limit(500);

  const expiredDeleted = await deleteDocumentRowsAndObjects(
    params.admin,
    (expiredRows ?? []) as StoredDocRow[]
  );

  // Check recent patient uploads and trim any patient exceeding maxCount
  const { data: recentDocs } = await params.admin
    .from("patient_documents")
    .select("patient_id")
    .order("created_at", { ascending: false })
    .limit(1000);

  const distinctPatients = Array.from(
    new Set((recentDocs ?? []).map((r: { patient_id: string }) => r.patient_id).filter(Boolean))
  );

  let overflowDeleted = 0;
  for (const patientId of distinctPatients) {
    overflowDeleted += await enforcePatientDocumentRetention({
      admin: params.admin,
      patientId,
      maxCount,
      maxAgeDays,
    });
  }

  return { expiredDeleted, overflowDeleted };
}
