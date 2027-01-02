"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  MedicineLookup,
  type MedicineCatalogueSelection,
} from "./medicine-lookup";
import { getPatientJourneyStatus } from "./patient-journey";
import { compressMedicalImageForUpload } from "@/lib/patient/compress-image";
import { formatIndianPhoneDisplay, formatStatusLabel } from "@/lib/ui/format";

const ClinicalScanCropper = dynamic(
  () => import("@/components/ocr/clinical-scan-cropper").then((m) => m.ClinicalScanCropper),
  { ssr: false }
);
const RxConfirmSheet = dynamic(
  () => import("@/components/ocr/rx-confirm-sheet").then((m) => m.RxConfirmSheet),
  { ssr: false }
);
const LabSummaryCard = dynamic(
  () => import("@/components/ocr/lab-summary-card").then((m) => m.LabSummaryCard),
  { ssr: false }
);
const PatientImmunizationPanel = dynamic(
  () => import("@/components/immunization/patient-immunization-panel").then((m) => m.PatientImmunizationPanel),
  { ssr: false }
);
const ConsultationVoiceRecorder = dynamic(
  () => import("@/components/encounters/consultation-voice-recorder").then((m) => m.ConsultationVoiceRecorder),
  { ssr: false }
);
const EncounterMomCard = dynamic(
  () => import("@/components/encounters/encounter-mom-card").then((m) => m.EncounterMomCard),
  { ssr: false }
);
import {
  deriveFollowUpLocalInput,
  INDIA_METRO_CONSULTATION_LANGUAGES,
  type ConsultationMomSummary,
} from "@/lib/encounters/mom-types";
import type { ParsedMedicineItem } from "@/lib/ocr/types";
import {
  Activity,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClockAlert,
  Copy,
  Droplets,
  ExternalLink,
  FileText,
  HeartPulse,
  MessageSquare,
  Phone,
  Pill,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  INDIAN_RX_PROTOCOLS,
  INDIAN_FREQUENCY_CHIPS,
  INDIAN_TIMING_CHIPS,
  INDIAN_DURATION_CHIPS,
  defaultReminderTimesForFrequency,
  parseDurationDays,
  recordFrequentMedicines,
  type IndianRxProtocol,
} from "@/lib/rx/indian-rx-helpers";
import {
  COMMON_DIAGNOSTIC_TEST_CHIPS,
  SPECIALTY_NAMES,
  SUGGESTED_TESTS_BY_CODE,
  TOP_CONDITIONS_BY_CODE,
  UNIVERSAL_CLINICAL_FLAGS,
  computeFollowUpLocalInput,
  loadSpecialtyConditionsCatalog,
  mapSpecializationToCode,
  type ClinicalConditionItem,
} from "@/lib/rx/specialty-conditions";

export type {
  Patient,
  PatientGuardianLink,
  PatientAppointment,
  PatientEncounter,
  Prescription,
  PatientDocument,
  PatientConsentEvent,
  PatientCareTask,
  PatientCarePlan,
  PatientCarePassSummary,
  CarePlanReminder,
  ClinicStaff,
  MedicineDraft,
} from "./patient-types";
export { emptyMedicine } from "./patient-types";
import {
  type Patient,
  type PatientGuardianLink,
  type PatientAppointment,
  type PatientEncounter,
  type Prescription,
  type PatientDocument,
  type PatientConsentEvent,
  type PatientCareTask,
  type PatientCarePlan,
  type PatientCarePassSummary,
  type CarePlanReminder,
  type ClinicStaff,
  type MedicineDraft,
  emptyMedicine,
  carePlanTemplates,
  dateLabel,
} from "./patient-types";

const activeStatuses=["pending","payment_pending","confirmed","rescheduling_required"];
type VoiceFollowUp = {
  id: string;
  followup_type: string;
  doctor_name?: string | null;
  vaccine_name?: string | null;
  dose_number?: string | null;
  reason?: string | null;
  due_at: string;
  priority: string;
  status: string;
  preferred_language?: string | null;
  ai_call_enabled?: boolean | null;
  ai_call_status?: string | null;
  ai_call_attempts?: number | null;
  recommended_tests?: Array<{ test_name: string; prep_note?: string }> | null;
  sos_condition?: string | null;
};

export interface PatientDirectoryDrawerOnlyMode {
  initialAppointmentId?: string;
  initialDoctorName?: string;
  onClose: () => void;
  onAppointmentCompleted?: (appointmentId: string) => void;
}

