import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_CLINICAL_BUCKET = "clinical-documents";

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

function readR2Config(): R2Config | null {
  const accountId = (process.env.R2_ACCOUNT_ID ?? "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? "").trim();
  const bucket = (process.env.R2_CLINICAL_BUCKET ?? "").trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

function encodeS3ObjectKey(key: string): string {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
    .join("/");
}

function hmacSha256(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, "auto");
  const kService = hmacSha256(kRegion, "s3");
  return hmacSha256(kService, "aws4_request");
}

function formatAmzDate(now = new Date()): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function signR2Request(params: {
  cfg: R2Config;
  method: "PUT" | "DELETE";
  bucketName: string;
  objectKey: string;
  body?: Buffer;
  contentType?: string;
}): { url: string; headers: Record<string, string> } {
  const { cfg, method, bucketName, objectKey, body, contentType } = params;
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(bucketName)}/${encodeS3ObjectKey(objectKey)}`;
  const { amzDate, dateStamp } = formatAmzDate();
  const payloadHash = crypto
    .createHash("sha256")
    .update(body ?? Buffer.alloc(0))
    .digest("hex");

  const headerPairs: Array<[string, string]> = [
    ["host", host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  if (contentType && method === "PUT") {
    headerPairs.push(["content-type", contentType]);
  }
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = headerPairs.map(([k]) => k).join(";");
  const canonicalRequest = `${method}\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const canonicalRequestHash = crypto.createHash("sha256").update(canonicalRequest, "utf8").digest("hex");
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${canonicalRequestHash}`;
  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  const headers: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType && method === "PUT") {
    headers["Content-Type"] = contentType;
  }

  return {
    url: `https://${host}${canonicalUri}`,
    headers,
  };
}

export function createR2PresignedGetUrl(params: {
  storageBucket: string;
  storagePath: string;
  expiresInSeconds?: number;
}): string | null {
  const cfg = readR2Config();
  if (!cfg) return null;

  const cleanBucket = params.storageBucket.startsWith("r2:")
    ? params.storageBucket.slice(3).trim() || cfg.bucket
    : cfg.bucket;
  if (cleanBucket !== cfg.bucket) {
    return null;
  }

  const expiresIn = Math.max(60, Math.min(3600, Math.round(params.expiresInSeconds ?? 900)));
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cleanBucket)}/${encodeS3ObjectKey(params.storagePath)}`;
  const { amzDate, dateStamp } = formatAmzDate();
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const queryParams: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${cfg.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresIn)],
    ["X-Amz-SignedHeaders", "host"],
    ["response-content-disposition", "attachment"],
  ];
  queryParams.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalQueryString = queryParams
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  const canonicalRequest = `GET\n${canonicalUri}\n${canonicalQueryString}\nhost:${host}\n\nhost\nUNSIGNED-PAYLOAD`;
  const canonicalRequestHash = crypto.createHash("sha256").update(canonicalRequest, "utf8").digest("hex");
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${canonicalRequestHash}`;
  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

export async function uploadClinicalObject(params: {
  supabaseOrAdmin: SupabaseClient;
  path: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ ok: true; storageBucket: string; storagePath: string } | { ok: false; error: string }> {
  const { supabaseOrAdmin, path, buffer, mimeType } = params;
  const r2 = readR2Config();

  if (r2) {
    try {
      const signed = signR2Request({
        cfg: r2,
        method: "PUT",
        bucketName: r2.bucket,
        objectKey: path,
        body: buffer,
        contentType: mimeType,
      });
      const res = await fetch(signed.url, {
        method: "PUT",
        headers: signed.headers,
        body: new Uint8Array(buffer),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        return { ok: true, storageBucket: `r2:${r2.bucket}`, storagePath: path };
      }
      const errBody = await res.text().catch(() => "");
      console.warn(`[ClinicalVault] R2 PUT failed (${res.status}), falling back to Supabase Storage:`, errBody.slice(0, 160));
    } catch (err) {
      console.warn("[ClinicalVault] R2 PUT error, falling back to Supabase Storage:", err);
    }
  }

  let { error } = await supabaseOrAdmin.storage
    .from(SUPABASE_CLINICAL_BUCKET)
    .upload(path, buffer, { contentType: mimeType, upsert: false });

  if (error && /bucket not found|row-level security/i.test(error.message || "")) {
    try {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const admin = createAdminClient();
      if (/bucket not found/i.test(error.message || "")) {
        await admin.storage.createBucket(SUPABASE_CLINICAL_BUCKET, {
          public: false,
          fileSizeLimit: 10 * 1024 * 1024,
        });
      }
      const retry = await admin.storage
        .from(SUPABASE_CLINICAL_BUCKET)
        .upload(path, buffer, { contentType: mimeType, upsert: false });
      error = retry.error;
    } catch (bucketErr) {
      console.warn("[ClinicalVault] Admin storage fallback failed:", bucketErr);
    }
  }

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, storageBucket: SUPABASE_CLINICAL_BUCKET, storagePath: path };
}

export async function signClinicalObjectUrl(params: {
  supabaseOrAdmin: SupabaseClient;
  storageBucket?: string | null;
  storagePath?: string | null;
  expiresInSeconds?: number;
}): Promise<string | null> {
  const path = String(params.storagePath ?? "").trim();
  if (!path) return null;

  const bucket = String(params.storageBucket ?? "").trim();
  const expiresIn = Math.max(60, Math.min(3600, Math.round(params.expiresInSeconds ?? 900)));

  if (bucket.startsWith("r2:")) {
    return createR2PresignedGetUrl({
      storageBucket: bucket,
      storagePath: path,
      expiresInSeconds: expiresIn,
    });
  }

  if (bucket && bucket !== SUPABASE_CLINICAL_BUCKET) {
    return null;
  }

  const { data } = await params.supabaseOrAdmin.storage
    .from(SUPABASE_CLINICAL_BUCKET)
    .createSignedUrl(path, expiresIn);

  return data?.signedUrl ?? null;
}

export async function deleteClinicalObject(params: {
  supabaseOrAdmin: SupabaseClient;
  storageBucket?: string | null;
  storagePath?: string | null;
}): Promise<void> {
  const path = String(params.storagePath ?? "").trim();
  if (!path) return;

  const bucket = String(params.storageBucket ?? "").trim();
  if (bucket.startsWith("r2:")) {
    const r2 = readR2Config();
    if (!r2) return;
    const cleanBucket = bucket.slice(3).trim() || r2.bucket;
    if (cleanBucket !== r2.bucket) return;
    const signed = signR2Request({
      cfg: r2,
      method: "DELETE",
      bucketName: cleanBucket,
      objectKey: path,
    });
    await fetch(signed.url, {
      method: "DELETE",
      headers: signed.headers,
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    return;
  }

  await params.supabaseOrAdmin.storage
    .from(SUPABASE_CLINICAL_BUCKET)
    .remove([path])
    .catch(() => null);
}
