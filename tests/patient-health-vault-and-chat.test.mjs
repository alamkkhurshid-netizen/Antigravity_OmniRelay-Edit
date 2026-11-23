import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

test("1. Patient Health Vault migration schema verification", () => {
  const migrationPath = path.join(
    rootDir,
    "supabase",
    "migrations",
    "20261123210000_patient_health_vault_and_clinical_chat.sql"
  );
  assert.ok(fs.existsSync(migrationPath), "Migration file must exist");
  const content = fs.readFileSync(migrationPath, "utf-8");

  assert.ok(
    content.includes("ALTER TABLE public.patient_documents ADD COLUMN IF NOT EXISTS uploaded_by_patient"),
    "Must add uploaded_by_patient column to patient_documents"
  );
  assert.ok(
    content.includes("ALTER TABLE public.patient_documents ADD COLUMN IF NOT EXISTS file_url"),
    "Must add file_url column to patient_documents"
  );
  assert.ok(
    content.includes("CREATE OR REPLACE FUNCTION public.get_patient_portal"),
    "Must extend get_patient_portal RPC"
  );
  assert.ok(
    content.includes("'documents', CASE WHEN v_session.scope IN ('records','all')"),
    "Must return documents array in get_patient_portal"
  );
  assert.ok(
    content.includes("'primary_doctor'"),
    "Must return primary_doctor in get_patient_portal"
  );
});

test("2. Patient Portal upload route validation (MIME types, file size limits)", () => {
  const uploadRoutePath = path.join(rootDir, "app", "api", "patient", "portal", "upload", "route.ts");
  assert.ok(fs.existsSync(uploadRoutePath), "Upload route file must exist");
  const content = fs.readFileSync(uploadRoutePath, "utf-8");

  assert.ok(content.includes("application/pdf"), "Must allow PDF documents");
  assert.ok(content.includes("image/jpeg") && content.includes("image/png"), "Must allow JPG and PNG images");
  assert.ok(content.includes("15 * 1024 * 1024"), "Must enforce 15MB file size limit");
  assert.ok(content.includes("uploaded_by_patient: true"), "Must mark document as uploaded by patient");
  assert.ok(content.includes("clinical-documents"), "Must use clinical-documents storage bucket");
});

test("3. Patient Portal urgent clinical chat route validation", () => {
  const chatRoutePath = path.join(rootDir, "app", "api", "patient", "portal", "chat", "route.ts");
  assert.ok(fs.existsSync(chatRoutePath), "Chat route file must exist");
  const content = fs.readFileSync(chatRoutePath, "utf-8");

  assert.ok(content.includes("resolvePatientSession"), "Must verify session token");
  assert.ok(content.includes("direction: \"incoming\""), "Patient messages must be marked incoming");
  assert.ok(content.includes("ai_paused: true"), "Must pause AI bot to ensure doctor takeover");
  assert.ok(
    content.includes("urgent_clinical_chat") || content.includes("patient_care_tasks"),
    "Must escalate urgent clinical messages to doctor/clinic notifications"
  );
});

test("4. Post-consultation Health Vault WhatsApp link dispatch endpoint", () => {
  const sendLinkRoutePath = path.join(rootDir, "app", "api", "patient", "portal", "send-link", "route.ts");
  assert.ok(fs.existsSync(sendLinkRoutePath), "Send link route file must exist");
  const content = fs.readFileSync(sendLinkRoutePath, "utf-8");

  assert.ok(content.includes("create_patient_portal_session"), "Must call create_patient_portal_session RPC");
  assert.ok(content.includes("/patient?token="), "Must construct valid patient portal link");
  assert.ok(
    content.includes("Digital Health Vault") || content.includes("Health Vault"),
    "WhatsApp message copy must highlight Digital Health Vault"
  );
  assert.ok(
    content.includes("Install App") || content.includes("Add to Home Screen"),
    "WhatsApp message copy must instruct patient to save PWA to Home Screen"
  );
});