export function PatientDirectory({patients,appointments,encounters,prescriptions,documents,consentEvents,tasks,carePlans,carePlanReminders,staff,guardianLinks,doctors=[],locations=[],carePassSummaries=[],canManageFamily,nowIso,drawerOnlyMode}:{patients:Patient[];appointments:PatientAppointment[];encounters:PatientEncounter[];prescriptions:Prescription[];documents:PatientDocument[];consentEvents:PatientConsentEvent[];tasks:PatientCareTask[];carePlans:PatientCarePlan[];carePlanReminders:CarePlanReminder[];staff:ClinicStaff[];guardianLinks:PatientGuardianLink[];doctors?:{id:string;name:string;specialization?:string|null}[];locations?:{id:string;name:string}[];carePassSummaries?:PatientCarePassSummary[];canManageFamily:boolean;nowIso:string;drawerOnlyMode?:PatientDirectoryDrawerOnlyMode}) {
  const [docRemarkDrafts,setDocRemarkDrafts]=useState<Record<string,string>>({});
  const [savingRemarkId,setSavingRemarkId]=useState<string|null>(null);
  const carePassByPatient=useMemo(()=>new Map(carePassSummaries.map((c)=>[c.patient_id,c])),[carePassSummaries]);
  const [patientRows,setPatientRows]=useState(patients);
  const [encounterRows,setEncounterRows]=useState(encounters);
  const [prescriptionRows,setPrescriptionRows]=useState(prescriptions);
  const [documentRows,setDocumentRows]=useState(documents);
  const [taskRows,setTaskRows]=useState(tasks);
  const [carePlanRows,setCarePlanRows]=useState(carePlans);
  const [carePlanReminderRows,setCarePlanReminderRows]=useState(carePlanReminders);
  const [guardianRows,setGuardianRows]=useState(guardianLinks);
  const [medicines,setMedicines]=useState<MedicineDraft[]>([emptyMedicine()]);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState<"all"|"needs_action"|"follow_up"|"tasks"|"overdue"|"upcoming">("all");
  const [doctorFilter,setDoctorFilter]=useState("");
  const [chamberFilter,setChamberFilter]=useState("");
  const [dateFilter,setDateFilter]=useState("");
  const [activeId,setActiveId]=useState<string|null>(drawerOnlyMode?(patients[0]?.id??null):null);
  const [editing,setEditing]=useState(false);
  const [recording,setRecording]=useState(Boolean(drawerOnlyMode));
  const [prescribing,setPrescribing]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [creatingTask,setCreatingTask]=useState(false);
  const [creatingCarePlan,setCreatingCarePlan]=useState(false);
  const [carePlanTemplate,setCarePlanTemplate]=useState<keyof typeof carePlanTemplates>("custom");
  const [managingFamily,setManagingFamily]=useState(false);
  const [schedulingVoiceFollowup,setSchedulingVoiceFollowup]=useState(false);
  const [voiceFollowups,setVoiceFollowups]=useState<VoiceFollowUp[]>([]);
  const [voiceFollowupType,setVoiceFollowupType]=useState("routine_followup");
  const [voiceFollowupDueAt,setVoiceFollowupDueAt]=useState("");
  const [saving,setSaving]=useState(false);
  const [sendingRxWhatsapp,setSendingRxWhatsapp]=useState(false);
  const [rxDiagnosis,setRxDiagnosis]=useState("");
  const [rxAllergiesVitals,setRxAllergiesVitals]=useState("");
  const [rxTestsRequested,setRxTestsRequested]=useState("");
  const [rxFollowUpAt,setRxFollowUpAt]=useState("");
  const [rxFollowUpHint,setRxFollowUpHint]=useState("");
  const [selectedCondition,setSelectedCondition]=useState<ClinicalConditionItem|null>(null);
  const [allCatalogConditions,setAllCatalogConditions]=useState<ClinicalConditionItem[]>([]);
  const [conditionSearch,setConditionSearch]=useState("");
  const [conditionDropdownOpen,setConditionDropdownOpen]=useState(false);
  const [searchAllSpecialties,setSearchAllSpecialties]=useState(false);
  const [rxDoctorName,setRxDoctorName]=useState("");
  const [rxAutoSendWhatsapp,setRxAutoSendWhatsapp]=useState(true);
  const [lastRxDoctorName,setLastRxDoctorName]=useState("your doctor");
  const [lastRxWhatsappSent,setLastRxWhatsappSent]=useState(false);
  const [drawerTab,setDrawerTab]=useState<"overview"|"summary"|"chat"|"history"|"care">("overview");
  const [summaryLinkCopied,setSummaryLinkCopied]=useState(false);
  const [crmChatMessages,setCrmChatMessages]=useState<Array<{id:string;chatScope?:string;direction:string;text:string;senderLabel?:string|null;attachmentUrl?:string|null;attachmentType?:string|null;timestamp:string}>>([]);
  const [crmChatLoading,setCrmChatLoading]=useState(false);
  const [crmChatDraft,setCrmChatDraft]=useState("");
  const [crmChatScope,setCrmChatScope]=useState<"doctor_direct"|"clinic_desk">("doctor_direct");
  const [crmChatSending,setCrmChatSending]=useState(false);
  const [crmChatFeedback,setCrmChatFeedback]=useState("");
  const [crmPostVisitOpen,setCrmPostVisitOpen]=useState(false);
  const [crmWhatsappOpen,setCrmWhatsappOpen]=useState(false);
  const crmChatEndRef=useRef<HTMLDivElement>(null);
  const [rxAdvice,setRxAdvice]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [issuedPrescriptionId,setIssuedPrescriptionId]=useState<string|null>(null);
  const [encounterFollowUpAt,setEncounterFollowUpAt]=useState("");
  const [encounterDoctorName,setEncounterDoctorName]=useState(drawerOnlyMode?.initialDoctorName??"");
  const [encounterDiagnosis,setEncounterDiagnosis]=useState("");
  const [encounterClinicalNote,setEncounterClinicalNote]=useState("");
  const [encounterTreatmentPlan,setEncounterTreatmentPlan]=useState("");
  const [encounterTranscript,setEncounterTranscript]=useState("");
  const [encounterDurationSec,setEncounterDurationSec]=useState(0);
  const [encounterMomSummary,setEncounterMomSummary]=useState<ConsultationMomSummary|null>(null);
  const [encounterShareMom,setEncounterShareMom]=useState(false);
  const [encounterAutoVoiceCall,setEncounterAutoVoiceCall]=useState(true);
  const [encounterAutoWhatsapp,setEncounterAutoWhatsapp]=useState(true);
  const [encounterAutoLabPrep,setEncounterAutoLabPrep]=useState(true);
  const [encounterPreferredLang,setEncounterPreferredLang]=useState("");
  const [togglingMomId,setTogglingMomId]=useState<string|null>(null);
  const [crmCropFile,setCrmCropFile]=useState<File|null>(null);
  const [crmScanningRx,setCrmScanningRx]=useState(false);
  const [crmRxItems,setCrmRxItems]=useState<ParsedMedicineItem[]>([]);
  const [crmRxPreviewUrl,setCrmRxPreviewUrl]=useState<string|null>(null);
  const [crmRxMeta,setCrmRxMeta]=useState<{diagnosisContext?:string|null;advice?:string|null;providerUsed?:string|null;escalatedToPro?:boolean}>({});
  const [crmConfirmOpen,setCrmConfirmOpen]=useState(false);
  const [crmConfirmBusy,setCrmConfirmBusy]=useState(false);
  const [crmConfirmError,setCrmConfirmError]=useState("");
  const now=new Date(nowIso).getTime();
  const patientAppointments=useMemo(()=>{
    const grouped=new Map<string,PatientAppointment[]>();
    for(const item of appointments){if(!item.patient_id)continue;const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[appointments]);
  const patientEncounters=useMemo(()=>{
    const grouped=new Map<string,PatientEncounter[]>();
    for(const item of encounterRows){const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[encounterRows]);
  const patientPrescriptions=useMemo(()=>{
    const grouped=new Map<string,Prescription[]>();
    for(const item of prescriptionRows){const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[prescriptionRows]);
  const patientDocuments=useMemo(()=>{
    const grouped=new Map<string,PatientDocument[]>();
    for(const item of documentRows){const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[documentRows]);
  const patientConsentEvents=useMemo(()=>{
    const grouped=new Map<string,PatientConsentEvent[]>();
    for(const item of consentEvents){const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[consentEvents]);
  const patientTasks=useMemo(()=>{
    const grouped=new Map<string,PatientCareTask[]>();
    for(const item of taskRows){const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[taskRows]);
  const patientCarePlans=useMemo(()=>{
    const grouped=new Map<string,PatientCarePlan[]>();
    for(const item of carePlanRows){const list=grouped.get(item.patient_id);if(list)list.push(item);else grouped.set(item.patient_id,[item]);}
    return grouped;
  },[carePlanRows]);
  const patientJourneys=useMemo(()=>new Map(patientRows.map((patient)=>{
    const patientEncounterRows=patientEncounters.get(patient.id)??[];
    const patientTaskRows=patientTasks.get(patient.id)??[];
    return [patient.id,getPatientJourneyStatus({
      hasPhone:Boolean(patient.phone),hasAge:patient.age!=null,hasHealthConcern:Boolean(patient.health_concern),
      hasLocation:Boolean(patient.locality),hasPincode:Boolean(patient.pincode),careConsent:patient.care_communications_consent,
      encounterCount:patientEncounterRows.length,prescriptionCount:(patientPrescriptions.get(patient.id)??[]).length,
      documentCount:(patientDocuments.get(patient.id)??[]).length,
      activeFollowUpCount:patientEncounterRows.filter((item)=>item.follow_up_at&&["scheduled","due"].includes(item.follow_up_status)).length,
      openTaskCount:patientTaskRows.filter((item)=>["open","in_progress"].includes(item.status)).length,
      activeCarePlanCount:(patientCarePlans.get(patient.id)??[]).filter((item)=>item.status==="active").length,
    })];
  })),[patientRows,patientEncounters,patientPrescriptions,patientDocuments,patientTasks,patientCarePlans]);
  const rows=useMemo(()=>patientRows.filter((patient)=>{
    const haystack=[patient.full_name,patient.phone,patient.email,patient.health_concern,patient.locality,patient.pincode].filter(Boolean).join(" ").toLowerCase();
    const matchesQuery=haystack.includes(query.trim().toLowerCase());
    const visits=patientAppointments.get(patient.id)??[];
    const notes=patientEncounters.get(patient.id)??[];
    const careTasks=patientTasks.get(patient.id)??[];
    const matchesFilter=filter==="all"
      ||(filter==="needs_action"&&!patientJourneys.get(patient.id)?.ready)
      ||(filter==="upcoming"&&visits.some((item)=>activeStatuses.includes(item.status)&&new Date(item.starts_at).getTime()>now))
      ||(filter==="follow_up"&&notes.some((item)=>item.follow_up_at&&["scheduled","due"].includes(item.follow_up_status)))
      ||(filter==="tasks"&&careTasks.some((item)=>["open","in_progress"].includes(item.status)))
      ||(filter==="overdue"&&(notes.some((item)=>item.follow_up_at&&new Date(item.follow_up_at).getTime()<now&&["scheduled","due"].includes(item.follow_up_status))||careTasks.some((item)=>item.due_at&&new Date(item.due_at).getTime()<now&&["open","in_progress"].includes(item.status))));
    const matchesDoctor=!doctorFilter||visits.some((item)=>(item.resource?.name??"")===doctorFilter);
    const matchesChamber=!chamberFilter||visits.some((item)=>(item.location?.name??"")===chamberFilter);
    const matchesDate=!dateFilter||visits.some((item)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date(item.starts_at))===dateFilter);
    return matchesQuery&&matchesFilter&&matchesDoctor&&matchesChamber&&matchesDate;
  }),[patientRows,query,filter,doctorFilter,chamberFilter,dateFilter,patientAppointments,patientEncounters,patientTasks,patientJourneys,now]);
  const active=patientRows.find((patient)=>patient.id===activeId)??null;
  const timeline=active?[...(patientAppointments.get(active.id)??[])].sort((a,b)=>new Date(b.starts_at).getTime()-new Date(a.starts_at).getTime()):[];
  const clinicalTimeline=active?[...(patientEncounters.get(active.id)??[])].sort((a,b)=>new Date(b.occurred_at).getTime()-new Date(a.occurred_at).getTime()):[];
  const activePrescriptions=active?[...(patientPrescriptions.get(active.id)??[])].sort((a,b)=>new Date(b.issued_at).getTime()-new Date(a.issued_at).getTime()):[];
  const activeDocuments=active?[...(patientDocuments.get(active.id)??[])].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()):[];
  const activeConsentEvents=active?[...(patientConsentEvents.get(active.id)??[])].sort((a,b)=>new Date(b.captured_at).getTime()-new Date(a.captured_at).getTime()):[];
  const activeTasks=active?[...(patientTasks.get(active.id)??[])].filter((item)=>["open","in_progress"].includes(item.status)).sort((a,b)=>(a.due_at?new Date(a.due_at).getTime():Number.MAX_SAFE_INTEGER)-(b.due_at?new Date(b.due_at).getTime():Number.MAX_SAFE_INTEGER)):[];
  const activeCarePlans=active?[...(patientCarePlans.get(active.id)??[])].filter((item)=>["active","paused"].includes(item.status)).sort((a,b)=>(a.next_review_at?new Date(a.next_review_at).getTime():Number.MAX_SAFE_INTEGER)-(b.next_review_at?new Date(b.next_review_at).getTime():Number.MAX_SAFE_INTEGER)):[];
  const activeGuardians=active?guardianRows.filter((item)=>item.patient_id===active.id):[];
  const activeFollowUps=clinicalTimeline.filter((item)=>item.follow_up_at&&["scheduled","due"].includes(item.follow_up_status)).sort((a,b)=>new Date(a.follow_up_at!).getTime()-new Date(b.follow_up_at!).getTime());
  const {
    visitedCount,
    followUps,
    consented,
    followUpPatients,
    overduePatients,
    openTaskCount,
    overdueTaskCount,
    readyPatients,
    documentedVisits,
    activatedCarePlans,
  } = useMemo(() => ({
    visitedCount: patientRows.filter((patient)=>(patientAppointments.get(patient.id)??[]).some((item)=>new Date(item.starts_at).getTime()<now&&item.status!=="cancelled")).length,
    followUps: appointments.filter((item)=>activeStatuses.includes(item.status)&&new Date(item.starts_at).getTime()>now).length,
    consented: patientRows.filter((patient)=>patient.marketing_consent).length,
    followUpPatients: patientRows.filter((patient)=>(patientEncounters.get(patient.id)??[]).some((item)=>item.follow_up_at&&["scheduled","due"].includes(item.follow_up_status))).length,
    overduePatients: patientRows.filter((patient)=>(patientEncounters.get(patient.id)??[]).some((item)=>item.follow_up_at&&new Date(item.follow_up_at).getTime()<now&&["scheduled","due"].includes(item.follow_up_status))).length,
    openTaskCount: taskRows.filter((item)=>["open","in_progress"].includes(item.status)).length,
    overdueTaskCount: taskRows.filter((item)=>item.due_at&&new Date(item.due_at).getTime()<now&&["open","in_progress"].includes(item.status)).length,
    readyPatients: patientRows.filter((patient)=>patientJourneys.get(patient.id)?.ready).length,
    documentedVisits: patientRows.filter((patient)=>(patientEncounters.get(patient.id)??[]).length>0).length,
    activatedCarePlans: patientRows.filter((patient)=>(patientCarePlans.get(patient.id)??[]).some((item)=>item.status==="active")).length,
  }), [patientRows, appointments, patientAppointments, patientEncounters, taskRows, patientJourneys, patientCarePlans, now]);
  const activeJourney=active?patientJourneys.get(active.id)??null:null;

  async function saveProfile(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving)return;
    setSaving(true);setError("");setNotice("");
    const data=new FormData(event.currentTarget);
    const response=await fetch("/api/contacts/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      patientId:active.id,contactAddress:active.phone,fullName:data.get("fullName"),email:data.get("email"),
      age:data.get("age")?Number(data.get("age")):null,healthConcern:data.get("healthConcern"),
      locality:data.get("locality"),pincode:data.get("pincode"),patientSummary:data.get("patientSummary"),
      careConsent:data.get("careConsent")==="on",marketingConsent:data.get("marketingConsent")==="on",
    })});
    const result=await response.json().catch(()=>({})) as {patient?:Patient;error?:string};
    if(!response.ok||!result.patient)setError(result.error??"Profile could not be saved.");
    else{setPatientRows((current)=>current.map((item)=>item.id===result.patient!.id?{...result.patient!,avatar_url:item.avatar_url}:item));setEditing(false);setNotice("Patient profile saved.");}
    setSaving(false);
  }

  async function saveEncounter(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving)return;
    setSaving(true);setError("");setIssuedPrescriptionId(null);
    const data=new FormData(event.currentTarget);
    const response=await fetch("/api/patients/encounters",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      patientId:active.id,appointmentId:data.get("appointmentId")||null,encounterType:data.get("encounterType"),
      occurredAt:data.get("occurredAt"),diagnosis:encounterDiagnosis,clinicalNote:encounterClinicalNote,
      treatmentPlan:encounterTreatmentPlan,doctorName:encounterDoctorName||timeline[0]?.resource?.name||doctors[0]?.name||null,
      followUpAt:data.get("followUpAt")||null,
      momSummary:encounterMomSummary,transcriptText:encounterTranscript||null,
      transcriptDurationSec:encounterDurationSec||null,shareMomWithPatient:encounterShareMom,
      automationPlan:{
        enableFollowupCall:encounterAutoVoiceCall,
        enableFollowupWhatsapp:encounterAutoWhatsapp,
        enableLabPrepReminders:encounterAutoLabPrep,
        preferredLanguage:encounterPreferredLang,
      },
    })});
    const result=await response.json().catch(()=>({})) as {encounter?:PatientEncounter;appointmentCompleted?:boolean;carePassUrl?:string|null;reminderCreated?:boolean;labReminderCreated?:boolean;followupId?:string|null;followupDeduplicated?:boolean;careTaskCreated?:boolean;warning?:string|null;error?:string};
    if(!response.ok||!result.encounter)setError(result.error??"Clinical record could not be saved.");
    else{
      const savedApptId=String(data.get("appointmentId")||"");
      if(result.appointmentCompleted&&savedApptId){
        drawerOnlyMode?.onAppointmentCompleted?.(savedApptId);
      }
      setEncounterRows((current)=>[result.encounter!,...current]);
      setRecording(false);setEncounterFollowUpAt("");setEncounterDoctorName("");
      setEncounterDiagnosis("");setEncounterClinicalNote("");setEncounterTreatmentPlan("");
      setEncounterTranscript("");setEncounterDurationSec(0);setEncounterMomSummary(null);setEncounterShareMom(false);
      setEncounterAutoVoiceCall(true);setEncounterAutoWhatsapp(true);setEncounterAutoLabPrep(true);setEncounterPreferredLang("");
      if(active?.id&&result.followupId){
        fetch(`/api/followups?patientId=${encodeURIComponent(active.id)}`).then((r)=>r.json()).then((d:{followups?:VoiceFollowUp[]})=>{if(Array.isArray(d.followups))setVoiceFollowups(d.followups);}).catch(()=>{});
      }
      const scheduledBits=[
        result.appointmentCompleted?"Appointment marked completed":"",
        result.carePassUrl?"3D Care Pass ready":"",
        result.followupId?(result.followupDeduplicated?"Existing follow-up kept (deduped)":"Day N-1 AI Voice booking queued"):"",
        result.reminderCreated?"WA reminder queued":"",
        result.labReminderCreated?"Lab prep reminder queued":"",
        result.careTaskCreated?"Care task created":"",
      ].filter(Boolean);
      setNotice(result.warning??(scheduledBits.length>0?`Visit saved: ${scheduledBits.join(" · ")}.`:"Clinical visit saved."));
    }
    setSaving(false);
  }

  async function toggleEncounterMomShare(encounterId:string,nextShare:boolean) {
    setTogglingMomId(encounterId);setError("");
    const response=await fetch("/api/patients/encounters",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:encounterId,shareMomWithPatient:nextShare})});
    const result=await response.json().catch(()=>({})) as {encounter?:PatientEncounter;error?:string};
    setTogglingMomId(null);
    if(!response.ok||!result.encounter){
      setError(result.error??"Could not update Care App sharing status.");
      return;
    }
    setEncounterRows((current)=>current.map((item)=>item.id===encounterId?result.encounter!:item));
    setNotice(nextShare?"Crisp advice MOM shared with Patient Care App.":"Advice MOM marked private to clinic.");
  }

  function chooseFollowUpDays(days:number) {
    const date=new Date();
    date.setDate(date.getDate()+days);
    date.setHours(10,0,0,0);
    const local=new Date(date.getTime()-date.getTimezoneOffset()*60_000).toISOString().slice(0,16);
    setEncounterFollowUpAt(local);
  }

  async function updateFollowUp(id:string,status:"scheduled"|"completed"|"cancelled",followUpAt?:string) {
    if(saving)return;
    setSaving(true);setError("");setNotice("");
    const response=await fetch("/api/patients/encounters",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,followUpStatus:status,followUpAt:followUpAt||null})});
    const result=await response.json().catch(()=>({})) as {encounter?:PatientEncounter;warning?:string|null;error?:string};
    if(!response.ok||!result.encounter)setError(result.error??"Follow-up could not be updated.");
    else{
      setEncounterRows((current)=>current.map((item)=>item.id===id?result.encounter!:item));
      setNotice(result.warning??(status==="completed"?"Follow-up completed and its reminder was closed.":status==="cancelled"?"Follow-up and its reminder were cancelled.":"Follow-up and its reminder were rescheduled."));
    }
    setSaving(false);
  }

  function updateMedicine<K extends keyof MedicineDraft>(index:number,key:K,value:MedicineDraft[K]) {
    setMedicines((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,[key]:value}:item));
  }

  function applyRxProtocol(protocol: IndianRxProtocol) {
    setRxDiagnosis(protocol.diagnosis);
    setRxAdvice(protocol.advice);
    setMedicines(
      protocol.medicines.map((m) => ({
        medicineName: m.medicineName,
        catalogueSelection: {
          id: 0,
          sourceIdentifier: `protocol:${protocol.id}:${m.medicineName}`,
          entryType: "brand",
          displayName: m.medicineName,
          genericName: m.genericName,
          supplierName: "Protocol Preset",
          doseFormName: null,
          routeNames: [],
        },
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        instructions: m.instructions,
        reminderEnabled: Boolean(active?.care_communications_consent),
        reminderTimes: defaultReminderTimesForFrequency(m.frequency),
        reminderDays: parseDurationDays(m.duration),
      })),
    );
  }

  function applyMedicineSelection(index:number, value:string, selection:MedicineCatalogueSelection|null) {
    setMedicines((current)=>current.map((item,itemIndex)=>{
      if(itemIndex!==index)return item;
      const defaults=selection?.recentDefaults;
      const formDosage=!item.dosage&&selection?.doseFormName
        ?(selection.doseFormName==="Tab"?"1 Tab":selection.doseFormName==="Cap"?"1 Cap":selection.doseFormName==="Syp"?"10 ml":item.dosage)
        :item.dosage;
      const nextFreq=defaults?.frequency||item.frequency;
      const nextDur=defaults?.duration||item.duration;
      return {
        ...item,
        medicineName:value,
        catalogueSelection:selection,
        dosage:defaults?.dosage||formDosage,
        frequency:nextFreq,
        duration:nextDur,
        instructions:defaults?.instructions||item.instructions,
        reminderTimes:nextFreq?defaultReminderTimesForFrequency(nextFreq):item.reminderTimes,
        reminderDays:nextDur?parseDurationDays(nextDur):item.reminderDays,
      };
    }));
  }

  async function issuePrescription(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving)return;
    setSaving(true);setError("");setIssuedPrescriptionId(null);setLastRxWhatsappSent(false);
    const data=new FormData(event.currentTarget);
    const encounterId=String(data.get("encounterId")||"");
    const linkedEncounter=clinicalTimeline.find((item)=>item.id===encounterId);
    const followUpAtRaw=(rxFollowUpAt||String(data.get("followUpAt")||"")).trim();
    if(followUpAtRaw&&new Date(followUpAtRaw).getTime()<=now){
      setError("Follow-up date and time must be in the future.");
      setSaving(false);
      return;
    }
    const baseDiagnosis=(rxDiagnosis||String(data.get("diagnosis")||"")).trim();
    const clinicalTag=rxAllergiesVitals.trim()?`[Clinical: ${rxAllergiesVitals.trim()}]`:"";
    const doctorClean=rxDoctorName.trim();
    const rxByTag=doctorClean?`[RxBy: ${doctorClean}]`:"";
    const packedDiagnosis=[baseDiagnosis,clinicalTag,rxByTag].filter(Boolean).join(" ")||null;
    const rxApptId=linkedEncounter?.appointment_id??drawerOnlyMode?.initialAppointmentId??null;
    const response=await fetch("/api/patients/prescriptions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      patientId:active.id,encounterId:encounterId||null,appointmentId:rxApptId,
      diagnosis:packedDiagnosis,advice:rxAdvice||data.get("advice"),testsRequested:rxTestsRequested||data.get("testsRequested"),
      followUpAt:followUpAtRaw||null,autoSendWhatsapp:rxAutoSendWhatsapp,doctorName:doctorClean||null,medicines,
    })});
    const result=await response.json().catch(()=>({})) as {prescription?:Prescription;reminderCount?:number;whatsappSent?:boolean;whatsappMode?:string|null;whatsappError?:string|null;warning?:string|null;error?:string};
    if(!response.ok||!result.prescription)setError(result.error??"Prescription could not be issued.");
    else{
      if(rxApptId){
        drawerOnlyMode?.onAppointmentCompleted?.(rxApptId);
      }
      recordFrequentMedicines(medicines.map((m)=>({
        medicineName:m.medicineName,
        genericName:m.catalogueSelection?.genericName??null,
        dosage:m.dosage,
        frequency:m.frequency,
        duration:m.duration,
        instructions:m.instructions,
      })));
      setPrescriptionRows((current)=>[result.prescription!,...current]);setPrescribing(false);setMedicines([emptyMedicine()]);setRxDiagnosis("");setRxAllergiesVitals("");setRxTestsRequested("");setRxFollowUpAt("");setRxFollowUpHint("");setSelectedCondition(null);setConditionSearch("");setRxAdvice("");setIssuedPrescriptionId(result.prescription.id);
      setLastRxDoctorName(doctorClean||"your doctor");
      setLastRxWhatsappSent(Boolean(result.whatsappSent));
      const parts:string[]=[];
      if(result.warning)parts.push(result.warning);
      else parts.push(result.reminderCount?`Prescription issued with ${result.reminderCount} medication reminder schedule${result.reminderCount===1?"":"s"}.`:"Prescription issued.");
      if(result.whatsappSent)parts.push(`Sent automatically on WhatsApp (${result.whatsappMode||"meta"}).`);
      else if(rxAutoSendWhatsapp&&result.whatsappError)parts.push(`WhatsApp auto-send skipped: ${result.whatsappError}`);
      setNotice(parts.join(" "));
    }
    setSaving(false);
  }

  async function sendRxViaWhatsapp(overrideDoctorName?:string, overrideRxNumber?:string) {
    if(!active||!active.phone||sendingRxWhatsapp)return;
    setSendingRxWhatsapp(true);
    try{
      const res=await fetch("/api/patient/portal/send-link",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          patientId:active.id,
          phone:active.phone,
          patientName:active.full_name,
          doctorName:overrideDoctorName||lastRxDoctorName||"your doctor",
          rxNumber:overrideRxNumber||undefined,
        }),
      });
      const d=await res.json().catch(()=>({})) as {deliveryStatus?:string;deliveryMode?:string;error?:string};
      if(!res.ok)setError(d.error??"Could not send WhatsApp Rx link.");
      else{
        setLastRxWhatsappSent(true);
        setNotice(`Digital Rx & Care Pass link (${d.deliveryStatus||"sent"}${d.deliveryMode?` · ${d.deliveryMode}`:""}) dispatched on WhatsApp.`);
      }
    }finally{
      setSendingRxWhatsapp(false);
    }
  }

  async function uploadDocument(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving)return;
    setSaving(true);setError("");
    const data=new FormData(event.currentTarget);
    const rawFile = data.get("file");
    if (rawFile instanceof File && rawFile.size > 0) {
      const preparedFile = await compressMedicalImageForUpload(rawFile);
      data.set("file", preparedFile);
    }
    data.set("patientId",active.id);
    const response=await fetch("/api/patients/documents",{method:"POST",body:data});
    const result=await response.json().catch(()=>({})) as {document?:PatientDocument;error?:string};
    if(!response.ok||!result.document)setError(result.error??"Document could not be uploaded.");
    else{
      const savedDoc = result.document;
      setDocumentRows((current)=>[savedDoc,...current]);
      setUploading(false);
      void fetch("/api/ocr/analyze-document",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({documentId:savedDoc.id}),
      }).then(async(ocrRes)=>{
        if(!ocrRes.ok)return;
        const ocrJson=await ocrRes.json().catch(()=>null);
        if(!ocrJson?.summary)return;
        setDocumentRows((current)=>current.map((d)=>d.id===savedDoc.id?{...d,ocr_status:"completed",parsed_summary:ocrJson.summary,abnormal_count:ocrJson.summary?.lab?.abnormal_count??0,critical_flag:Boolean(ocrJson.summary?.lab?.critical_flag)}:d));
      }).catch(()=>{});
    }
    setSaving(false);
  }

  async function runCrmPaperRxScan(params:{base64:string;mimeType:string;previewUrl:string|null}) {
    if(!active)return;
    setCrmScanningRx(true);
    setError("");
    try{
      const res=await fetch("/api/patients/scan-prescription",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          patientId:active.id,
          image_base64:params.base64,
          mime_type:params.mimeType,
        }),
      });
      const json=await res.json().catch(()=>({}));
      if(!res.ok||json.error){
        setError(String(json.error||"Could not decode paper prescription."));
        return;
      }
      setCrmRxPreviewUrl(params.previewUrl);
      setCrmRxMeta({
        diagnosisContext:json.diagnosis_context??null,
        advice:json.advice??null,
        providerUsed:json.provider_used??null,
        escalatedToPro:Boolean(json.escalated_to_pro),
      });
      setCrmRxItems(Array.isArray(json.items)?json.items:[]);
      setCrmConfirmError("");
      setCrmConfirmOpen(true);
    }catch{
      setError("Network error scanning paper prescription.");
    }finally{
      setCrmScanningRx(false);
    }
  }

  async function confirmCrmDigitizedRx(confirmedItems:ParsedMedicineItem[]) {
    if(!active)return;
    setCrmConfirmBusy(true);
    setCrmConfirmError("");
    try{
      const res=await fetch("/api/patients/confirm-scanned-medicines",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          patientId:active.id,
          diagnosis:crmRxMeta.diagnosisContext??null,
          advice:crmRxMeta.advice??null,
          items:confirmedItems.map((it)=>({
            medicine_name:it.medicine_name,
            dosage:it.dosage,
            frequency:it.frequency,
            duration_days:it.duration_days,
            meal_timing:it.meal_timing,
            catalog_entry_id:it.catalog_entry_id,
            salt_composition:it.salt_composition,
            confirmed:true,
          })),
        }),
      });
      const json=await res.json().catch(()=>({}));
      if(!res.ok||!json.prescription){
        setCrmConfirmError(String(json.error||"Could not save confirmed prescription."));
        return;
      }
      const createdRx:Prescription={
        id:json.prescription.id,
        patient_id:active.id,
        encounter_id:null,
        appointment_id:null,
        prescription_number:json.prescription.prescription_number,
        issued_at:json.prescription.issued_at,
        status:"issued",
        diagnosis:crmRxMeta.diagnosisContext??"Digitized Prescription",
        advice:crmRxMeta.advice??null,
        tests_requested:null,
        follow_up_at:null,
        version:1,
        items:confirmedItems.map((it,idx)=>({
          id:`scanned-${idx}`,
          prescription_id:json.prescription.id,
          medicine_name:it.medicine_name,
          dosage:it.dosage,
          frequency:it.frequency,
          duration:it.duration_days?`${it.duration_days} days`:null,
          instructions:it.meal_timing==="before_meal"?"Before meal":it.meal_timing==="after_meal"?"After meal":null,
          sort_order:idx,
        })),
      };
      setPrescriptionRows((prev)=>[createdRx,...prev]);
      setCrmConfirmOpen(false);
      setNotice(`Saved verified digitized Rx (${json.prescription.prescription_number}) with ${confirmedItems.length} medicine(s).`);
    }catch{
      setCrmConfirmError("Network error saving digitized prescription.");
    }finally{
      setCrmConfirmBusy(false);
    }
  }

  async function uploadAvatar(event:React.ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0];
    event.target.value="";
    if(!active||!file||saving)return;
    setSaving(true);setError("");setNotice("");
    const data=new FormData();data.set("patientId",active.id);data.set("file",file);
    const response=await fetch("/api/contacts/avatar",{method:"POST",body:data});
    const result=await response.json().catch(()=>({})) as {avatarStoragePath?:string;avatarUpdatedAt?:string;avatarUrl?:string|null;error?:string};
    if(!response.ok||!result.avatarStoragePath)setError(result.error??"Patient photo could not be uploaded.");
    else{
      setPatientRows((current)=>current.map((item)=>item.id===active.id?{...item,avatar_storage_path:result.avatarStoragePath!,avatar_updated_at:result.avatarUpdatedAt??null,avatar_url:result.avatarUrl??null}:item));
      setNotice("Patient photo updated securely.");
    }
    setSaving(false);
  }

  async function removeAvatar() {
    if(!active||!active.avatar_storage_path||saving)return;
    setSaving(true);setError("");setNotice("");
    const response=await fetch("/api/contacts/avatar",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({patientId:active.id})});
    const result=await response.json().catch(()=>({})) as {ok?:boolean;error?:string};
    if(!response.ok||!result.ok)setError(result.error??"Patient photo could not be removed.");
    else{
      setPatientRows((current)=>current.map((item)=>item.id===active.id?{...item,avatar_storage_path:null,avatar_updated_at:null,avatar_url:null}:item));
      setNotice("Patient photo removed.");
    }
    setSaving(false);
  }

  async function saveTask(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving)return;
    setSaving(true);setError("");setNotice("");
    const data=new FormData(event.currentTarget);
    const response=await fetch("/api/patients/tasks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      patientId:active.id,taskType:data.get("taskType"),title:data.get("title"),details:data.get("details"),
      dueAt:data.get("dueAt")||null,priority:data.get("priority"),assignedTo:data.get("assignedTo")||null,
    })});
    const result=await response.json().catch(()=>({})) as {task?:PatientCareTask;error?:string};
    if(!response.ok||!result.task)setError(result.error??"Care task could not be created.");
    else{setTaskRows((current)=>[result.task!,...current]);setCreatingTask(false);setNotice("Care task added to the clinic queue.")}
    setSaving(false);
  }

  async function updateTask(id:string,status:PatientCareTask["status"]) {
    if(saving)return;
    setSaving(true);setError("");setNotice("");
    const response=await fetch("/api/patients/tasks",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});
    const result=await response.json().catch(()=>({})) as {task?:PatientCareTask;error?:string};
    if(!response.ok||!result.task)setError(result.error??"Care task could not be updated.");
    else{setTaskRows((current)=>current.map((item)=>item.id===id?result.task!:item));setNotice(status==="completed"?"Care task completed.":status==="cancelled"?"Care task cancelled.":"Care task started.")}
    setSaving(false);
  }

  async function saveCarePlan(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving||!canManageFamily)return;
    setSaving(true);setError("");setNotice("");
    const data=new FormData(event.currentTarget);
    const response=await fetch("/api/patients/care-plans",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      patientId:active.id,encounterId:data.get("encounterId")||null,planType:data.get("planType"),
      title:data.get("title"),goal:data.get("goal"),instructions:data.get("instructions"),
      startsOn:data.get("startsOn"),targetDate:data.get("targetDate")||null,
      nextReviewAt:data.get("nextReviewAt")||null,assignedTo:data.get("assignedTo")||null,
      schedulePatientReminder:data.get("schedulePatientReminder")==="on",
    })});
    const result=await response.json().catch(()=>({})) as {plan?:PatientCarePlan;reviewTask?:PatientCareTask|null;patientReminder?:CarePlanReminder|null;error?:string};
    if(!response.ok||!result.plan)setError(result.error??"Care plan could not be created.");
    else{setCarePlanRows((current)=>[result.plan!,...current]);if(result.reviewTask)setTaskRows((current)=>[result.reviewTask!,...current.filter((item)=>item.id!==result.reviewTask!.id)]);if(result.patientReminder)setCarePlanReminderRows((current)=>[result.patientReminder!,...current]);setCreatingCarePlan(false);setNotice(result.patientReminder?"Care plan activated; staff review and consent-controlled WhatsApp follow-up are scheduled.":result.reviewTask?"Care plan activated and its review task added to the clinic queue.":"Care plan activated for this patient.");}
    setSaving(false);
  }

  async function updateCarePlan(id:string,status:PatientCarePlan["status"]) {
    if(saving||!canManageFamily)return;
    setSaving(true);setError("");setNotice("");
    const response=await fetch("/api/patients/care-plans",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});
    const result=await response.json().catch(()=>({})) as {plan?:PatientCarePlan;reviewTask?:PatientCareTask|null;error?:string};
    if(!response.ok||!result.plan)setError(result.error??"Care plan could not be updated.");
    else{setCarePlanRows((current)=>current.map((item)=>item.id===id?result.plan!:item));setCarePlanReminderRows((current)=>current.map((item)=>item.care_plan_id===id?{...item,status:status==="active"?"active":status as CarePlanReminder["status"]}:item));if(result.reviewTask)setTaskRows((current)=>current.map((item)=>item.id===result.reviewTask!.id?result.reviewTask!:item));setNotice(status==="completed"?"Care plan, review task and patient follow-up completed.":status==="paused"?"Care plan paused; staff and patient follow-ups are paused.":status==="cancelled"?"Care plan, review task and patient follow-up cancelled.":"Care plan, review task and patient follow-up reactivated.");}
    setSaving(false);
  }

  async function saveGuardian(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!active||saving||!canManageFamily)return;
    setSaving(true);setError("");setNotice("");
    const data=new FormData(event.currentTarget);
    const response=await fetch("/api/patients/guardians",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      patientId:active.id,guardianName:data.get("guardianName"),guardianPhone:data.get("guardianPhone"),
      relationship:data.get("relationship"),staffVerified:data.get("staffVerified")==="on",
    })});
    const result=await response.json().catch(()=>({})) as {guardian?:PatientGuardianLink;error?:string};
    if(!response.ok||!result.guardian)setError(result.error??"Booking contact could not be saved.");
    else{setGuardianRows((current)=>[...current.filter((item)=>item.id!==result.guardian!.id),result.guardian!]);setManagingFamily(false);setNotice("Household booking contact saved.");}
    setSaving(false);
  }

  async function removeGuardian(id:string) {
    if(saving||!canManageFamily||!confirm("Remove this booking contact from the patient?"))return;
    setSaving(true);setError("");setNotice("");
    const response=await fetch(`/api/patients/guardians?id=${encodeURIComponent(id)}`,{method:"DELETE"});
    const result=await response.json().catch(()=>({})) as {deleted?:boolean;error?:string};
    if(!response.ok||!result.deleted)setError(result.error??"Booking contact could not be removed.");
    else{setGuardianRows((current)=>current.filter((item)=>item.id!==id));setNotice("Household booking contact removed.");}
    setSaving(false);
  }

  function selectPatient(id:string, initialTab:"overview"|"summary"|"chat"|"history"|"care"="summary") {
    openMode("none",initialTab);
    setActiveId(id);
  }

  function resetEncounterDraft() {
    setEncounterFollowUpAt("");
    setEncounterDoctorName(timeline[0]?.resource?.name||doctors[0]?.name||"");
    setEncounterDiagnosis("");
    setEncounterClinicalNote("");
    setEncounterTreatmentPlan("");
    setEncounterTranscript("");
    setEncounterDurationSec(0);
    setEncounterMomSummary(null);
    setEncounterShareMom(false);
    setEncounterAutoVoiceCall(true);
    setEncounterAutoWhatsapp(true);
    setEncounterAutoLabPrep(true);
    setEncounterPreferredLang("");
  }

  function openMode(mode:"record"|"edit"|"prescribe"|"upload"|"task"|"care_plan"|"family"|"voice_followup"|"none", tab?:"overview"|"summary"|"chat"|"history"|"care") {
    if(mode==="none"||mode==="record")resetEncounterDraft();
    setRecording(mode==="record");setEditing(mode==="edit");setPrescribing(mode==="prescribe");if(mode==="prescribe"){setRxDiagnosis((clinicalTimeline[0]?.diagnosis??active?.health_concern??"").replace(/\s*\[(?:Clinical|RxBy):[^\]]+\]/g,"").trim());setRxAllergiesVitals("");setRxTestsRequested("");setRxFollowUpAt("");setRxFollowUpHint("");setSelectedCondition(null);setConditionSearch("");setConditionDropdownOpen(false);setSearchAllSpecialties(false);setRxDoctorName(timeline[0]?.resource?.name||doctors[0]?.name||"");setRxAutoSendWhatsapp(Boolean(active?.phone&&active?.care_communications_consent));setRxAdvice("");loadSpecialtyConditionsCatalog().then((res)=>{if(res.conditions.length>0)setAllCatalogConditions(res.conditions);});}setUploading(mode==="upload");setCreatingTask(mode==="task");setCreatingCarePlan(mode==="care_plan");if(mode==="care_plan")setCarePlanTemplate("custom");setManagingFamily(mode==="family");setSchedulingVoiceFollowup(mode==="voice_followup");if(tab)setDrawerTab(tab);setError("");setNotice("");setIssuedPrescriptionId(null);setLastRxWhatsappSent(false);setSummaryLinkCopied(false);setCrmChatFeedback("");
  }
  const activeRxDoctor=doctors.find((d)=>d.name===rxDoctorName)??null;
  const activeSpecialtyCode=mapSpecializationToCode(activeRxDoctor?.specialization);
  const topSpecialtyConditions=TOP_CONDITIONS_BY_CODE[activeSpecialtyCode]??TOP_CONDITIONS_BY_CODE.GM??[];
  const suggestedTestsForSpecialty=SUGGESTED_TESTS_BY_CODE[activeSpecialtyCode]??[...COMMON_DIAGNOSTIC_TEST_CHIPS];
  const filteredSpecialtyConditions=useMemo(()=>{
    const pool=allCatalogConditions.length>0?allCatalogConditions:topSpecialtyConditions;
    const scoped=searchAllSpecialties?pool.filter((c)=>c.sc!=="RAD"&&c.sc!=="PAT"):pool.filter((c)=>c.sc===activeSpecialtyCode);
    const q=conditionSearch.trim().toLowerCase();
    const list=q?scoped.filter((c)=>c.cn.toLowerCase().includes(q)||c.ol.toLowerCase().includes(q)||c.cc.toLowerCase().includes(q)):scoped;
    return list.slice(0,25);
  },[allCatalogConditions,topSpecialtyConditions,searchAllSpecialties,activeSpecialtyCode,conditionSearch]);

  function toggleUniversalFlag(flag:string) {
    setRxAllergiesVitals((current)=>{
      const parts=current.split(/\s*·\s*/).map((p)=>p.trim()).filter(Boolean);
      const exists=parts.some((p)=>p.toLowerCase()===flag.toLowerCase());
      const next=exists?parts.filter((p)=>p.toLowerCase()!==flag.toLowerCase()):[...parts,flag];
      return next.join(" · ");
    });
  }

  function applyClinicalCondition(cond:ClinicalConditionItem) {
    setRxDiagnosis((current)=>{
      const parts=current.split(/\s*,\s*/).map((p)=>p.trim()).filter(Boolean);
      const exists=parts.some((p)=>p.toLowerCase()===cond.cn.toLowerCase());
      const next=exists?parts.filter((p)=>p.toLowerCase()!==cond.cn.toLowerCase()):[...parts,cond.cn];
      return next.join(", ");
    });
    setSelectedCondition(cond);
    setConditionDropdownOpen(false);
    if(cond.fd>0&&!rxFollowUpAt){
      setRxFollowUpAt(computeFollowUpLocalInput(cond.fd));
      setRxFollowUpHint(`Auto-set +${cond.fd} days (${cond.ol})`);
    }
  }

  function toggleTestChip(testName:string) {
    setRxTestsRequested((current)=>{
      const parts=current.split(/\s*,\s*/).map((p)=>p.trim()).filter(Boolean);
      const exists=parts.some((p)=>p.toLowerCase()===testName.toLowerCase());
      const next=exists?parts.filter((p)=>p.toLowerCase()!==testName.toLowerCase()):[...parts,testName];
      return next.join(", ");
    });
  }
  const inputCls="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs transition focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15";
  const textareaCls="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15";
  const labelCls="block text-xs font-bold uppercase tracking-wider text-slate-500";
  const anySubForm=recording||editing||prescribing||uploading||creatingTask||creatingCarePlan||managingFamily||schedulingVoiceFollowup;

  const activePhone=active?.phone??"";

  const loadCrmChat=async(silent:boolean)=>{
    if(!activePhone){setCrmChatMessages([]);return;}
    if(!silent)setCrmChatLoading(true);
    try{
      const q=new URLSearchParams({phone:activePhone,scope:"all"});
      const res=await fetch(`/api/patient/doctor-chat?${q.toString()}`,{cache:"no-store"});
      if(res.ok){
        const d=await res.json();
        setCrmChatMessages(Array.isArray(d.messages)?d.messages:[]);
        setCrmPostVisitOpen(Boolean(d.postVisitWindowOpen));
        setCrmWhatsappOpen(Boolean(d.whatsappWindowOpen));
      }
    }catch{
      // non-blocking
    }finally{
      if(!silent)setCrmChatLoading(false);
    }
  };

  useEffect(()=>{
    if(typeof window==="undefined")return;
    const params=new URLSearchParams(window.location.search);
    const pid=params.get("patient");
    const t=params.get("tab");
    if(!pid||!patients.some((p)=>p.id===pid))return;
    const validTab=t==="overview"||t==="summary"||t==="chat"||t==="history"||t==="care"?t:"summary";
    const initTimer=window.setTimeout(()=>{
      setActiveId(pid);
      setDrawerTab(validTab);
    },0);
    return ()=>window.clearTimeout(initTimer);
  },[patients]);

  useEffect(()=>{
    let cancelled=false;
    if(!activeId){
      const clearTimer=window.setTimeout(()=>{if(!cancelled)setVoiceFollowups([]);},0);
      return ()=>{cancelled=true;window.clearTimeout(clearTimer);};
    }
    fetch(`/api/followups?patientId=${encodeURIComponent(activeId)}`).then(r=>r.json()).then(d=>{
      if(!cancelled&&Array.isArray(d.followups))setVoiceFollowups(d.followups);
    }).catch(()=>{});
    return ()=>{cancelled=true;};
  },[activeId]);

  useEffect(()=>{
    if(!activeId)return;
    const onKey=(e:KeyboardEvent)=>{
      if(e.key!=="Escape"||e.defaultPrevented)return;
      if(document.querySelector('[role="dialog"][aria-labelledby="rx-confirm-sheet-title"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"]'))return;
      e.preventDefault();
      closeActiveDrawer();
    };
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[activeId]);

  useEffect(()=>{
    if(!activeId||drawerTab!=="chat"||!activePhone)return;
    let cancelled=false;
    let activeController: AbortController | null = null;
    const fetchThread=async(silent:boolean)=>{
      if(silent&&typeof document!=="undefined"&&document.visibilityState==="hidden")return;
      if(!silent&&!cancelled)setCrmChatLoading(true);
      activeController?.abort();
      activeController=new AbortController();
      try{
        const q=new URLSearchParams({phone:activePhone,scope:"all"});
        const res=await fetch(`/api/patient/doctor-chat?${q.toString()}`,{cache:"no-store",signal:activeController.signal});
        if(res.ok&&!cancelled){
          const d=await res.json();
          setCrmChatMessages(Array.isArray(d.messages)?d.messages:[]);
          setCrmPostVisitOpen(Boolean(d.postVisitWindowOpen));
          setCrmWhatsappOpen(Boolean(d.whatsappWindowOpen));
        }
      }catch{
        // non-blocking
      }finally{
        if(!silent&&!cancelled)setCrmChatLoading(false);
      }
    };
    const initTimer=window.setTimeout(()=>{void fetchThread(false);},0);
    const timer=window.setInterval(()=>{void fetchThread(true);},6000);
    return ()=>{cancelled=true;activeController?.abort();window.clearTimeout(initTimer);window.clearInterval(timer);};
  },[activeId,drawerTab,activePhone]);

  useEffect(()=>{
    if(drawerTab==="chat")crmChatEndRef.current?.scrollIntoView({behavior:"smooth"});
  },[crmChatMessages,drawerTab]);

  async function sendCrmChat(e?:React.FormEvent) {
    if(e)e.preventDefault();
    const text=crmChatDraft.trim();
    if(!text||!active?.phone||crmChatSending)return;
    setCrmChatSending(true);
    setCrmChatFeedback("");
    try{
      const res=await fetch("/api/patient/doctor-chat",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          phone:active.phone,
          text,
          patientName:active.full_name,
          chatScope:crmChatScope,
          doctorName:timeline[0]?.resource?.name||doctors[0]?.name||undefined,
        }),
      });
      const d=await res.json().catch(()=>({}));
      if(!res.ok){
        setCrmChatFeedback(d.error||"Failed to send reply.");
      }else{
        setCrmChatDraft("");
        if(d.message)setCrmChatMessages((prev)=>[...prev,d.message]);
        else await loadCrmChat(true);
        if(!d.whatsappWindowOpen){
          setCrmChatFeedback("Sent live to patient's Care App inbox (Meta WhatsApp 24h window closed).");
        }
      }
    }finally{
      setCrmChatSending(false);
    }
  }

  function copyPatientSummaryLink() {
    if(!active||typeof window==="undefined")return;
    const url=new URL(window.location.href);
    url.searchParams.set("patient",active.id);
    url.searchParams.set("tab","summary");
    navigator.clipboard?.writeText(url.toString());
    setSummaryLinkCopied(true);
    setTimeout(()=>setSummaryLinkCopied(false),2500);
  }

  function chooseVoiceFollowupDays(days:number){
    const d=new Date();
    d.setDate(d.getDate()+days);
    d.setHours(10,30,0,0);
    setVoiceFollowupDueAt(new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16));
  }

  async function saveVoiceFollowup(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!active||saving)return;
    if(!active.phone){setError("Patient mobile number is required for outbound voice follow-up calls.");return;}
    setSaving(true);setError("");setNotice("");
    const data=new FormData(event.currentTarget);
    const response=await fetch("/api/followups",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        patientId:active.id,
        patientName:active.full_name,
        patientPhone:active.phone,
        followupType:data.get("followupType"),
        doctorName:data.get("doctorName"),
        vaccineName:data.get("vaccineName"),
        doseNumber:data.get("doseNumber"),
        reason:data.get("reason"),
        dueAt:data.get("dueAt"),
        priority:data.get("priority"),
      }),
    });
    const result=await response.json().catch(()=>({})) as {followup?:VoiceFollowUp;error?:string};
    if(!response.ok||!result.followup)setError(result.error??"Could not schedule voice follow-up.");
    else{
      setVoiceFollowups((cur)=>[result.followup!,...cur]);
      setSchedulingVoiceFollowup(false);
      setVoiceFollowupDueAt("");
      setNotice("Outbound voice follow-up scheduled. Maya will call automatically when due.");
    }
    setSaving(false);
  }

  async function updateVoiceFollowupStatus(id:string,status:string){
    setSaving(true);
    const r=await fetch("/api/followups",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});
    const d=await r.json().catch(()=>({})) as {followup?:VoiceFollowUp};
    if(r.ok&&d.followup)setVoiceFollowups((cur)=>cur.map((x)=>x.id===id?d.followup!:x));
    setSaving(false);
  }

  const closeActiveDrawer=()=>drawerOnlyMode?drawerOnlyMode.onClose():setActiveId(null);

  return <>{!drawerOnlyMode&&<main className="mx-auto grid max-w-[1400px] gap-5 pb-16 pt-2">
    {/* 1. Header Strip - Preclinic Elevated */}
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs xl:grid xl:grid-cols-[1fr_minmax(280px,.4fr)] xl:items-center xl:gap-6">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#2E37A4] uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
          PATIENT CRM
        </span>
        <h1 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Every patient, every visit, <br className="hidden sm:block"/>one trusted timeline.
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 font-medium">
          Search contact details, review booking history and understand consent before any future communication.
        </p>
      </div>
      <div className="mt-2 xl:mt-0">
        <label className="flex h-11 items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-slate-900 transition-colors focus-within:border-[#2E37A4] focus-within:bg-white">
          <svg className="size-4 text-[#2E37A4]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input className="w-full bg-transparent text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-sm placeholder:text-slate-600" value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search patient, phone, concern or PIN"/>
        </label>
      </div>
    </section>

    {/* 2. Premium Grid Metrics */}
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <article className="group relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_20px_#05234206] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_#0523420a] border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex flex-col"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Patient profiles</p><p className="mt-1.5 text-2xl font-bold text-slate-900">{patientRows.length}</p></div>
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-transform duration-300 group-hover:scale-110 group-hover:bg-blue-100"><Users className="size-6"/></div>
        </div>
        <div className="mt-4 border-t border-slate-50 pt-3"><p className="text-xs font-medium text-slate-500">Created from real appointments</p></div>
      </article>

      <article className="group relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_20px_#05234206] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_#0523420a] border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex flex-col"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Visited patients</p><p className="mt-1.5 text-2xl font-bold text-slate-900">{visitedCount}</p></div>
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-transform duration-300 group-hover:scale-110 group-hover:bg-indigo-100"><Activity className="size-6"/></div>
        </div>
        <div className="mt-4 border-t border-slate-50 pt-3"><p className="text-xs font-medium text-slate-500">With past booking history</p></div>
      </article>

      <article className="group relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_20px_#05234206] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_#0523420a] border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex flex-col"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Upcoming visits</p><p className="mt-1.5 text-2xl font-bold text-slate-900">{followUps}</p></div>
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 transition-transform duration-300 group-hover:scale-110 group-hover:bg-teal-100"><CalendarDays className="size-6"/></div>
        </div>
        <div className="mt-4 border-t border-slate-50 pt-3"><p className="text-xs font-medium text-slate-500">Confirmed or awaiting action</p></div>
      </article>

      <article className="group relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_20px_#05234206] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_#0523420a] border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex flex-col"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Follow-up queue</p><p className="mt-1.5 text-2xl font-bold text-slate-900">{followUpPatients}</p></div>
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 transition-transform duration-300 group-hover:scale-110 group-hover:bg-amber-100"><ClockAlert className="size-6"/></div>
        </div>
        <div className="mt-4 border-t border-slate-50 pt-3"><p className={`text-xs font-medium ${overduePatients?'text-amber-600':'text-slate-500'}`}>{overduePatients?`${overduePatients} overdue and need action`:"No overdue follow-ups"}</p></div>
      </article>

      <article className="group relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_20px_#05234206] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_#0523420a] border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex flex-col"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Staff care tasks</p><p className="mt-1.5 text-2xl font-bold text-slate-900">{openTaskCount}</p></div>
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 transition-transform duration-300 group-hover:scale-110 group-hover:bg-rose-100"><ClipboardCheck className="size-6"/></div>
        </div>
        <div className="mt-4 border-t border-slate-50 pt-3"><p className={`text-xs font-medium ${overdueTaskCount?'text-rose-600':'text-slate-500'}`}>{overdueTaskCount?`${overdueTaskCount} overdue task${overdueTaskCount===1?"":"s"}`:"Clinic queue is on track"}</p></div>
      </article>

      <article className="group relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_20px_#05234206] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_24px_#0523420a] border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex flex-col"><p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Updates consent</p><p className="mt-1.5 text-2xl font-bold text-slate-900">{consented}</p></div>
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition-transform duration-300 group-hover:scale-110 group-hover:bg-emerald-100"><ShieldCheck className="size-6"/></div>
        </div>
        <div className="mt-4 border-t border-slate-50 pt-3"><p className="text-xs font-medium text-slate-500">Eligible for future broadcasts</p></div>
      </article>
    </section>

    {/* 3. Pilot Readiness Container */}
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 p-5 sm:p-6 shadow-sm border border-teal-100">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100/80 px-2 py-0.5 text-xs font-bold tracking-wider text-teal-800 uppercase">CLINIC PILOT READINESS</span>
          <h3 className="mt-3 text-xl font-bold text-teal-950 sm:text-2xl">{readyPatients} of {patientRows.length} patient journeys ready</h3>
          <p className="mt-2 text-sm font-medium leading-relaxed text-teal-800/80">Checks profile data, the clinical visit, a prescription or document, the next care action and communication consent.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-[100px] flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-white px-3 py-4 text-center shadow-xs">
            <span className="text-2xl font-bold text-teal-900">{documentedVisits}</span><span className="mt-1 text-xs font-bold uppercase tracking-wider text-teal-700">Visits docs</span>
          </div>
          <div className="flex min-w-[100px] flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-white px-3 py-4 text-center shadow-xs">
            <span className="text-2xl font-bold text-teal-900">{activatedCarePlans}</span><span className="mt-1 text-xs font-bold uppercase tracking-wider text-teal-700">Care plans</span>
          </div>
          <div className={`flex min-w-[100px] flex-col items-center justify-center rounded-xl px-3 py-4 text-center shadow-xs transition-colors ${patientRows.length-readyPatients ? 'bg-orange-50 border border-orange-200' : 'bg-white border border-slate-200/80'}`}>
            <span className={`text-2xl font-bold ${patientRows.length-readyPatients ? 'text-orange-700' : 'text-teal-900'}`}>{patientRows.length-readyPatients}</span><span className={`mt-1 text-xs font-bold uppercase tracking-wider ${patientRows.length-readyPatients ? 'text-orange-700' : 'text-teal-700'}`}>Needs action</span>
          </div>
        </div>
      </div>
    </section>

    {/* 4. Contact Table */}
    <section className="flex flex-col rounded-2xl bg-white shadow-[0_4px_20px_#05234206] border border-slate-100/80 overflow-hidden">
      <header className="flex flex-col items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/50 p-5 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold tracking-wider text-slate-600 uppercase">Directory</span>
          <h3 className="mt-1 text-xl font-bold text-slate-900">{query||filter!=="all"||doctorFilter||chamberFilter||dateFilter?`${rows.length} matching patients`:`${rows.length} patients`}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/80 rounded-[14px]">
          {['all', 'needs_action', 'follow_up', 'tasks', 'overdue', 'upcoming'].map((f) => (
            <button key={f} onClick={() => setFilter(f as any)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${filter === f ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-900/5' : 'text-slate-500 hover:bg-slate-200/50 hover:text-slate-700'}`}>
               {f === 'needs_action' ? `Needs action ${patientRows.length-readyPatients||""}` :
                f === 'follow_up' ? 'Follow-up' :
                f === 'tasks' ? `Tasks ${openTaskCount||""}` :
                f === 'overdue' ? `Overdue ${overduePatients+overdueTaskCount||""}` :
                f === 'upcoming' ? 'Upcoming' : 'All'}
            </button>
          ))}
        </div>
      </header>
      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-white px-5 py-3.5 sm:grid-cols-2 lg:grid-cols-4 items-end">
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Visit Date
          <div className="mt-1 flex items-center gap-1.5">
            <input type="date" className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900" value={dateFilter} onChange={(e)=>setDateFilter(e.target.value)} />
            <button type="button" onClick={()=>setDateFilter(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date(nowIso)))} className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">Today</button>
            {dateFilter && <button type="button" onClick={()=>setDateFilter("")} className="shrink-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">Clear</button>}
          </div>
        </label>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Doctor
          <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900" value={doctorFilter} onChange={(e)=>setDoctorFilter(e.target.value)}>
            <option value="">All doctors</option>
            {doctors.map((doc)=><option key={doc.id} value={doc.name}>{doc.name}</option>)}
          </select>
        </label>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Chamber
          <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900" value={chamberFilter} onChange={(e)=>setChamberFilter(e.target.value)}>
            <option value="">All chambers</option>
            {locations.map((loc)=><option key={loc.id} value={loc.name}>{loc.name}</option>)}
          </select>
        </label>
        <div className="flex items-center justify-end gap-2">
          {(doctorFilter||chamberFilter||dateFilter) && (
            <button type="button" onClick={()=>{setDoctorFilter("");setChamberFilter("");setDateFilter("");}} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">Reset filters</button>
          )}
        </div>
      </div>
      
      {rows.length===0?
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex size-14 items-center justify-center rounded-xl bg-slate-50 text-slate-400"><Users className="size-6"/></div>
          <b className="mt-3 text-sm text-slate-700">No patient profiles yet</b>
          <span className="mt-1.5 max-w-sm text-xs text-slate-500">A profile is created automatically after the first public or manual appointment.</span>
        </div>
      :
      <div className="overflow-x-auto">
        <div className="grid min-w-[920px] grid-cols-[1.5fr_1fr_1.1fr_70px_140px_130px] items-center gap-4 bg-slate-50/50 px-5 py-3 text-xs font-bold uppercase tracking-wider text-slate-400">
          <span>Patient</span><span>Contact</span><span>Latest concern</span><span>Visits</span><span>Journey status</span><span>Care App View</span>
        </div>
        <div className="flex flex-col divide-y divide-slate-100">
          {rows.map((patient)=>{
            const visits=patientAppointments.get(patient.id)??[];
            const journey=patientJourneys.get(patient.id)!;
            const cpRow=carePassByPatient.get(patient.id);
            return <button onClick={()=>selectPatient(patient.id,"summary")} key={patient.id} className="grid min-w-[920px] grid-cols-[1.5fr_1fr_1.1fr_70px_140px_130px] items-center gap-4 px-5 py-3 text-left transition-colors duration-200 hover:bg-slate-50/80 cursor-pointer">
              <span className="flex items-center gap-3">
                <i className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#0F766E] to-[#514eff] font-bold text-white shadow-sm overflow-hidden">
                  {patient.avatar_url?<img src={patient.avatar_url} alt="" width={36} height={36} className="size-full object-cover"/>:patient.full_name.slice(0,1).toUpperCase()}
                </i>
                <div className="flex flex-col"><b className="text-[13px] font-bold text-slate-900">{patient.full_name}</b><small className="mt-0.5 text-xs font-medium text-slate-500">{patient.age!=null?`${patient.age} yrs`:"Age N/A"}{patient.locality?` · ${patient.locality}`:""}</small></div>
              </span>
              <span className="flex flex-col"><b className="text-[13px] font-bold text-slate-700">{patient.phone||"No phone"}</b><small className="mt-0.5 text-xs font-medium text-slate-500 truncate pr-2">{patient.email||"No email"}</small></span>
              <span className="text-[13px] font-medium text-slate-600 line-clamp-2">{patient.health_concern||"Not specified"}</span>
              <strong className="text-[14px] font-extrabold text-[#0785c1]">{visits.length}</strong>
              <span className="flex flex-col items-start gap-1">
                <b className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${journey.ready?"bg-[#e9faf2] text-[#087a54]":"bg-slate-100 text-slate-600"}`}>
                  {journey.ready?"✓ ":""}{journey.nextAction}
                </b>
                <small className="text-xs font-medium text-slate-500">{journey.completed}/{journey.total} complete</small>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-[#0F766E]">
                  <HeartPulse className="size-3"/> {cpRow?"Summary":"Open"}
                </span>
              </span>
            </button>;
          })}
        </div>
      </div>}
    </section>
  </main>}
    {active&&<div className={`fixed inset-0 ${drawerOnlyMode?"z-[70]":"z-50"} flex justify-end bg-slate-950/55 backdrop-blur-xs`} role="presentation" onClick={closeActiveDrawer}>
      <aside role="dialog" aria-modal="true" aria-label={`Patient record for ${active.full_name}`} data-patient-drawer="true" className="flex h-full w-full max-w-[780px] flex-col overflow-hidden border-l border-slate-200 bg-slate-50 shadow-2xl" onClick={(event)=>event.stopPropagation()}>
        {/* Patient Drawer Header */}
        <header className="relative shrink-0 border-b border-slate-200 bg-white px-5 py-4 text-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <i className="flex size-12 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#2E37A4] to-[#0F766E] text-base font-extrabold not-italic text-white shadow-xs">
                  {active.avatar_url?<img src={active.avatar_url} alt={`${active.full_name} profile`} width={48} height={48} className="size-full object-cover"/>:active.full_name.slice(0,1).toUpperCase()}
                </i>
                <div className="flex items-center gap-2 text-xs">
                  <label className="cursor-pointer rounded font-semibold text-[#2E37A4] hover:text-[#232a82] focus-within:outline-none focus-within:ring-2 focus-within:ring-[#2E37A4]">
                    {saving?"...":active.avatar_url?"Photo":"+ Photo"}
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={uploadAvatar} disabled={saving}/>
                  </label>
                  {active.avatar_url&&<button type="button" onClick={removeAvatar} disabled={saving} className="font-semibold text-rose-600 hover:text-rose-700 cursor-pointer">Del</button>}
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-[#2E37A4]">
                    Patient Profile
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${active.care_communications_consent?"bg-emerald-50 text-emerald-700 border border-emerald-200":"bg-slate-100 text-slate-600"}`}>
                    {active.care_communications_consent?"✓ Care Consent":"No Care Consent"}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-lg font-bold tracking-tight text-slate-900">{active.full_name}</h2>
                <p className="text-xs text-slate-600">
                  {active.phone ? formatIndianPhoneDisplay(active.phone) : "No mobile"}
                  {active.age!=null?` · ${active.age} yrs`:""}
                  {active.locality?` · ${active.locality}`:""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={()=>openMode(prescribing?"none":"prescribe")}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold shadow-xs transition cursor-pointer ${prescribing?"border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200":"bg-[#2E37A4] text-white hover:bg-[#232a82]"}`}
              >
                <FileText className="size-3.5"/>
                {prescribing?"Cancel Rx":"Issue Rx"}
              </button>
              <button
                type="button"
                onClick={()=>openMode(recording?"none":"record")}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition cursor-pointer ${recording?"border-[#0F766E] bg-teal-50 text-[#0F766E]":"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                <Stethoscope className="size-3.5"/>
                {recording?"Cancel":"＋ Visit"}
              </button>
              <button
                type="button"
                onClick={()=>openMode(editing?"none":"edit")}
                className={`inline-flex h-9 items-center rounded-xl border px-3 text-xs font-semibold transition cursor-pointer ${editing?"border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]":"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                {editing?"Cancel":"Edit"}
              </button>
              <button
                type="button"
                onClick={closeActiveDrawer}
                aria-label="Close patient"
                className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="size-4"/>
              </button>
            </div>
          </div>
        </header>

        {/* Sleek Navigation Tab Bar + At-a-Glance Care App Bar */}
        <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-2 space-y-2">
          <div role="tablist" aria-label="Patient chart tabs" className="flex items-center gap-1 overflow-x-auto">
            <button
              role="tab"
              aria-selected={!anySubForm&&drawerTab==="summary"}
              type="button"
              onClick={()=>openMode("none","summary")}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${!anySubForm&&drawerTab==="summary"?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              <HeartPulse className="size-3.5" aria-hidden="true"/> Care Summary
            </button>
            <button
              role="tab"
              aria-selected={!anySubForm&&drawerTab==="chat"}
              type="button"
              onClick={()=>openMode("none","chat")}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${!anySubForm&&drawerTab==="chat"?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              <MessageSquare className="size-3.5" aria-hidden="true"/> Patient Chat
            </button>
            <button
              role="tab"
              aria-selected={!anySubForm&&drawerTab==="overview"}
              type="button"
              onClick={()=>openMode("none","overview")}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${!anySubForm&&drawerTab==="overview"?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              Overview
            </button>
            <button
              role="tab"
              aria-selected={!anySubForm&&drawerTab==="history"}
              type="button"
              onClick={()=>openMode("none","history")}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${!anySubForm&&drawerTab==="history"?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              History &amp; Rx ({activePrescriptions.length+clinicalTimeline.length})
            </button>
            <button
              role="tab"
              aria-selected={!anySubForm&&drawerTab==="care"}
              type="button"
              onClick={()=>openMode("none","care")}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${!anySubForm&&drawerTab==="care"?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              Plans ({activeFollowUps.length+activeCarePlans.length+voiceFollowups.length})
            </button>
          </div>
          {(()=>{
            const cp=carePassByPatient.get(active.id);
            const patientUploadCount=activeDocuments.filter((d)=>d.uploaded_by_patient).length;
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-700">
                  {cp?.pat_code&&<span className="font-mono font-bold text-[#0F766E]">{cp.pat_code}</span>}
                  <span>BP <b>{cp?.latest_bp||"—"}</b></span>
                  <span>· Sugar <b>{cp?.latest_sugar!=null?`${cp.latest_sugar}`:"—"}</b></span>
                  <span>· Wt <b>{cp?.latest_weight!=null?`${cp.latest_weight}kg`:"—"}</b></span>
                  <span>· Files <b>{activeDocuments.length}</b></span>
                  {cp?.active_medicines&&cp.active_medicines.length>0&&<span>· Meds <b>{cp.active_medicines.length}</b></span>}
                </div>
                <button
                  type="button"
                  onClick={copyPatientSummaryLink}
                  className="inline-flex items-center gap-1 font-bold text-[#2E37A4] hover:underline cursor-pointer shrink-0"
                  title="Copy direct link to this patient's Care App Summary"
                >
                  <Copy className="size-3"/> {summaryLinkCopied?"Copied Link ✓":"Copy Summary Link"}
                </button>
              </div>
            );
          })()}
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 pb-24 space-y-4">
          {notice&&(
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 shadow-2xs">
              <div className="flex items-start gap-2 font-medium">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600"/>
                <span>{notice}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {issuedPrescriptionId&&(
                  <a
                    href={`/app/prescriptions/${issuedPrescriptionId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 shadow-2xs hover:bg-emerald-100"
                  >
                    View / print prescription
                  </a>
                )}
                {issuedPrescriptionId&&active?.phone&&active.care_communications_consent&&(
                  <button
                    type="button"
                    onClick={()=>sendRxViaWhatsapp()}
                    disabled={sendingRxWhatsapp}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="size-3.5"/>
                    {sendingRxWhatsapp?"Sending WhatsApp…":(lastRxWhatsappSent?"Resend Rx on WhatsApp":"Send Rx on WhatsApp")}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* SUB-FORM: RECORD VISIT */}
          {recording&&(
            <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={saveEncounter}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">CLINICAL VISIT</span>
                  <h4 className="text-base font-bold text-slate-900">Record Patient Encounter</h4>
                </div>
                <button type="button" onClick={()=>openMode("none")} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className={labelCls}>Visit type<select name="encounterType" defaultValue="consultation" className={inputCls}><option value="consultation">Consultation</option><option value="follow_up">Follow-up</option><option value="procedure">Procedure</option><option value="vaccination">Vaccination</option><option value="other">Other</option></select></label>
                <label className={labelCls}>Consulting doctor
                  <select value={encounterDoctorName} onChange={(e)=>setEncounterDoctorName(e.target.value)} className={inputCls}>
                    <option value="">Auto / clinic default</option>
                    {doctors.map((d)=><option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                </label>
                <label className={labelCls}>Visit date<input name="occurredAt" type="datetime-local" defaultValue={new Date(now-new Date(now).getTimezoneOffset()*60_000).toISOString().slice(0,16)} required className={inputCls}/></label>
              </div>
              <ConsultationVoiceRecorder
                key={active.id}
                encounterScopeKey={active.id}
                patientName={active.full_name}
                diagnosisHint={encounterDiagnosis}
                transcript={encounterTranscript}
                durationSec={encounterDurationSec}
                momSummary={encounterMomSummary}
                shareWithPatient={encounterShareMom}
                onTranscriptChange={setEncounterTranscript}
                onDurationChange={setEncounterDurationSec}
                onShareWithPatientChange={setEncounterShareMom}
                onMomGenerated={(mom)=>{
                  setEncounterMomSummary(mom);
                  if(!encounterDiagnosis.trim())setEncounterDiagnosis(mom.chief_complaint);
                  setEncounterClinicalNote((prev)=>prev.trim()?prev:`${mom.clinical_reasoning}`);
                  if(!encounterTreatmentPlan.trim()){
                    const planLines=[...mom.verbal_advice_lifestyle,mom.follow_up_plan].filter(Boolean);
                    setEncounterTreatmentPlan(planLines.join(" · "));
                  }
                  if(!encounterFollowUpAt&&mom.suggested_follow_up_days){
                    setEncounterFollowUpAt(deriveFollowUpLocalInput(mom.suggested_follow_up_days));
                  }
                  if(mom.patient_spoken_language){
                    setEncounterPreferredLang(mom.patient_spoken_language);
                  }
                }}
              />
              {(encounterMomSummary||encounterFollowUpAt)&&(
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
                      MoM Follow-Up Automation Plan (Uncheck to Opt Out)
                    </span>
                    <select
                      aria-label="Patient spoken language for follow-up calls"
                      value={encounterPreferredLang}
                      onChange={(e)=>setEncounterPreferredLang(e.target.value)}
                      className="h-7 rounded-lg border border-indigo-200 bg-white px-2 text-[11px] font-semibold text-slate-700"
                    >
                      {INDIA_METRO_CONSULTATION_LANGUAGES.map((l)=>(
                        <option key={l.code||"auto"} value={l.code}>
                          {l.code?`Call/WA in ${l.label}`:"Clinic Default Language"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input type="checkbox" checked={encounterAutoVoiceCall} onChange={(e)=>setEncounterAutoVoiceCall(e.target.checked)} className="size-3.5 accent-indigo-600"/>
                      <span>Day N-1 AI Voice Booking Call</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input type="checkbox" checked={encounterAutoWhatsapp} onChange={(e)=>setEncounterAutoWhatsapp(e.target.checked)} className="size-3.5 accent-indigo-600"/>
                      <span>WhatsApp Visit Reminder</span>
                    </label>
                    {(encounterMomSummary?.recommended_tests?.length??0)>0&&(
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-900 cursor-pointer">
                        <input type="checkbox" checked={encounterAutoLabPrep} onChange={(e)=>setEncounterAutoLabPrep(e.target.checked)} className="size-3.5 accent-teal-600"/>
                        <span>Pre-Visit Lab Prep ({encounterMomSummary!.recommended_tests!.map((t)=>t.test_name).join(", ")})</span>
                      </label>
                    )}
                  </div>
                </div>
              )}
              <label className={labelCls}>Linked appointment<select name="appointmentId" defaultValue={drawerOnlyMode?.initialAppointmentId??""} className={inputCls}><option value="">No linked appointment</option>{timeline.map((item)=><option key={item.id} value={item.id}>{dateLabel(item.starts_at)} · {item.service?.name||"Appointment"}</option>)}</select></label>
              <label className={labelCls}>Diagnosis / assessment<input name="diagnosis" value={encounterDiagnosis} onChange={(e)=>setEncounterDiagnosis(e.target.value)} placeholder="e.g. Type 2 diabetes review" className={inputCls}/></label>
              <label className={labelCls}>Clinical note<textarea name="clinicalNote" rows={3} value={encounterClinicalNote} onChange={(e)=>setEncounterClinicalNote(e.target.value)} placeholder="Symptoms, observations and outcome" required className={textareaCls}/></label>
              <label className={labelCls}>Treatment plan<textarea name="treatmentPlan" rows={2} value={encounterTreatmentPlan} onChange={(e)=>setEncounterTreatmentPlan(e.target.value)} placeholder="Medication, tests or care instructions" className={textareaCls}/></label>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <label className={labelCls}>Next follow-up<input name="followUpAt" type="datetime-local" value={encounterFollowUpAt} onChange={(event)=>setEncounterFollowUpAt(event.target.value)} className={inputCls}/></label>
                <div className="flex flex-wrap gap-1.5">
                  {[5,10,15,30].map((d)=><button key={d} type="button" onClick={()=>chooseFollowUpDays(d)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#2E37A4] hover:text-[#2E37A4] cursor-pointer">{d} days</button>)}
                </div>
                <p className="text-xs text-slate-500">Schedules a WhatsApp reminder 24 hours before the revisit if consent is active.</p>
              </div>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={()=>openMode("none")} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
                <button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 cursor-pointer">{saving?"Saving…":"Save clinical record"}</button>
              </div>
            </form>
          )}

          {/* SUB-FORM: EDIT PROFILE */}
          {editing&&(
            <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={saveProfile}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">PATIENT PROFILE</span>
                  <h4 className="text-base font-bold text-slate-900">Edit Demographics &amp; Consent</h4>
                </div>
                <button type="button" onClick={()=>setEditing(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={labelCls}>Full name<input name="fullName" defaultValue={active.full_name} required className={inputCls}/></label>
                <label className={labelCls}>Email<input name="email" type="email" defaultValue={active.email??""} className={inputCls}/></label>
                <label className={labelCls}>Age<input name="age" type="number" min="0" max="120" defaultValue={active.age??""} className={inputCls}/></label>
                <label className={labelCls}>Location<input name="locality" defaultValue={active.locality??""} className={inputCls}/></label>
                <label className={labelCls}>PIN code<input name="pincode" inputMode="numeric" pattern="[0-9]{6}" defaultValue={active.pincode??""} className={inputCls}/></label>
                <label className={labelCls}>Health concern<input name="healthConcern" defaultValue={active.health_concern??""} className={inputCls}/></label>
              </div>
              <label className={labelCls}>Patient notes<textarea name="patientSummary" rows={3} defaultValue={active.patient_summary??""} className={textareaCls}/></label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
                  <input name="careConsent" type="checkbox" defaultChecked={active.care_communications_consent} className="mt-0.5 size-4 accent-[#2E37A4]"/>
                  <span className="text-xs"><b className="block text-slate-900">Care communications</b><small className="text-slate-500">Appointment, Rx &amp; dose reminders</small></span>
                </label>
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
                  <input name="marketingConsent" type="checkbox" defaultChecked={active.marketing_consent} className="mt-0.5 size-4 accent-[#2E37A4]"/>
                  <span className="text-xs"><b className="block text-slate-900">Marketing consent</b><small className="text-slate-500">Health camps &amp; broadcasts</small></span>
                </label>
              </div>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={()=>setEditing(false)} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
                <button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 cursor-pointer">{saving?"Saving…":"Save profile"}</button>
              </div>
            </form>
          )}

          {/* SUB-FORM: ISSUE PRESCRIPTION (SYNTHYCON DIGITAL RX BUILDER) */}
          {prescribing&&(
            <form className="space-y-4" onSubmit={issuePrescription}>
              {/* 1. Consultation Context & Quick Protocols */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">SYNTHYCON DIGITAL RX</span>
                    <h4 className="text-base font-bold text-slate-900">Issue Clinical Prescription</h4>
                  </div>
                  <button type="button" onClick={()=>setPrescribing(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"><X className="size-4"/></button>
                </div>

                <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-900 block">1-Tap Clinical Protocols (Optional)</span>
                  <div className="flex flex-wrap gap-1.5">
                    {INDIAN_RX_PROTOCOLS.map((proto)=>(
                      <button
                        key={proto.id}
                        type="button"
                        onClick={()=>applyRxProtocol(proto)}
                        className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 shadow-2xs transition hover:border-teal-400 hover:bg-teal-50 cursor-pointer"
                      >
                        {proto.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className={labelCls}>
                    Issuing Doctor
                    <select value={rxDoctorName} onChange={(e)=>{setRxDoctorName(e.target.value);setSelectedCondition(null);}} className={inputCls}>
                      <option value="">Clinic default clinician (General Medicine)</option>
                      {doctors.map((doc)=><option key={doc.id} value={doc.name}>{doc.name}{doc.specialization?` · ${doc.specialization}`:""}</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>
                    Linked Encounter
                    <select name="encounterId" defaultValue="" className={inputCls}>
                      <option value="">Walk-in / No linked encounter</option>
                      {clinicalTimeline.map((item)=><option value={item.id} key={item.id}>{dateLabel(item.occurred_at)} · {item.diagnosis||item.encounter_type}</option>)}
                    </select>
                  </label>
                </div>

                {/* Universal Quick Vitals / Comorbidity Strip */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Common Flags for Any Doctor (1-Tap)</span>
                    <span className="text-xs font-semibold text-slate-400">Toggles into Allergies / Vitals</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {UNIVERSAL_CLINICAL_FLAGS.map((flag)=>{
                      const activeFlag=rxAllergiesVitals.toLowerCase().includes(flag.toLowerCase());
                      return (
                        <button
                          key={flag}
                          type="button"
                          onClick={()=>toggleUniversalFlag(flag)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${activeFlag?"border-rose-600 bg-rose-600 text-white shadow-2xs":"border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}
                        >
                          {activeFlag?"✓ ":""}{flag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Specialty-Mapped Top 6 Conditions + Search All 30 */}
                <div className="rounded-xl border border-sky-200/70 bg-sky-50/40 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">
                        {SPECIALTY_NAMES[activeSpecialtyCode]||"Primary Care"} · Top Conditions
                      </span>
                      <span className="rounded-full bg-[#2E37A4]/10 px-2 py-0.5 text-xs font-bold text-[#2E37A4]">{activeSpecialtyCode}</span>
                    </div>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={()=>setConditionDropdownOpen((o)=>!o)}
                        className="rounded-lg border border-[#2E37A4]/30 bg-white px-2.5 py-1 text-xs font-bold text-[#2E37A4] hover:bg-sky-50 cursor-pointer"
                      >
                        {conditionDropdownOpen?"Close search":"Search all 30 / 720+ ▾"}
                      </button>
                      {conditionDropdownOpen&&(
                        <div className="absolute right-0 top-9 z-40 w-80 max-w-[85vw] rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xl space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={conditionSearch}
                              onChange={(e)=>setConditionSearch(e.target.value)}
                              placeholder={`Search ${activeSpecialtyCode} conditions...`}
                              className="h-8 flex-1 rounded-lg border border-slate-200 px-2.5 text-xs focus:border-[#2E37A4] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={()=>setSearchAllSpecialties((s)=>!s)}
                              className={`h-8 shrink-0 rounded-lg px-2 text-xs font-bold border cursor-pointer ${searchAllSpecialties?"bg-slate-900 text-white border-slate-900":"bg-slate-50 text-slate-600 border-slate-200"}`}
                            >
                              {searchAllSpecialties?"All 24":"Only "+activeSpecialtyCode}
                            </button>
                          </div>
                          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                            {filteredSpecialtyConditions.length===0?(
                              <p className="py-3 text-center text-xs text-slate-400">No matching condition</p>
                            ):filteredSpecialtyConditions.map((c)=>(
                              <button
                                key={c.cc}
                                type="button"
                                onClick={()=>applyClinicalCondition(c)}
                                className="w-full py-2 px-2 text-left hover:bg-slate-50 rounded-lg cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900">{c.cn}</span>
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-500">{c.cc}</span>
                                </div>
                                <p className="text-xs text-slate-500 line-clamp-1">{c.ct}{c.fd>0?` · Revisit ${c.fd}d`:""} · {c.ol}</p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {topSpecialtyConditions.map((cond)=>{
                      const selected=rxDiagnosis.toLowerCase().includes(cond.cn.toLowerCase());
                      return (
                        <button
                          key={cond.cc}
                          type="button"
                          title={cond.ol}
                          onClick={()=>applyClinicalCondition(cond)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${selected?"border-[#2E37A4] bg-[#2E37A4] text-white shadow-2xs":"border-slate-200 bg-white text-slate-700 hover:border-[#2E37A4]/50"}`}
                        >
                          {selected?"✓ ":""}{cond.cn}
                        </button>
                      );
                    })}
                  </div>
                  {selectedCondition&&(
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800">{selectedCondition.ct}</span>
                        <span className="mx-1.5 text-slate-300">|</span>
                        <span className="text-slate-600">{selectedCondition.ol}</span>
                      </div>
                      <button
                        type="button"
                        onClick={()=>setRxAdvice((prev)=>prev?`${prev}\n${selectedCondition.ol}`:selectedCondition.ol)}
                        className="shrink-0 rounded-md bg-sky-50 px-2 py-0.5 text-xs font-bold text-[#2E37A4] hover:bg-sky-100 cursor-pointer"
                      >
                        ＋ Add to Advice
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className={labelCls}>
                    Diagnosis / Assessment
                    <input name="diagnosis" value={rxDiagnosis} onChange={(e)=>setRxDiagnosis(e.target.value)} placeholder="Select above or type diagnosis" className={inputCls}/>
                  </label>
                  <label className={labelCls}>
                    Allergies / Vitals (Optional)
                    <input value={rxAllergiesVitals} onChange={(e)=>setRxAllergiesVitals(e.target.value)} placeholder="e.g. High BP · NKDA · SpO2 98% · Wt 68 kg" className={inputCls}/>
                  </label>
                </div>
              </div>

              {/* 2. Spacious Medicine Cards */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h5 className="text-sm font-bold text-slate-900">Medicines ({medicines.length})</h5>
                    <p className="text-xs text-slate-500">2.4L+ Indian brands, OTC/probiotics &amp; clinic saved formulary</p>
                  </div>
                  <button
                    type="button"
                    onClick={()=>setMedicines((current)=>[...current,emptyMedicine()])}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#2E37A4]/30 bg-sky-50 px-3 text-xs font-bold text-[#2E37A4] transition hover:bg-sky-100 cursor-pointer"
                  >
                    <Plus className="size-3.5"/> Add Medicine
                  </button>
                </div>

                <div className="space-y-3">
                  {medicines.map((medicine,index)=>(
                    <div key={index} className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-2.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                          {index+1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <MedicineLookup
                            value={medicine.medicineName}
                            selection={medicine.catalogueSelection}
                            onChange={(value,selection)=>applyMedicineSelection(index,value,selection)}
                          />
                        </div>
                        {medicines.length>1&&(
                          <button
                            type="button"
                            aria-label="Remove medicine"
                            onClick={()=>setMedicines((current)=>current.filter((_,itemIndex)=>itemIndex!==index))}
                            className="mt-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="size-4"/>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                          Dosage
                          <input
                            aria-label="Dosage"
                            placeholder="1 Tab / 15 ml"
                            value={medicine.dosage}
                            onChange={(event)=>updateMedicine(index,"dosage",event.target.value)}
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#2E37A4] focus:outline-none"
                          />
                        </label>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                          Frequency *
                          <input
                            aria-label="Frequency"
                            placeholder="1-0-1 / SOS"
                            value={medicine.frequency}
                            onChange={(event)=>{const v=event.target.value;updateMedicine(index,"frequency",v);updateMedicine(index,"reminderTimes",defaultReminderTimesForFrequency(v));}}
                            required
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#2E37A4] focus:outline-none"
                          />
                        </label>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                          Duration
                          <input
                            aria-label="Duration"
                            placeholder="5 days"
                            value={medicine.duration}
                            onChange={(event)=>{const v=event.target.value;updateMedicine(index,"duration",v);updateMedicine(index,"reminderDays",parseDurationDays(v));}}
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#2E37A4] focus:outline-none"
                          />
                        </label>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                          Timing
                          <input
                            aria-label="Instructions"
                            placeholder="After food"
                            value={medicine.instructions}
                            onChange={(event)=>updateMedicine(index,"instructions",event.target.value)}
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#2E37A4] focus:outline-none"
                          />
                        </label>
                      </div>

                      {/* Quick Chip Selectors */}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-bold text-slate-400">Freq:</span>
                        {INDIAN_FREQUENCY_CHIPS.map((chip)=>(
                          <button key={chip} type="button" onClick={()=>{updateMedicine(index,"frequency",chip);updateMedicine(index,"reminderTimes",defaultReminderTimesForFrequency(chip));}} className={`rounded-md border px-2 py-0.5 font-semibold transition cursor-pointer ${medicine.frequency.trim().toUpperCase()===chip?"border-[#2E37A4] bg-[#2E37A4] text-white":"border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>{chip}</button>
                        ))}
                        <span className="ml-1 font-bold text-slate-400">Dur:</span>
                        {INDIAN_DURATION_CHIPS.map((chip)=>(
                          <button key={chip} type="button" onClick={()=>{updateMedicine(index,"duration",chip);updateMedicine(index,"reminderDays",parseDurationDays(chip));}} className={`rounded-md border px-2 py-0.5 font-semibold transition cursor-pointer ${medicine.duration===chip?"border-[#2E37A4] bg-[#2E37A4] text-white":"border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>{chip}</button>
                        ))}
                        <span className="ml-1 font-bold text-slate-400">When:</span>
                        {INDIAN_TIMING_CHIPS.map((chip)=>(
                          <button key={chip} type="button" onClick={()=>updateMedicine(index,"instructions",chip)} className={`rounded-md border px-2 py-0.5 font-semibold transition cursor-pointer ${medicine.instructions===chip?"border-[#2E37A4] bg-[#2E37A4] text-white":"border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>{chip}</button>
                        ))}
                      </div>

                      {/* Dose Reminder Config */}
                      <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 space-y-2">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input type="checkbox" checked={medicine.reminderEnabled} disabled={!active.care_communications_consent} onChange={(event)=>updateMedicine(index,"reminderEnabled",event.target.checked)} className="mt-0.5 size-4 accent-[#2E37A4]"/>
                          <span className="text-xs">
                            <b className="text-slate-800">WhatsApp Medication Reminders</b>
                            <small className="block text-slate-500">{active.care_communications_consent?"Automatically reminds patient at each scheduled time.":"Requires active care communication consent."}</small>
                          </span>
                        </label>
                        {medicine.reminderEnabled&&(
                          <div className="grid grid-cols-2 gap-2.5 pl-6">
                            <label className="block text-xs font-bold uppercase text-slate-500">
                              Times (24h)
                              <input value={medicine.reminderTimes} placeholder="09:00, 21:00" onChange={(event)=>updateMedicine(index,"reminderTimes",event.target.value)} className="mt-1 h-8 w-full rounded-lg border border-slate-200 px-2 text-xs font-medium"/>
                            </label>
                            <label className="block text-xs font-bold uppercase text-slate-500">
                              Days
                              <input type="number" min="1" max="365" value={medicine.reminderDays} onChange={(event)=>updateMedicine(index,"reminderDays",Number(event.target.value))} className="mt-1 h-8 w-full rounded-lg border border-slate-200 px-2 text-xs font-medium"/>
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Tests, Advice, Follow-Up & Auto WhatsApp Send */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">Quick Diagnostic / Lab Picks ({activeSpecialtyCode})</span>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedTestsForSpecialty.map((testName)=>{
                      const chosen=rxTestsRequested.toLowerCase().includes(testName.toLowerCase());
                      return (
                        <button
                          key={testName}
                          type="button"
                          onClick={()=>toggleTestChip(testName)}
                          className={`rounded-md border px-2 py-0.5 text-xs font-semibold transition cursor-pointer ${chosen?"border-slate-900 bg-slate-900 text-white":"border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"}`}
                        >
                          {chosen?"✓ ":""}{testName}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className={labelCls}>Tests Requested<textarea name="testsRequested" rows={2} value={rxTestsRequested} onChange={(e)=>setRxTestsRequested(e.target.value)} placeholder="e.g. CBC, LFT, Fasting Lipid Profile" className={textareaCls}/></label>
                  <label className={labelCls}>Clinical Advice<textarea name="advice" rows={2} value={rxAdvice} onChange={(e)=>setRxAdvice(e.target.value)} placeholder="Diet, hydration, warning signs..." className={textareaCls}/></label>
                </div>
                <div>
                  <label className={labelCls}>
                    Follow-up Date (Future Only)
                    <input name="followUpAt" type="datetime-local" value={rxFollowUpAt} onChange={(e)=>{setRxFollowUpAt(e.target.value);setRxFollowUpHint("");}} min={new Date(now-new Date(nowIso).getTimezoneOffset()*60_000).toISOString().slice(0,16)} className={inputCls}/>
                  </label>
                  {rxFollowUpHint&&<p className="mt-1 text-xs font-medium text-[#2E37A4]">{rxFollowUpHint}</p>}
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 cursor-pointer">
                  <input type="checkbox" checked={rxAutoSendWhatsapp} disabled={!active.phone||!active.care_communications_consent} onChange={(e)=>setRxAutoSendWhatsapp(e.target.checked)} className="mt-0.5 size-4 accent-emerald-600"/>
                  <div className="text-xs">
                    <b className="text-emerald-950 block">Auto-send Digital Rx &amp; Care Pass on WhatsApp</b>
                    <small className="text-emerald-800/80">{active.phone&&active.care_communications_consent?"Sends medicine summary + Care Pass link on issue (automatically uses approved template outside 24h window).":"Patient mobile number and care-communication consent are required."}</small>
                  </div>
                </label>

                {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button type="button" onClick={()=>setPrescribing(false)} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
                  <button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#2E37A4] to-teal-500 px-5 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer">
                    <Send className="size-3.5"/>
                    {saving?"Issuing Prescription…":"Issue prescription"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* OTHER SUB-FORMS: CARE PLAN / HOUSEHOLD / TASK / VOICE FOLLOWUP / UPLOAD */}
          {creatingCarePlan&&(
            <form key={carePlanTemplate} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={saveCarePlan}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">CONTINUED CARE</span><h4 className="text-base font-bold text-slate-900">Create Structured Care Plan</h4></div>
                <button type="button" onClick={()=>setCreatingCarePlan(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(carePlanTemplates).map(([key,template])=><button key={key} type="button" onClick={()=>setCarePlanTemplate(key as keyof typeof carePlanTemplates)} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${carePlanTemplate===key?"border-[#2E37A4] bg-[#2E37A4] text-white":"border-slate-200 bg-slate-50 text-slate-700"}`}>{template.label}</button>)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={labelCls}>Plan type<select name="planType" defaultValue={carePlanTemplates[carePlanTemplate].planType} className={inputCls}><option value="post_visit">Post-visit care</option><option value="chronic_care">Chronic care</option><option value="preventive">Preventive care</option><option value="recovery">Recovery</option><option value="other">Other</option></select></label>
                <label className={labelCls}>Assign to<select name="assignedTo" defaultValue="" className={inputCls}><option value="">Clinic queue</option>{staff.filter((item)=>item.user_id).map((item)=><option value={item.user_id!} key={item.user_id!}>{item.name}</option>)}</select></label>
              </div>
              <label className={labelCls}>Plan title<input name="title" defaultValue={carePlanTemplates[carePlanTemplate].title} minLength={2} maxLength={160} required className={inputCls}/></label>
              <label className={labelCls}>Care goal<textarea name="goal" defaultValue={carePlanTemplates[carePlanTemplate].goal} maxLength={1000} rows={2} className={textareaCls}/></label>
              <label className={labelCls}>Instructions<textarea name="instructions" defaultValue={carePlanTemplates[carePlanTemplate].instructions} maxLength={4000} rows={3} className={textareaCls}/></label>
              <label className={labelCls}>Linked visit<select name="encounterId" defaultValue="" className={inputCls}><option value="">No linked visit</option>{clinicalTimeline.map((item)=><option value={item.id} key={item.id}>{dateLabel(item.occurred_at)} · {item.diagnosis||item.encounter_type}</option>)}</select></label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className={labelCls}>Start date<input name="startsOn" type="date" defaultValue={new Date().toISOString().slice(0,10)} required className={inputCls}/></label>
                <label className={labelCls}>Target date<input name="targetDate" type="date" className={inputCls}/></label>
                <label className={labelCls}>Next review<input name="nextReviewAt" type="datetime-local" className={inputCls}/></label>
              </div>
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                <input name="schedulePatientReminder" type="checkbox" disabled={!active.care_communications_consent||!active.phone} className="mt-0.5 size-4 accent-[#2E37A4]"/>
                <span className="text-xs"><b className="text-slate-900 block">Schedule WhatsApp review reminder</b><small className="text-slate-500">Uses approved care template when due.</small></span>
              </label>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={()=>setCreatingCarePlan(false)} className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button><button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white cursor-pointer">{saving?"Activating…":"Activate care plan"}</button></div>
            </form>
          )}

          {managingFamily&&(
            <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={saveGuardian}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">HOUSEHOLD ACCESS</span><h4 className="text-base font-bold text-slate-900">Add Booking Contact</h4></div>
                <button type="button" onClick={()=>setManagingFamily(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={labelCls}>Contact name<input name="guardianName" minLength={2} maxLength={120} required className={inputCls}/></label>
                <label className={labelCls}>Mobile number<input name="guardianPhone" inputMode="tel" minLength={10} maxLength={40} required className={inputCls}/></label>
              </div>
              <label className={labelCls}>Relationship<select name="relationship" defaultValue="child" className={inputCls}><option value="child">Parent / guardian of patient</option><option value="parent">Patient manages parent</option><option value="spouse">Spouse</option><option value="relative">Relative</option><option value="other">Other / dependant</option></select></label>
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer"><input name="staffVerified" type="checkbox" className="mt-0.5 size-4 accent-[#2E37A4]"/><span className="text-xs"><b className="text-slate-900 block">Staff verified this contact</b><small className="text-slate-500">Supports bookings/reminders only.</small></span></label>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={()=>setManagingFamily(false)} className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button><button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white cursor-pointer">{saving?"Saving…":"Save booking contact"}</button></div>
            </form>
          )}

          {creatingTask&&(
            <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={saveTask}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">STAFF ACTION</span><h4 className="text-base font-bold text-slate-900">Add Care Task</h4></div>
                <button type="button" onClick={()=>setCreatingTask(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={labelCls}>Task type<select name="taskType" defaultValue="care" className={inputCls}><option value="care">General care</option><option value="call">Patient call</option><option value="test_review">Review test result</option><option value="document">Collect document</option><option value="follow_up">Follow-up action</option><option value="other">Other</option></select></label>
                <label className={labelCls}>Priority<select name="priority" defaultValue="normal" className={inputCls}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
              </div>
              <label className={labelCls}>Assign to<select name="assignedTo" defaultValue="" className={inputCls}><option value="">Unassigned clinic queue</option>{staff.filter((item)=>item.user_id).map((item)=><option value={item.user_id!} key={item.user_id!}>{item.name}</option>)}</select></label>
              <label className={labelCls}>Task title<input name="title" maxLength={160} placeholder="e.g. Call patient after lab result" required className={inputCls}/></label>
              <label className={labelCls}>Instructions<textarea name="details" maxLength={2000} rows={3} className={textareaCls}/></label>
              <label className={labelCls}>Due date and time<input name="dueAt" type="datetime-local" className={inputCls}/></label>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={()=>setCreatingTask(false)} className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button><button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white cursor-pointer">{saving?"Adding…":"Add to queue"}</button></div>
            </form>
          )}

          {schedulingVoiceFollowup&&(
            <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={saveVoiceFollowup}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">VOICE AI REMINDER</span><h4 className="text-base font-bold text-slate-900">Schedule Outbound AI Call</h4></div>
                <button type="button" onClick={()=>setSchedulingVoiceFollowup(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={labelCls}>Case type<select name="followupType" value={voiceFollowupType} onChange={(e)=>setVoiceFollowupType(e.target.value)} className={inputCls}><option value="routine_followup">Routine Follow-Up</option><option value="critical_followup">Critical Follow-Up</option><option value="vaccination">Vaccination Dose</option><option value="lab_review">Lab Review</option><option value="chronic_care">Chronic Care Check-In</option><option value="post_procedure">Post-Procedure Check</option></select></label>
                <label className={labelCls}>Priority<select name="priority" defaultValue="high" className={inputCls}><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option></select></label>
              </div>
              <label className={labelCls}>Doctor<input name="doctorName" placeholder="e.g. Dr Suman Chatterjee" className={inputCls}/></label>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <label className={labelCls}>Due date &amp; time<input name="dueAt" type="datetime-local" value={voiceFollowupDueAt} onChange={(e)=>setVoiceFollowupDueAt(e.target.value)} required className={inputCls}/></label>
                <div className="flex flex-wrap gap-1.5">{[{l:"1 Week",d:7},{l:"2 Weeks",d:14},{l:"1 Month",d:30},{l:"3 Months",d:90}].map((x)=><button key={x.d} type="button" onClick={()=>chooseVoiceFollowupDays(x.d)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#2E37A4] cursor-pointer">{x.l}</button>)}</div>
              </div>
              {voiceFollowupType==="vaccination"&&<div className="grid grid-cols-2 gap-3"><label className={labelCls}>Vaccine name<input name="vaccineName" required className={inputCls}/></label><label className={labelCls}>Dose number<input name="doseNumber" className={inputCls}/></label></div>}
              <label className={labelCls}>Clinical reason / notes<textarea name="reason" rows={2} className={textareaCls}/></label>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={()=>setSchedulingVoiceFollowup(false)} className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button><button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white cursor-pointer">{saving?"Scheduling…":"Schedule Voice AI Call"}</button></div>
            </form>
          )}

          {uploading&&(
            <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4" onSubmit={uploadDocument}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">PRIVATE DOCUMENT</span><h4 className="text-base font-bold text-slate-900">Upload Clinical File</h4></div>
                <button type="button" onClick={()=>setUploading(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"><X className="size-4"/></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={labelCls}>Document type<select name="documentType" defaultValue="lab_report" className={inputCls}><option value="lab_report">Lab report</option><option value="imaging">Imaging / scan</option><option value="prescription">External prescription</option><option value="referral">Referral</option><option value="consent">Consent</option><option value="other">Other</option></select></label>
                <label className={labelCls}>Title<input name="title" placeholder="e.g. HbA1c report" required className={inputCls}/></label>
              </div>
              <label className={labelCls}>Linked encounter<select name="encounterId" defaultValue="" className={inputCls}><option value="">No linked encounter</option>{clinicalTimeline.map((item)=><option value={item.id} key={item.id}>{dateLabel(item.occurred_at)} · {item.diagnosis||item.encounter_type}</option>)}</select></label>
              <label className={labelCls}>Clinical file (PDF, JPEG, PNG or WebP · max 10 MB)<input name="file" type="file" accept=".pdf,image/jpeg,image/png,image/webp" required className="mt-1 block w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600"/></label>
              {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={()=>setUploading(false)} className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button><button disabled={saving} className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white cursor-pointer">{saving?"Uploading…":"Upload securely"}</button></div>
            </form>
          )}

          {/* TAB 0: CARE APP ZERO-SCROLL SUMMARY */}
          {!anySubForm&&drawerTab==="summary"&&(()=>{
            const cp=carePassByPatient.get(active.id);
            const patientUploads=activeDocuments.filter((d)=>d.uploaded_by_patient);
            const latestVisit=clinicalTimeline[0];
            return (
              <div className="space-y-3">
                {/* 1-Glance KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-2.5">
                    <span className="text-xs font-bold uppercase text-[#0F766E] block">BP &amp; Vitals</span>
                    <b className="text-sm text-slate-900">{cp?.latest_bp?`${cp.latest_bp} mmHg`:"Not logged"}</b>
                    <small className="block text-xs text-slate-500 mt-0.5">
                      {cp?.vitals_recorded_at?dateLabel(cp.vitals_recorded_at):"No reading yet"}
                    </small>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <span className="text-xs font-bold uppercase text-slate-400 block">Blood Sugar · Wt</span>
                    <b className="text-sm text-slate-900">
                      {cp?.latest_sugar!=null?`${cp.latest_sugar} mg/dL`:"—"} · {cp?.latest_weight!=null?`${cp.latest_weight} kg`:"—"}
                    </b>
                    <small className="block text-xs text-slate-500 mt-0.5">From Care App log</small>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <span className="text-xs font-bold uppercase text-slate-400 block">Habits · Water</span>
                    <b className="text-sm text-slate-900 inline-flex items-center gap-1">
                      <Droplets className="size-3.5 text-[#2E37A4]"/>
                      {cp?.habit_score!=null?`${cp.habit_score}%`:"—"} · {cp?.water_glasses!=null?`${cp.water_glasses} gl`:"—"}
                    </b>
                    <small className="block text-xs text-slate-500 mt-0.5">
                      {cp?.streak_count?`${cp.streak_count}d streak`:""}{cp?.alarm_time?` · Alarm ${cp.alarm_time}`:"No log yet"}
                    </small>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <span className="text-xs font-bold uppercase text-slate-400 block">App Profile</span>
                    <b className="text-xs text-slate-900 truncate block">
                      {cp?.profile?.gender||"—"} · {cp?.profile?.age??active.age??"—"} yrs
                    </b>
                    <small className="block text-xs text-slate-500 mt-0.5 truncate">
                      {cp?.pat_code||"Care App linked"} {cp?.profile?.pin_code?`· PIN ${cp.profile.pin_code}`:""}
                    </small>
                  </div>
                </div>

                {/* Compact 2-Column Clinical & Care App Inputs */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {/* Left: Patient Inputs (Concern, Medicines, Vitals History, Outside Visits, Family) */}
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Primary Concern &amp; Last Clinical Note</span>
                        <button type="button" onClick={()=>openMode("prescribe")} className="text-xs font-bold text-[#2E37A4] hover:underline cursor-pointer">+ Issue Rx</button>
                      </div>
                      <p className="text-xs font-bold text-slate-900">{active.health_concern||latestVisit?.diagnosis||"Not specified"}</p>
                      {(active.patient_summary||latestVisit?.clinical_note)&&(
                        <p className="text-xs text-slate-600 line-clamp-2">{active.patient_summary||latestVisit?.clinical_note}</p>
                      )}
                      {latestVisit&&(latestVisit.mom_summary||latestVisit.transcript_text)&&(
                        <div className="pt-2">
                          <EncounterMomCard
                            mom={latestVisit.mom_summary}
                            transcriptText={latestVisit.transcript_text}
                            durationSec={latestVisit.transcript_duration_sec}
                            shareWithPatient={Boolean(latestVisit.share_mom_with_patient)}
                            audience="clinician"
                            togglingShare={togglingMomId===latestVisit.id}
                            onToggleShare={(next)=>toggleEncounterMomShare(latestVisit.id,next)}
                          />
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] flex items-center gap-1">
                        <Pill className="size-3"/> Care App Active Medicines ({cp?.active_medicines?.length??0})
                      </span>
                      {!cp?.active_medicines||cp.active_medicines.length===0?(
                        <p className="text-xs text-slate-500">No medicine reminders added by patient yet.</p>
                      ):(
                        <div className="space-y-1">
                          {cp.active_medicines.slice(0,5).map((m,idx)=>(
                            <div key={idx} className="flex items-center justify-between text-xs rounded-lg bg-slate-50 px-2.5 py-1.5">
                              <span className="font-semibold text-slate-800 truncate">{m.medicine_name}{m.dosage?` · ${m.dosage}`:""}</span>
                              <span className="text-slate-500 font-mono shrink-0 ml-2">{m.schedule_times.join(", ")||"Daily"}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {cp?.recent_vitals&&cp.recent_vitals.length>0&&(
                      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">Recent Self-Logged Vitals</span>
                        <div className="space-y-1">
                          {cp.recent_vitals.slice(0,4).map((rv,i)=>(
                            <div key={i} className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-2.5 py-1">
                              <span className="text-slate-800 font-medium">
                                {rv.bp_systolic?`BP ${rv.bp_systolic}/${rv.bp_diastolic??80}`:""}
                                {rv.blood_sugar_mg_dl!=null?` · Sugar ${rv.blood_sugar_mg_dl}`:""}
                                {rv.weight_kg!=null?` · ${rv.weight_kg}kg`:""}
                              </span>
                              <span className="text-slate-400">{dateLabel(rv.recorded_at)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {((cp?.manual_visits&&cp.manual_visits.length>0)||(cp?.family_members&&cp.family_members.length>0))&&(
                      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 text-xs">
                        {cp.manual_visits&&cp.manual_visits.length>0&&(
                          <div>
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Outside Clinic Visits Logged</span>
                            {cp.manual_visits.slice(0,3).map((mv)=>(
                              <div key={mv.id} className="text-slate-700 py-0.5 truncate">
                                <b>{mv.doctor_name}</b> · {mv.clinic_name} ({dateLabel(mv.starts_at)})
                              </div>
                            ))}
                          </div>
                        )}
                        {cp.family_members&&cp.family_members.length>0&&(
                          <div>
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Care App Family Profiles</span>
                            <div className="flex flex-wrap gap-1.5">
                              {cp.family_members.map((fm)=>(
                                <span key={fm.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                  {fm.full_name} ({fm.relation})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: Patient-Uploaded Lab Reports + Direct Quick Remark & Latest Rx */}
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                          Patient-Uploaded Reports ({patientUploads.length})
                        </span>
                        <button type="button" onClick={()=>openMode("none","history")} className="text-xs font-bold text-[#2E37A4] hover:underline cursor-pointer">
                          All Files ({activeDocuments.length})
                        </button>
                      </div>
                      {activeDocuments.length===0?(
                        <p className="text-xs text-slate-500">No lab report or scan uploaded yet.</p>
                      ):(
                        <div className="space-y-2">
                          {activeDocuments.slice(0,4).map((item)=>(
                            <div key={item.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <b className="text-slate-900 block truncate">{item.title}</b>
                                  <span className="text-xs text-slate-500">
                                    {dateLabel(item.created_at)}{item.doctor_name?` · For ${item.doctor_name}`:""}
                                  </span>
                                </div>
                                <a href={`/api/patients/documents/${item.id}`} target="_blank" rel="noreferrer" className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-bold text-[#2E37A4] shrink-0">
                                  Open
                                </a>
                              </div>
                              <LabSummaryCard
                                documentId={item.id}
                                ocrStatus={item.ocr_status}
                                summary={item.parsed_summary}
                                audience="clinician"
                                onAnalyzed={(sum)=>{setDocumentRows((curr)=>curr.map((d)=>d.id===item.id?{...d,ocr_status:"completed",parsed_summary:sum,abnormal_count:sum.lab?.abnormal_count??0,critical_flag:Boolean(sum.lab?.critical_flag)}:d));}}
                              />
                              <div className="flex gap-1.5">
                                <input
                                  value={docRemarkDrafts[item.id]??item.doctor_remark??""}
                                  onChange={(e)=>setDocRemarkDrafts((prev)=>({...prev,[item.id]:e.target.value}))}
                                  placeholder="Doctor remark → Care Pass..."
                                  className="flex-1 min-w-0 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={savingRemarkId===item.id||!(docRemarkDrafts[item.id]??"").trim()}
                                  onClick={async()=>{
                                    const remark=(docRemarkDrafts[item.id]??"").trim();
                                    if(!remark)return;
                                    setSavingRemarkId(item.id);
                                    const res=await fetch("/api/clinic-operations/patient-reports",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"review_report",document_id:item.id,doctor_remark:remark,doctor_name:item.doctor_name||undefined,push_message:true})});
                                    setSavingRemarkId(null);
                                    if(res.ok){
                                      const json=await res.json().catch(()=>({}));
                                      setDocumentRows((curr)=>curr.map((d)=>d.id===item.id?{...d,doctor_remark:remark,reviewed_by:json.report?.reviewed_by||d.doctor_name||"Doctor",reviewed_at:new Date().toISOString()}:d));
                                      setNotice("Doctor remark saved and pushed to Patient Care Pass.");
                                    } else {
                                      const err=await res.json().catch(()=>({}));
                                      setError(String(err.error||"Unable to save doctor remark."));
                                    }
                                  }}
                                  className="rounded bg-[#2E37A4] px-2 py-1 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  {savingRemarkId===item.id?"…":"Push"}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Latest Prescription ({activePrescriptions.length})</span>
                        <button type="button" onClick={()=>openMode("none","chat")} className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer">
                          Message Patient
                        </button>
                      </div>
                      {activePrescriptions[0]?(
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
                          <div className="min-w-0">
                            <b className="font-mono text-[#2E37A4]">{activePrescriptions[0].prescription_number}</b>
                            <span className="text-slate-600 ml-1.5">· {activePrescriptions[0].items.length} med(s) · {dateLabel(activePrescriptions[0].issued_at)}</span>
                          </div>
                          <a href={`/app/prescriptions/${activePrescriptions[0].id}`} target="_blank" rel="noreferrer" className="font-bold text-slate-800 hover:underline shrink-0 ml-2">PDF ↗</a>
                        </div>
                      ):(
                        <p className="text-xs text-slate-500">No digital prescription issued yet.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 0.5: TWO-WAY PATIENT CHAT (24H WINDOW + CARE APP + WHATSAPP) */}
          {!anySubForm&&drawerTab==="chat"&&(
            <div className="flex flex-col h-[520px] rounded-2xl overflow-hidden border border-[#075E54]/25 bg-white shadow-xs">
              <div className="bg-[#075E54] px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div>
                  <h4 className="text-xs font-bold">{active.full_name} · Direct Clinical Chat</h4>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${crmPostVisitOpen?"bg-emerald-400/20 text-emerald-100":"bg-amber-400/20 text-amber-100"}`}>
                      {crmPostVisitOpen?"Post-Visit 24h Open":"Post-Visit 24h Ended"}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${crmWhatsappOpen?"bg-sky-400/20 text-sky-100":"bg-white/15 text-white/80"}`}>
                      {crmWhatsappOpen?"Meta WA 24h Open":"Care App Live (WA Closed)"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={()=>setCrmChatScope((p)=>p==="doctor_direct"?"clinic_desk":"doctor_direct")}
                    className="rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-xs font-bold cursor-pointer"
                  >
                    {crmChatScope==="doctor_direct"?"Reply as Doctor":"Reply as Reception"}
                  </button>
                  <button type="button" onClick={()=>void loadCrmChat(false)} className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer" title="Refresh chat">
                    <RefreshCw className={`size-3.5 ${crmChatLoading?"animate-spin":""}`}/>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto bg-[#EFEAE2] p-3 pb-24 space-y-2">
                {!active.phone?(
                  <p className="text-xs text-slate-600 text-center py-10">Add a patient mobile number to enable Care App &amp; WhatsApp chat.</p>
                ):crmChatLoading?(
                  <p className="text-xs text-slate-600 text-center py-10">Loading conversation…</p>
                ):crmChatMessages.length===0?(
                  <p className="text-xs text-slate-600 text-center py-10">No messages yet. Send a message below: it appears live inside the patient&apos;s Care App.</p>
                ):(
                  crmChatMessages.map((m)=>{
                    const isOutgoing=m.direction==="outgoing";
                    return (
                      <div key={m.id} className={`flex ${isOutgoing?"justify-end":"justify-start"}`}>
                        <div className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs shadow-2xs ${isOutgoing?"bg-[#D9FDD3] text-slate-900 rounded-tr-none":"bg-white text-slate-900 rounded-tl-none"}`}>
                          {(m.chatScope||m.senderLabel)&&(
                            <div className="text-xs font-bold uppercase tracking-wide mb-0.5 text-[#2E37A4]">
                              {m.senderLabel||(m.chatScope==="emergency"?"Emergency":m.chatScope==="doctor_direct"?"Doctor Direct":"Clinic Reception")}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                          {m.attachmentUrl&&(
                            <a href={m.attachmentUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-emerald-800 underline">
                              View Attachment
                            </a>
                          )}
                          <div className="mt-1 text-right text-xs text-slate-600">
                            {new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:true}).format(new Date(m.timestamp))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={crmChatEndRef}/>
              </div>

              {crmChatFeedback&&(
                <div className="bg-amber-50 border-t border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-900">{crmChatFeedback}</div>
              )}

              <form onSubmit={sendCrmChat} className="bg-[#F0F2F5] border-t border-slate-200 p-2.5 flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={crmChatDraft}
                  onChange={(e)=>setCrmChatDraft(e.target.value)}
                  disabled={!active.phone}
                  placeholder={`Reply via ${crmChatScope==="doctor_direct"?"Doctor Direct":"Clinic Reception"}…`}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  disabled={!active.phone||crmChatSending||!crmChatDraft.trim()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="size-3.5"/> Send
                </button>
              </form>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {!anySubForm&&drawerTab==="overview"&&(
            <div className="space-y-4">
              {/* Quick Actions Grid (Synthycon Cards) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <button type="button" onClick={()=>openMode("prescribe")} className="flex flex-col items-start gap-1 rounded-2xl border border-[#2E37A4]/35 bg-gradient-to-br from-sky-50 to-teal-50/70 p-3.5 text-left shadow-2xs transition hover:border-[#2E37A4] cursor-pointer">
                  <span className="grid size-8 place-items-center rounded-xl bg-[#2E37A4] text-white"><FileText className="size-4"/></span>
                  <b className="mt-1 text-xs font-bold text-slate-900">Issue Prescription</b>
                  <small className="text-xs text-slate-600">Digital Rx + WhatsApp</small>
                </button>
                <button type="button" onClick={()=>openMode("record")} className="flex flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:border-slate-300 cursor-pointer">
                  <span className="grid size-8 place-items-center rounded-xl bg-slate-900 text-white"><Stethoscope className="size-4"/></span>
                  <b className="mt-1 text-xs font-bold text-slate-900">Record Visit</b>
                  <small className="text-xs text-slate-500">Clinical note &amp; revisit</small>
                </button>
                <button type="button" onClick={()=>openMode("voice_followup")} className="flex flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:border-slate-300 cursor-pointer">
                  <span className="grid size-8 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Phone className="size-4"/></span>
                  <b className="mt-1 text-xs font-bold text-slate-900">Voice Follow-Up</b>
                  <small className="text-xs text-slate-500">AI reminder / vaccine</small>
                </button>
                <button type="button" onClick={()=>openMode("upload")} className="flex flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:border-slate-300 cursor-pointer">
                  <span className="grid size-8 place-items-center rounded-xl bg-amber-50 text-amber-600"><Upload className="size-4"/></span>
                  <b className="mt-1 text-xs font-bold text-slate-900">Upload Report</b>
                  <small className="text-xs text-slate-500">Lab PDFs &amp; scans</small>
                </button>
                {canManageFamily&&(
                  <button type="button" onClick={()=>openMode("care_plan")} className="flex flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:border-slate-300 cursor-pointer">
                    <span className="grid size-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><HeartPulse className="size-4"/></span>
                    <b className="mt-1 text-xs font-bold text-slate-900">Care Plan</b>
                    <small className="text-xs text-slate-500">Goals &amp; review dates</small>
                  </button>
                )}
                <button type="button" onClick={()=>openMode("task")} className="flex flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition hover:border-slate-300 cursor-pointer">
                  <span className="grid size-8 place-items-center rounded-xl bg-slate-100 text-slate-700"><ClipboardCheck className="size-4"/></span>
                  <b className="mt-1 text-xs font-bold text-slate-900">Staff Task</b>
                  <small className="text-xs text-slate-500">Lab follow-up / call</small>
                </button>
              </div>

              {/* Journey Card */}
              {activeJourney&&(
                <section className={`rounded-2xl border p-4 shadow-2xs ${activeJourney.ready?"border-emerald-200 bg-emerald-50/50":"border-slate-200 bg-white"}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">PATIENT JOURNEY</span>
                      <h4 className="text-sm font-bold text-slate-900">{activeJourney.ready?"Ready for continued care":activeJourney.nextAction}</h4>
                    </div>
                    <strong className="text-lg font-extrabold text-[#2E37A4]">{activeJourney.percent}%</strong>
                  </div>
                  <div className="my-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#2E37A4] to-teal-500 transition-all" style={{width:`${activeJourney.percent}%`}}/>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-semibold">
                    {activeJourney.steps.map((step,index)=>(
                      <div key={step.key} className={`flex items-center gap-1.5 ${step.complete?"text-emerald-700":"text-slate-400"}`}>
                        <span className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${step.complete?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-500"}`}>{step.complete?"✓":index+1}</span>
                        <span className="truncate">{step.label}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Demographics & Health Concern */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-white p-3"><span className="text-xs font-bold uppercase text-slate-400 block">Mobile</span><b className="text-xs text-slate-900">{active.phone||"—"}</b></div>
                <div className="rounded-xl border border-slate-200 bg-white p-3"><span className="text-xs font-bold uppercase text-slate-400 block">Email</span><b className="truncate block text-xs text-slate-900">{active.email||"—"}</b></div>
                <div className="rounded-xl border border-slate-200 bg-white p-3"><span className="text-xs font-bold uppercase text-slate-400 block">Age</span><b className="text-xs text-slate-900">{active.age!=null?`${active.age} yrs`:"—"}</b></div>
                <div className="rounded-xl border border-slate-200 bg-white p-3"><span className="text-xs font-bold uppercase text-slate-400 block">Location</span><b className="text-xs text-slate-900">{[active.locality,active.pincode].filter(Boolean).join(" · ")||"—"}</b></div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">Latest Health Concern</span>
                <p className="text-sm font-semibold text-slate-900">{active.health_concern||"Not specified"}</p>
                {active.patient_summary&&<p className="text-xs text-slate-600 leading-relaxed">{active.patient_summary}</p>}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${active.care_communications_consent?"bg-emerald-50 text-emerald-700":"bg-slate-100 text-slate-500"}`}>Care Reminders: {active.care_communications_consent?"Allowed":"Off"}</span>
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${active.marketing_consent?"bg-sky-50 text-[#2E37A4]":"bg-slate-100 text-slate-500"}`}>Broadcasts: {active.marketing_consent?"Opted In":"Not opted in"}</span>
                </div>
              </div>

              {/* Care Pass Live Vitals, Medicine Reminders & Habit Brief */}
              {(()=>{
                const cp=carePassByPatient.get(active.id);
                if(!cp)return null;
                return (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">CARE PASS HEALTH BRIEF</span>
                        <h4 className="text-sm font-bold text-slate-900">Patient-Logged Vitals &amp; Habits</h4>
                      </div>
                      {cp.pat_code&&<span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-teal-200 text-[#0F766E]">{cp.pat_code}</span>}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-white border border-teal-100 p-2.5"><span className="text-xs text-slate-500 block">Latest BP</span><b className="text-slate-900">{cp.latest_bp||"—"} mmHg</b></div>
                      <div className="rounded-xl bg-white border border-teal-100 p-2.5"><span className="text-xs text-slate-500 block">Blood Sugar</span><b className="text-slate-900">{cp.latest_sugar!=null?`${cp.latest_sugar} mg/dL`:"—"}</b></div>
                      <div className="rounded-xl bg-white border border-teal-100 p-2.5"><span className="text-xs text-slate-500 block">Weight</span><b className="text-slate-900">{cp.latest_weight!=null?`${cp.latest_weight} kg`:"—"}</b></div>
                      <div className="rounded-xl bg-white border border-teal-100 p-2.5"><span className="text-xs text-slate-500 block">Habit Score</span><b className="text-slate-900">{cp.habit_score!=null?`${cp.habit_score}% (${cp.streak_count??0}d)`:"—"}</b></div>
                    </div>
                    {cp.active_medicines&&cp.active_medicines.length>0&&(
                      <div className="text-xs text-slate-700 bg-white rounded-xl border border-teal-100 p-2.5">
                        <span className="font-semibold text-slate-900">Active Medicine Reminders: </span>
                        {cp.active_medicines.map((m)=>`${m.medicine_name}${m.dosage?` (${m.dosage})`:""}`).join(", ")}
                      </div>
                    )}
                    {cp.recent_vitals&&cp.recent_vitals.length>1&&(
                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-slate-500">Recent Readings Log</span>
                        {cp.recent_vitals.slice(0,3).map((rv,i)=>(
                          <div key={i} className="flex items-center justify-between text-xs bg-white/80 rounded-lg px-2.5 py-1 border border-teal-100">
                            <span>{rv.bp_systolic?`BP ${rv.bp_systolic}/${rv.bp_diastolic??80}`:""}{rv.blood_sugar_mg_dl!=null?` · Sugar ${rv.blood_sugar_mg_dl}`:""}{rv.weight_kg!=null?` · ${rv.weight_kg}kg`:""}</span>
                            <span className="text-slate-400">{dateLabel(rv.recorded_at)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Household */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">HOUSEHOLD &amp; GUARDIANS</span>
                    <h4 className="text-sm font-bold text-slate-900">{activeGuardians.length} booking contact{activeGuardians.length===1?"":"s"}</h4>
                  </div>
                  {canManageFamily&&<button type="button" onClick={()=>openMode("family")} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"><UserPlus className="size-3.5"/> Add</button>}
                </div>
                {activeGuardians.length===0?<p className="text-xs text-slate-500">No guardian or family booking contact recorded.</p>:activeGuardians.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                    <div><b className="text-slate-900">{item.guardian_name}</b><span className="ml-2 text-slate-500">{item.guardian_phone} · {item.relationship}</span></div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 border border-slate-200">{item.verification_status.replaceAll("_"," ")}</span>
                      {canManageFamily&&<button type="button" onClick={()=>removeGuardian(item.id)} disabled={saving} className="text-rose-600 font-semibold cursor-pointer">Remove</button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: HISTORY & RX */}
          {!anySubForm&&drawerTab==="history"&&(
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">DIGITAL PRESCRIPTIONS</span><h4 className="text-sm font-bold text-slate-900">{activePrescriptions.length} Issued</h4></div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer">
                      <Camera className="size-3.5"/> {crmScanningRx?"Scanning...":"Scan Paper Rx"}
                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e)=>{const f=e.target.files?.[0];e.target.value="";if(f)setCrmCropFile(f);}}/>
                    </label>
                    <button type="button" onClick={()=>openMode("prescribe")} className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#2E37A4] px-3 text-xs font-bold text-white cursor-pointer"><Plus className="size-3.5"/> New Rx</button>
                  </div>
                </div>
                {activePrescriptions.length===0?<p className="text-xs text-slate-500">No digital prescription issued yet.</p>:activePrescriptions.map((item)=>{
                  const cleanDiag=item.diagnosis?.replace(/\s*\[(?:Clinical|RxBy):[^\]]+\]/gi,"").trim();
                  const rxBy=item.diagnosis?.match(/\[RxBy:\s*([^\]]+)\]/i)?.[1]?.trim();
                  return (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#2E37A4]">{item.prescription_number}</span>
                          <span className="text-slate-400">· {dateLabel(item.issued_at)}</span>
                        </div>
                        <p className="mt-0.5 font-semibold text-slate-800">{item.items.length} medicine{item.items.length===1?"":"s"}{cleanDiag?` · ${cleanDiag}`:""}{rxBy?` · ${rxBy}`:""}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {active.phone&&active.care_communications_consent&&(
                          <button type="button" onClick={()=>sendRxViaWhatsapp(rxBy,item.prescription_number)} disabled={sendingRxWhatsapp} className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer">
                            <Send className="size-3"/> WhatsApp
                          </button>
                        )}
                        <a href={`/app/prescriptions/${item.id}`} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100">
                          <ExternalLink className="size-3"/> View / PDF
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div><span className="text-xs font-bold uppercase tracking-wider text-slate-600">CLINICAL DOCUMENTS</span><h4 className="text-sm font-bold text-slate-900">{activeDocuments.length} Files</h4></div>
                  <div className="flex items-center gap-2">
                    {activeDocuments.length>0&&(
                      <button
                        type="button"
                        onClick={async()=>{
                          if(!window.confirm(`Delete all ${activeDocuments.length} clinical documents for ${active.full_name}?`))return;
                          const res=await fetch(`/api/patient/documents?patientId=${encodeURIComponent(active.id)}&all=true`,{method:"DELETE"});
                          if(res.ok){
                            setDocumentRows((curr)=>curr.filter((d)=>d.patient_id!==active.id));
                            setNotice("All clinical documents deleted.");
                          } else {
                            setError("Could not delete all documents.");
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Delete All
                      </button>
                    )}
                    <button type="button" onClick={()=>openMode("upload")} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-700 cursor-pointer"><Upload className="size-3.5"/> Upload</button>
                  </div>
                </div>
                {activeDocuments.length===0?<p className="text-xs text-slate-500">No report or scan uploaded yet.</p>:activeDocuments.map((item)=>(
                  <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <b className="text-slate-900">{item.title}</b>
                          {item.uploaded_by_patient&&<span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-xs font-bold">Patient Upload</span>}
                          {item.doctor_name&&<span className="rounded bg-sky-100 text-[#2E37A4] px-1.5 py-0.5 text-xs font-bold">For {item.doctor_name}</span>}
                        </div>
                        <span className="block text-slate-500 mt-0.5">{dateLabel(item.created_at)} · {item.document_type.replaceAll("_"," ")} · {(item.file_size_bytes/1024/1024).toFixed(1)} MB</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a href={`/api/patients/documents/${item.id}`} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 shrink-0">Open</a>
                        <button
                          type="button"
                          onClick={async()=>{
                            if(!window.confirm(`Delete "${item.title}"?`))return;
                            const res=await fetch(`/api/patient/documents?id=${encodeURIComponent(item.id)}`,{method:"DELETE"});
                            if(res.ok){
                              setDocumentRows((curr)=>curr.filter((d)=>d.id!==item.id));
                              setNotice(`Deleted "${item.title}".`);
                            } else {
                              setError("Could not delete document.");
                            }
                          }}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {item.doctor_remark&&(
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-xs text-emerald-900">
                        <span className="font-bold text-emerald-700">{item.reviewed_by||"Doctor"} Remark: </span>
                        {item.doctor_remark}
                      </div>
                    )}
                    <LabSummaryCard
                      documentId={item.id}
                      ocrStatus={item.ocr_status}
                      summary={item.parsed_summary}
                      audience="clinician"
                      onAnalyzed={(sum)=>{setDocumentRows((curr)=>curr.map((d)=>d.id===item.id?{...d,ocr_status:"completed",parsed_summary:sum,abnormal_count:sum.lab?.abnormal_count??0,critical_flag:Boolean(sum.lab?.critical_flag)}:d));}}
                    />
                    <div className="flex gap-2">
                      <input
                        value={docRemarkDrafts[item.id]??item.doctor_remark??""}
                        onChange={(e)=>setDocRemarkDrafts((prev)=>({...prev,[item.id]:e.target.value}))}
                        placeholder="Post remark & push to Patient Care Pass..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={savingRemarkId===item.id||!(docRemarkDrafts[item.id]??"").trim()}
                        onClick={async()=>{
                          const remark=(docRemarkDrafts[item.id]??"").trim();
                          if(!remark)return;
                          setSavingRemarkId(item.id);
                          const res=await fetch("/api/clinic-operations/patient-reports",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"review_report",document_id:item.id,doctor_remark:remark,doctor_name:item.doctor_name||undefined,push_message:true})});
                          setSavingRemarkId(null);
                          if(res.ok){
                            const json=await res.json().catch(()=>({}));
                            setDocumentRows((curr)=>curr.map((d)=>d.id===item.id?{...d,doctor_remark:remark,reviewed_by:json.report?.reviewed_by||d.doctor_name||"Doctor",reviewed_at:new Date().toISOString()}:d));
                            setNotice("Doctor remark saved and pushed to Patient Care Pass.");
                          } else {
                            const err=await res.json().catch(()=>({}));
                            setError(String(err.error||"Unable to save doctor remark."));
                          }
                        }}
                        className="rounded-lg bg-[#2E37A4] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {savingRemarkId===item.id?"Saving…":"Post & Push"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-slate-600">CLINICAL ENCOUNTERS</span><h4 className="text-sm font-bold text-slate-900">{clinicalTimeline.length} Visits</h4></div>
                {clinicalTimeline.length===0?<p className="text-xs text-slate-500">No clinical visit recorded yet.</p>:clinicalTimeline.map((item)=>(
                  <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between"><b className="text-slate-900">{item.diagnosis||item.encounter_type.replaceAll("_"," ")}</b><span className="text-slate-400">{dateLabel(item.occurred_at)}</span></div>
                    <p className="text-slate-600">{item.clinical_note}</p>
                    {item.treatment_plan&&<p className="text-slate-700"><b>Plan:</b> {item.treatment_plan}</p>}
                    {(item.mom_summary||item.transcript_text)&&(
                      <EncounterMomCard
                        mom={item.mom_summary}
                        transcriptText={item.transcript_text}
                        durationSec={item.transcript_duration_sec}
                        shareWithPatient={Boolean(item.share_mom_with_patient)}
                        audience="clinician"
                        togglingShare={togglingMomId===item.id}
                        onToggleShare={(next)=>toggleEncounterMomShare(item.id,next)}
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-slate-600">APPOINTMENT HISTORY</span><h4 className="text-sm font-bold text-slate-900">{timeline.length} Bookings</h4></div>
                {timeline.length===0?<p className="text-xs text-slate-500">No linked appointments.</p>:timeline.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs">
                    <div><b className="text-slate-900">{item.service?.name||"Appointment"}</b><span className="block text-slate-500">{dateLabel(item.starts_at)} · {item.resource?.name||"Provider"}</span></div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold uppercase text-slate-600 border border-slate-200">{item.status.replaceAll("_"," ")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: FOLLOW-UPS, CARE PLANS & CONSENTS */}
          {!anySubForm&&drawerTab==="care"&&(
            <div className="space-y-4">
              <PatientImmunizationPanel patientId={active.id} patientDob={active.date_of_birth}/>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div><span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">VOICE AI FOLLOW-UPS</span><h4 className="text-sm font-bold text-slate-900">{voiceFollowups.length} Scheduled</h4></div>
                  <button type="button" onClick={()=>openMode("voice_followup")} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-700 cursor-pointer"><Phone className="size-3.5"/> Schedule</button>
                </div>
                {voiceFollowups.length===0?<p className="text-xs text-slate-500">No outbound voice follow-up scheduled yet.</p>:voiceFollowups.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <b className="text-slate-900">{dateLabel(item.due_at)}{item.vaccine_name?` · ${item.vaccine_name}`:""}{item.doctor_name?` · ${item.doctor_name}`:""}</b>
                      <span className="block text-slate-500">
                        {formatStatusLabel(item.followup_type)} · {formatStatusLabel(item.status)}
                        {item.ai_call_enabled?` · AI Call: ${formatStatusLabel(item.ai_call_status||"pending")}${item.ai_call_attempts?` (${item.ai_call_attempts}/2)`:""}`:" · WhatsApp only"}
                        {item.preferred_language?` · ${item.preferred_language.toUpperCase()}`:""}
                      </span>
                      {Array.isArray(item.recommended_tests)&&item.recommended_tests.length>0&&(
                        <span className="block text-teal-800 font-medium">Labs: {item.recommended_tests.map((t)=>t.test_name).join(", ")}</span>
                      )}
                      {item.sos_condition&&(
                        <span className="block text-rose-700 font-medium">SOS: {item.sos_condition}</span>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1.5">{item.status==="pending"&&<button type="button" disabled={saving} onClick={()=>updateVoiceFollowupStatus(item.id,"completed")} className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-bold text-emerald-700 cursor-pointer">Done</button>}{item.status!=="cancelled"&&<button type="button" disabled={saving} onClick={()=>updateVoiceFollowupStatus(item.id,"cancelled")} className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-rose-600 cursor-pointer">Cancel</button>}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div><span className="text-xs font-bold uppercase tracking-wider text-slate-600">ENCOUNTER FOLLOW-UPS</span><h4 className="text-sm font-bold text-slate-900">{activeFollowUps.length} Pending</h4></div>
                {activeFollowUps.length===0?<p className="text-xs text-slate-500">No encounter follow-up pending.</p>:activeFollowUps.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div><b className="text-slate-900">{dateLabel(item.follow_up_at!)}</b><span className="block text-slate-500">{item.diagnosis||item.clinical_note}</span></div>
                    <div className="flex gap-1.5"><button type="button" disabled={saving} onClick={()=>updateFollowUp(item.id,"completed")} className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-bold text-emerald-700 cursor-pointer">Complete</button><button type="button" disabled={saving} onClick={()=>updateFollowUp(item.id,"cancelled")} className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-rose-600 cursor-pointer">Cancel</button></div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div><span className="text-xs font-bold uppercase tracking-wider text-slate-600">CARE PLANS &amp; STAFF TASKS</span><h4 className="text-sm font-bold text-slate-900">{activeCarePlans.length} Plans · {activeTasks.length} Tasks</h4></div>
                  <div className="flex gap-1.5">
                    {canManageFamily&&<button type="button" onClick={()=>openMode("care_plan")} className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-700 cursor-pointer">＋ Plan</button>}
                    <button type="button" onClick={()=>openMode("task")} className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-700 cursor-pointer">＋ Task</button>
                  </div>
                </div>
                {activeCarePlans.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div><b className="text-slate-900">{item.title}</b><span className="block text-slate-600">{formatStatusLabel(item.plan_type)} · {formatStatusLabel(item.status)}</span></div>
                    {canManageFamily&&<div className="flex gap-1.5"><button type="button" disabled={saving} onClick={()=>updateCarePlan(item.id,"completed")} className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-bold text-emerald-700 cursor-pointer">Done</button><button type="button" disabled={saving} onClick={()=>updateCarePlan(item.id,"cancelled")} className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-rose-600 cursor-pointer">Cancel</button></div>}
                  </div>
                ))}
                {activeTasks.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div><b className="text-slate-900">{item.title}</b><span className="block text-slate-600">{formatStatusLabel(item.task_type)} · {formatStatusLabel(item.priority)}</span></div>
                    <div className="flex gap-1.5"><button type="button" disabled={saving} onClick={()=>updateTask(item.id,"completed")} className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-bold text-emerald-700 cursor-pointer">Done</button><button type="button" disabled={saving} onClick={()=>updateTask(item.id,"cancelled")} className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-rose-600 cursor-pointer">Cancel</button></div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div><span className="text-xs font-bold uppercase tracking-wider text-slate-600">CONSENT AUDIT LOG</span><h4 className="text-sm font-bold text-slate-900">{activeConsentEvents.length} Recorded Decisions</h4></div>
                {activeConsentEvents.length===0?<p className="text-xs text-slate-500">No consent decision recorded yet.</p>:activeConsentEvents.map((item)=>(
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                    <div><b className="text-slate-900">{item.consent_type==="marketing"?"Marketing":"Care reminders"}</b><span className="ml-2 text-slate-600">{dateLabel(item.captured_at)} · {formatStatusLabel(item.source)}</span></div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${item.new_status?"bg-emerald-50 text-emerald-700":"bg-rose-50 text-rose-700"}`}>{item.new_status?"Allowed":"Withdrawn"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>}
    {crmCropFile&&(
      <ClinicalScanCropper
        file={crmCropFile}
        mode="rx"
        title="Digitize Paper Prescription"
        onCancel={()=>setCrmCropFile(null)}
        onReady={({base64,mimeType,previewUrl})=>{
          setCrmCropFile(null);
          void runCrmPaperRxScan({base64,mimeType,previewUrl});
        }}
      />
    )}
    {crmConfirmOpen&&(
      <RxConfirmSheet
        mode="crm"
        items={crmRxItems}
        diagnosisContext={crmRxMeta.diagnosisContext}
        advice={crmRxMeta.advice}
        previewUrl={crmRxPreviewUrl}
        providerUsed={crmRxMeta.providerUsed}
        escalatedToPro={crmRxMeta.escalatedToPro}
        saving={crmConfirmBusy}
        error={crmConfirmError}
        onCancel={()=>setCrmConfirmOpen(false)}
        onConfirm={(confirmedItems)=>void confirmCrmDigitizedRx(confirmedItems)}
      />
    )}
  </>;
}
