import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import type { ConsultationMomSummary } from "@/lib/encounters/mom-types";

export type V2Tab = "home" | "visits" | "records" | "messages" | "health";

export type RecordFilterV2 = "all" | "reports" | "prescriptions" | "visits" | "vaccines";

export type PaymentInfo = {
  mode: "full_online" | "deposit_online";
  amount_paise: number;
  currency: string;
  status: string;
  paid_at: string | null;
};

export type PortalAppointment = {
  id: string;
  booking_reference?: string | null;
  patient_name?: string | null;
  price_paise?: number | null;
  google_maps_url?: string | null;
  token_number?: number | null;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
  payment: PaymentInfo | null;
  service_id: string;
  location_id: string;
  resource_id: string;
  service: string;
  location: string;
  provider: string;
  slug: string;
};

export type PortalRxItem = {
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
};

export type PortalPrescription = {
  id: string;
  prescription_number: string;
  issued_at: string;
  diagnosis: string | null;
  advice: string | null;
  tests_requested: string | null;
  follow_up_at: string | null;
  items: PortalRxItem[];
};

export type PortalVisit = {
  id: string;
  occurred_at: string;
  encounter_type: string;
  follow_up_at: string | null;
  follow_up_status: string | null;
};

export type PortalVaultDocument = {
  id: string;
  title: string;
  document_type: string;
  storage_path: string;
  file_url: string | null;
  mime_type: string;
  file_size_bytes: number;
  uploaded_by_patient: boolean;
  doctor_remark?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  doctor_name?: string | null;
  clinic_name?: string | null;
  organization_id?: string | null;
  ocr_status?: string | null;
  parsed_summary?: ParsedDocumentSummary | null;
  abnormal_count?: number;
  critical_flag?: boolean;
  created_at: string;
};

export type PortalDoctorMessage = {
  id: string;
  document_id?: string | null;
  document_title?: string | null;
  doctor_name: string;
  clinic_name?: string | null;
  message: string;
  is_read?: boolean;
  created_at: string;
};

export type PortalConsultationMom = {
  id: string;
  occurred_at: string;
  encounter_type: string;
  clinic_name?: string | null;
  doctor_name?: string | null;
  duration_sec?: number | null;
  mom_summary: ConsultationMomSummary;
};

export type PortalCarePlan = {
  id: string;
  title: string;
  plan_type: string;
  status: string;
  starts_on: string;
  target_date: string | null;
  next_review_at: string | null;
  reminder_status: string | null;
  reminder_scheduled_for: string | null;
};

export type PortalDataV2 = {
  scope: "bookings" | "records" | "all";
  care_pass_stage?: "pre_visit" | "active_care_pass";
  expires_at: string;
  business: string;
  organization?: {
    id?: string;
    name?: string;
    slug?: string;
    locality?: string;
    pincode?: string;
  };
  primary_doctor?: string;
  patient: {
    id?: string;
    full_name: string;
    age: number | null;
    locality: string | null;
    pincode: string | null;
    phone?: string;
  };
  appointments: PortalAppointment[];
  visits: PortalVisit[];
  prescriptions: PortalPrescription[];
  care_plans: PortalCarePlan[];
  documents?: PortalVaultDocument[];
  doctor_messages?: PortalDoctorMessage[];
  consultation_moms?: PortalConsultationMom[];
  data_requests: Array<{
    id: string;
    reference: string;
    request_type: string;
    status: string;
    created_at: string;
  }>;
};

export type FamilyMemberV2 = {
  id: string;
  full_name: string;
  relation: string;
};

export type DoseItemV2 = {
  id: string;
  name: string;
  timing: string;
  taken: boolean;
};

export type VitalReadingV2 = {
  bp: string;
  sugar: string;
  weight: string;
};

export function formatInIst(value: string, withTime = true): string {
  try {
    return new Intl.DateTimeFormat(
      "en-IN",
      withTime
        ? {
            weekday: "short",
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
            timeZone: "Asia/Kolkata",
          }
        : {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata",
          }
    ).format(new Date(value));
  } catch {
    return value;
  }
}

export function dateKeyIst(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