test("5. Doctor/Staff Patient Documents endpoint", () => {
  const docRoutePath = path.join(rootDir, "app", "api", "patient", "documents", "route.ts");
  assert.ok(fs.existsSync(docRoutePath), "Doctor documents route must exist");
  const content = fs.readFileSync(docRoutePath, "utf-8");

  assert.ok(content.includes("getWorkspace"), "Must require authenticated staff workspace");
  assert.ok(content.includes("uploaded_by_patient: false"), "Doctor uploads must record staff authorship");
  assert.ok(content.includes("storage.from"), "Must upload files to storage");
});

test("6. Doctor Clinical WhatsApp Chat endpoint", () => {
  const doctorChatPath = path.join(rootDir, "app", "api", "patient", "doctor-chat", "route.ts");
  assert.ok(fs.existsSync(doctorChatPath), "Doctor chat route must exist");
  const content = fs.readFileSync(doctorChatPath, "utf-8");

  assert.ok(content.includes("getWorkspace"), "Must require staff authentication");
  assert.ok(content.includes("ai_paused: true"), "Must set ai_paused to true on doctor reply");
  assert.ok(content.includes("direction: \"outgoing\""), "Doctor replies must be marked outgoing");
});

test("7. PWA Patient Portal UI features (Home Screen prompt, tabs, WhatsApp design)", () => {
  const portalUiPath = path.join(rootDir, "app", "patient", "patient-portal.tsx");
  assert.ok(fs.existsSync(portalUiPath), "Patient portal UI file must exist");
  const content = fs.readFileSync(portalUiPath, "utf-8");

  assert.ok(content.includes("beforeinstallprompt"), "Must support PWA beforeinstallprompt");
  assert.ok(content.includes("Save as App") || content.includes("Install Health Vault App"), "Must show install banner");
  assert.ok(content.includes("activeTab === \"vault\""), "Must contain Health Vault tab");
  assert.ok(content.includes("activeTab === \"chat\""), "Must contain Urgent Chat tab");
  assert.ok(content.includes("activeTab === \"bookings\""), "Must contain Bookings tab");
  assert.ok(content.includes("#075E54") || content.includes("#075e54"), "Must use authentic WhatsApp header color");
  assert.ok(content.includes("#EFEAE2") || content.includes("#efeae2"), "Must use WhatsApp wallpaper background");
  assert.ok(content.includes("#D9FDD3") || content.includes("#d9fdd3"), "Must use WhatsApp outgoing bubble color");
  assert.ok(
    content.includes("accept=\"image/*,application/pdf\"") || content.includes("accept=\"application/pdf,image/*\""),
    "Must support camera and document upload"
  );
});

test("8. Doctor Appointment Drawer integration (Vault tab, Doctor WhatsApp tab, Complete & Document auto-link)", () => {
  const drawerPath = path.join(rootDir, "components", "appointments", "appointment-drawer.tsx");
  assert.ok(fs.existsSync(drawerPath), "Appointment drawer must exist");
  const content = fs.readFileSync(drawerPath, "utf-8");

  assert.ok(content.includes("activeTab === \"vault\""), "Must have Health Vault tab in Drawer");
  assert.ok(content.includes("activeTab === \"whatsapp\""), "Must have Doctor WhatsApp Clinical Chat tab in Drawer");
  assert.ok(content.includes("/api/patient/portal/send-link"), "Must support dispatching WhatsApp Vault link");
  assert.ok(content.includes("/api/patient/documents"), "Must fetch and upload patient documents");
  assert.ok(content.includes("/api/patient/doctor-chat"), "Must communicate over Doctor Clinical WhatsApp API");
  assert.ok(content.includes("#075E54"), "Doctor chat must feature WhatsApp green header");
  assert.ok(content.includes("#D9FDD3"), "Doctor messages must feature WhatsApp green bubbles");

  // Clinical Modal check
  const modalPath = path.join(rootDir, "components", "appointments", "clinical-modal.tsx");
  const modalContent = fs.readFileSync(modalPath, "utf-8");
  assert.ok(modalContent.includes("WhatsApp Vault"), "Clinical modal must notify doctor of automated WhatsApp Vault link");

  // use-appointments hook check
  const hookPath = path.join(rootDir, "app", "app", "appointments", "use-appointments.ts");
  const hookContent = fs.readFileSync(hookPath, "utf-8");
  assert.ok(hookContent.includes("/api/patient/portal/send-link"), "completeConsultation must automatically send Vault link via WhatsApp");
});
