import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { supabase, organization } = gate;

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Document not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const { data: document } = await supabase
    .from("patient_documents")
    .select("storage_bucket,storage_path")
    .eq("id", id)
    .eq("organization_id", organization.id)
    .maybeSingle();
  if (!document) return NextResponse.json({ error: "Document not found." }, { status: 404, headers: NO_STORE_HEADERS });

  let storageSigner = supabase;
  if (process.env.SUPABASE_SECRET_KEY) {
    storageSigner = createAdminClient();
  }

  const signedUrl = await signClinicalObjectUrl({
    supabaseOrAdmin: storageSigner,
    storageBucket: document.storage_bucket,
    storagePath: document.storage_path,
    expiresInSeconds: 120,
  });
  if (!signedUrl) {
    return NextResponse.json({ error: "Document could not be opened." }, { status: 400, headers: NO_STORE_HEADERS });
  }
  return NextResponse.redirect(signedUrl, { headers: NO_STORE_HEADERS });
}
