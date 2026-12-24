"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ClinicalScanCropper } from "@/components/ocr/clinical-scan-cropper";
import { RxConfirmSheet } from "@/components/ocr/rx-confirm-sheet";
import { AiVoiceRemindersPanel } from "@/components/patient/AiVoiceRemindersPanel";
import type { ParsedMedicineItem } from "@/lib/ocr/types";

function nextDemoId(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function demoVoucherCode(): string {
  return `CARE-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function computeDailyTipIndex(length: number): number {
  return Math.floor(Date.now() / 86400000) % length;
}
import {
  AlarmClock,
  Ambulance,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarPlus,
  Camera,
  Check,
  ChevronRight,
  Coins,
  Cookie,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  Flame,
  Gift,
  HeartPulse,
  Hospital,
  Lightbulb,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  PhoneCall,
  Pill,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Unlock,
  UserPlus,
  Users,
  Wind,
} from "lucide-react";

type PatientAccount = {
  id: string;
  pat_code?: string | null;
  phone_e164: string;
  full_name: string;
  age: number | null;
  gender: string;
  email: string;
  pin_code: string;
  profile_completed: boolean;
  clinic_broadcast_opt_in?: boolean;
  doctor_broadcast_opt_in?: boolean;
};

type FamilyMember = {
  id: string;
  full_name: string;
  relation: string;
  age: number | null;
  gender: string;
};

type MedicineReminder = {
  id: string;
  medicine_name: string;
  dosage: string;
  schedule_times: string[];
  active: boolean;
};

type CrossClinicAppt = {
  id: string;
  organization_id: string;
  clinic_name: string;
  clinic_slug: string;
  clinic_phone?: string;
  resource_id?: string | null;
  location_id?: string | null;
  service_id?: string | null;
  doctor_name?: string;
  department?: string;
  fee_inr?: number | null;
  starts_at: string;
  status: string;
  reschedule_status?: string | null;
  notes?: string | null;
  is_manual?: boolean;
};

type ClinicResource = {
  id: string;
  organization_id?: string;
  title: string;
  resource_type: string;
  category?: string;
  is_highlighted?: boolean;
  description: string;
  file_url?: string | null;
  external_link?: string | null;
};

type ConsentState = {
  analytics_cookies: boolean;
  personalized_wellness_offers: boolean;
  whatsapp_reminders: boolean;
};

type AqiInfo = {
  us_aqi: number | null;
  pm2_5: number | null;
  label: string;
  city: string;
};

type DiscoveredClinic = {
  id: string;
  name: string;
  slug: string;
  doctors: string[];
};

type StoreProduct = {
  id: string;
  organization_id?: string;
  title: string;
  price_inr: number;
  clinic_slug: string;
};

type OemOffer = {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  cta_label: string;
  affiliate_url: string;
  badge_text?: string;
};

type ShareWallet = {
  week_key: string;
  task_eligible: boolean;
  weekly_missions_done: number;
  clinic_referrals_done: number;
  habit_score: number;
  is_unlocked: boolean;
  invites_remaining: number;
  max_uses: number;
  invite_code: string | null;
};

type CareCoinsState = {
  balance: number;
  lifetime_earned: number;
  current_streak: number;
  multiplier: number;
  checked_in_today: boolean;
  daily_tip_claimed_today: boolean;
  ledger: Array<{ id: string; delta: number; reason: string; created_at: string }>;
};

const DAILY_DOCTOR_TIPS = [
  {
    tag: "BP & Hydration",
    title: "Drink 300ml plain water before morning BP meds",
    body: "Mild overnight dehydration can temporarily raise systolic readings by 5–8 mmHg. Hydrate first, wait 10 minutes, then measure.",
    doctor: "Dr. Ishita Sen · Internal Medicine",
  },
  {
    tag: "AQI Protection",
    title: "Keep morning walks indoors when PM2.5 > 90",
    body: "High winter smog irritates airways at 6 AM. Switch to indoor mobility or wear an N95 mask when AQI is Moderate to Poor.",
    doctor: "Dr. R. Mehta · Chest & Heart",
  },
  {
    tag: "Metabolic Health",
    title: "10-minute post-dinner walk flattens sugar spikes",
    body: "Light walking within 20 minutes after dinner improves muscle glucose uptake by up to 25% without needing intense exercise.",
    doctor: "Dr. Arnab Roy · Diabetology",
  },
];

type ScannedRxItem = {
  medicine_name: string;
  dosage: string;
  frequency: string;
  meal_timing: "before_meal" | "after_meal" | "any";
  schedule_times: string[];
  confidence: number;
  needs_verification: boolean;
  catalog_match?: string | null;
};

type HabitDayRow = {
  log_date: string;
  completed_habits: string[];
  is_rest_day: boolean;
};

type VitalsLog = {
  id: string;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  blood_sugar_mg_dl: number | null;
  weight_kg: number | null;
  recorded_at: string;
};

export function PatientWorkspaceEnhanced({
  defaultName,
  defaultPhone,
  defaultEmail,
  clinicSlug,
  doctorName,
  latestPrescriptionMedicines = [],
  onOpenScheduleTab,
  hideBookingsCarousel = false,
  sectionFilter = "all",
  initialCareTab = "all",
  hideWelcomePopups = false,
  demoMode = false,
}: {
  defaultName: string;
  defaultPhone?: string;
  defaultEmail?: string;
  clinicSlug?: string;
  doctorName: string;
  latestPrescriptionMedicines?: Array<{ medicine_name: string; dosage: string }>;
  onOpenScheduleTab?: () => void;
  hideBookingsCarousel?: boolean;
  sectionFilter?: "all" | "care_hub" | "perks_only";
  initialCareTab?: "all" | "vitals" | "meds_habits" | "ai_clinic";
  hideWelcomePopups?: boolean;
  demoMode?: boolean;
}) {
  const [careTab, setCareTab] = useState<"all" | "vitals" | "meds_habits" | "ai_clinic">(initialCareTab);
  const showCareVitals = sectionFilter !== "perks_only" && (careTab === "all" || careTab === "vitals");
  const showCareMedsHabits = sectionFilter !== "perks_only" && (careTab === "all" || careTab === "meds_habits");
  const showCareAiClinics = sectionFilter !== "perks_only" && (careTab === "all" || careTab === "ai_clinic");
  const showPerksAndStore = sectionFilter === "all" || sectionFilter === "perks_only";
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<PatientAccount | null>(null);
  const [family, setFamily] = useState<FamilyMember[]>([]);
  const [activeMemberId, setActiveMemberId] = useState<string>("self");
  const [reminders, setReminders] = useState<MedicineReminder[]>([]);
  const [crossAppts, setCrossAppts] = useState<CrossClinicAppt[]>([]);
  const [resources, setResources] = useState<ClinicResource[]>([]);
  const [consent, setConsent] = useState<ConsentState>({
    analytics_cookies: false,
    personalized_wellness_offers: false,
    whatsapp_reminders: true,
  });

  // Profile form state
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState(defaultName);
  const [phoneNumber, setPhoneNumber] = useState(defaultPhone ?? "");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("Female");
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [pinCode, setPinCode] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Add family modal state
  const [showFamilyForm, setShowFamilyForm] = useState(false);
  const [famName, setFamName] = useState("");
  const [famRelation, setFamRelation] = useState("parent");
  const [famAge, setFamAge] = useState("");

  // Add medicine reminder state
  const [showMedForm, setShowMedForm] = useState(false);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("1 tab · Morning & Night");

  const [dailyTipIdx] = useState(() => computeDailyTipIndex(DAILY_DOCTOR_TIPS.length));

  // Handwritten Rx Scanner state (CamScanner Cropper + Mandatory Confirm Sheet)
  const [scanningRx, setScanningRx] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanMeta, setScanMeta] = useState<{
    diagnosisContext?: string | null;
    advice?: string | null;
    providerUsed?: string | null;
    escalatedToPro?: boolean;
  }>({});
  const [scannedRxItems, setScannedRxItems] = useState<ParsedMedicineItem[]>([]);
  const [rxConfirmOpen, setRxConfirmOpen] = useState(false);
  const [confirmingRx, setConfirmingRx] = useState(false);
  const [rxConfirmError, setRxConfirmError] = useState("");
  const [rxScanError, setRxScanError] = useState("");
  const [rxSuccessMsg, setRxSuccessMsg] = useState("");

  // MedGemma search state
  const [medQuery, setMedQuery] = useState("");
  const [medAnswer, setMedAnswer] = useState<{ answer: string; disclaimer: string } | null>(null);
  const [searchingMed, setSearchingMed] = useState(false);
  const [medModalOpen, setMedModalOpen] = useState(false);

  // Emergency / Medical Google Search state
  const [locatorQuery, setLocatorQuery] = useState("");
  const [emergencyPopupQuery, setEmergencyPopupQuery] = useState<string | null>(null);

  // Live AQI, Cross-Clinic Doctor Discovery & Store
  const [localAqi, setLocalAqi] = useState<AqiInfo | null>(null);
  const [clinicQuery, setClinicQuery] = useState("");
  const [discoveredClinics, setDiscoveredClinics] = useState<DiscoveredClinic[]>([]);
  const [searchingClinics, setSearchingClinics] = useState(false);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [oemOffers, setOemOffers] = useState<OemOffer[]>([]);
  const [shareWallet, setShareWallet] = useState<ShareWallet | null>(null);
  const [careCoins, setCareCoins] = useState<CareCoinsState>({
    balance: 0,
    lifetime_earned: 0,
    current_streak: 0,
    multiplier: 1,
    checked_in_today: false,
    daily_tip_claimed_today: false,
    ledger: [],
  });
  const [medsTakenToday, setMedsTakenToday] = useState<string[]>([]);
  const [familyCheckedToday, setFamilyCheckedToday] = useState<string[]>([]);
  const [redeemedVoucher, setRedeemedVoucher] = useState<{ title: string; code: string } | null>(null);
  const [retentionBusy, setRetentionBusy] = useState(false);
  const [unlockingShare, setUnlockingShare] = useState(false);
  const [loggingReferral, setLoggingReferral] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Early Alarm & Healthy Habit Tracker state
  const [alarmTime, setAlarmTime] = useState("06:00");
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [missionType, setMissionType] = useState<"math" | "water" | "medicine">("math");
  const [streakCount, setStreakCount] = useState(5);
  const [missionCompletedToday, setMissionCompletedToday] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const [mathNums, setMathNums] = useState<[number, number]>([14, 9]);
  const [mathInput, setMathInput] = useState("");
  const [missionError, setMissionError] = useState("");
  const [habitScore, setHabitScore] = useState(78);
  const [isRestDay, setIsRestDay] = useState(false);
  const [waterGlasses, setWaterGlasses] = useState(4);
  const [habitHistory7d, setHabitHistory7d] = useState<HabitDayRow[]>([]);
  const [vitalsLogs, setVitalsLogs] = useState<VitalsLog[]>([]);
  const [bpInput, setBpInput] = useState("");
  const [sugarInput, setSugarInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [activeOrgId, setActiveOrgId] = useState<string>("");
  const [rescheduleAppt, setRescheduleAppt] = useState<CrossClinicAppt | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rescheduleSlots, setRescheduleSlots] = useState<Array<{ starts_at: string; label: string }>>([]);
  const [selectedNewSlot, setSelectedNewSlot] = useState("");
  const [apptActionBusy, setApptActionBusy] = useState(false);

  // Manual / Local Appointment Feeding state
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualClinic, setManualClinic] = useState("");
  const [manualDoctor, setManualDoctor] = useState("");
  const [manualDept, setManualDept] = useState("");
  const [manualDateTime, setManualDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [manualFee, setManualFee] = useState("");
  const [manualNotes, setManualNotes] = useState("");

  // Broadcast Pop-Up Notification state
  const [popupBroadcast, setPopupBroadcast] = useState<ClinicResource | null>(null);
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<string[]>([]);
  const [showWelcomeUnlock, setShowWelcomeUnlock] = useState(false);
  const [habits, setHabits] = useState<Array<{ id: string; label: string; done: boolean }>>([
    { id: "water", label: "Morning Water", done: true },
    { id: "walk", label: "30m Walk / Yoga", done: false },
    { id: "meds", label: "On-Time Meds", done: false },
    { id: "sleep", label: "7h+ Sleep", done: false },
  ]);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (demoMode) {
      setAccount({
        id: "demo-acc",
        phone_e164: defaultPhone || "+91 98315 82626",
        full_name: defaultName,
        age: 34,
        gender: "Male",
        email: defaultEmail || "patient@synthycon.com",
        pin_code: "700001",
        profile_completed: true,
      });
      setPhoneNumber(defaultPhone || "+91 98315 82626");
      setAge("34");
      setGender("Male");
      setEmail(defaultEmail || "patient@synthycon.com");
      setPinCode("700001");
      setFamily([
        { id: "fam-1", full_name: "Amina Begum", relation: "parent", age: 62, gender: "Female" },
        { id: "fam-2", full_name: "Zoya Alam", relation: "child", age: 6, gender: "Female" },
      ]);
      setReminders([
        { id: "rem-1", medicine_name: "Metformin 500mg", dosage: "1 tab after dinner", schedule_times: ["20:30"], active: true },
        { id: "rem-2", medicine_name: "Vitamin D3 60K", dosage: "Weekly Sunday morning", schedule_times: ["09:00"], active: true },
      ]);
      setCrossAppts([
        {
          id: "appt-1",
          organization_id: "org-saltlake",
          clinic_name: "Synthycon Care Clinic · Salt Lake",
          clinic_slug: clinicSlug || "demo-clinic",
          clinic_phone: "+919330483304",
          doctor_name: "Dr. Ishita Sen",
          starts_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          status: "confirmed",
        },
        {
          id: "appt-2",
          organization_id: "org-parkstreet",
          clinic_name: "City Heart & Chest Clinic · Park Street",
          clinic_slug: clinicSlug || "demo-clinic",
          clinic_phone: "+919330483304",
          doctor_name: "Dr. R. Mehta",
          starts_at: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(),
          status: "completed",
        },
      ]);
      setActiveOrgId("org-saltlake");
      setResources([
        {
          id: "res-1",
          organization_id: "org-saltlake",
          title: "Winter AQI & Respiratory Care Camp (12 Dec)",
          resource_type: "broadcast",
          category: "camp",
          is_highlighted: true,
          description: "Free spirometry screening & special winter wellness package for registered patients.",
          external_link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        },
        {
          id: "res-2",
          organization_id: "org-saltlake",
          title: "Clinic Health Tips on Instagram",
          resource_type: "broadcast",
          category: "social",
          description: "3 morning breathing exercises for winter smog protection.",
          external_link: "https://www.instagram.com/",
        },
        {
          id: "res-3",
          organization_id: "org-saltlake",
          title: "Fasting Blood Sugar Prep Guide (PDF)",
          resource_type: "prep_guide",
          description: "8-10 hour fasting instructions before morning lab draw.",
          file_url: "/clinics",
        },
        {
          id: "res-4",
          organization_id: "org-parkstreet",
          title: "Cardiac Lipid & ECG Checkup Camp (Park Street)",
          resource_type: "broadcast",
          category: "camp",
          is_highlighted: true,
          description: "Exclusive 20% privilege checkup at City Heart & Chest Clinic.",
          external_link: "https://www.facebook.com/",
        },
      ]);
      setLocalAqi({ us_aqi: 94, pm2_5: 32, label: "Moderate", city: "Kolkata · 700001" });
      setDiscoveredClinics([
        {
          id: "clinic-1",
          name: "Synthycon Care Clinic · Salt Lake",
          slug: clinicSlug || "demo-clinic",
          doctors: ["Dr. Ishita Sen", "Dr. Arnab Roy"],
        },
        {
          id: "clinic-2",
          name: "City Heart & Chest Clinic · Park Street",
          slug: clinicSlug || "demo-clinic",
          doctors: ["Dr. R. Mehta"],
        },
      ]);
      setStoreProducts([
        { id: "p-1", title: "Digital BP Monitor", price_inr: 1899, clinic_slug: clinicSlug || "demo-clinic" },
        { id: "p-2", title: "N95 Pollution Mask (Pack of 5)", price_inr: 299, clinic_slug: clinicSlug || "demo-clinic" },
        { id: "p-3", title: "Vitamin D3 60K (4 Caps)", price_inr: 145, clinic_slug: clinicSlug || "demo-clinic" },
      ]);
      setOemOffers([
        {
          id: "oem-1",
          title: "Synthycon Omega-3 + CoQ10 Heart Blend",
          subtitle: "Clinician-vetted daily cardiovascular & lipid support supplement.",
          category: "supplement",
          cta_label: "View Supplement",
          affiliate_url: "https://synthycon.com/wellness/omega3",
          badge_text: "OEM Partner Pick",
        },
        {
          id: "oem-2",
          title: "Plant Protein & Gut Probiotic Sachets",
          subtitle: "Sugar-free morning nutrition for steady energy & digestion.",
          category: "nutrition",
          cta_label: "Claim 15% Off",
          affiliate_url: "https://synthycon.com/wellness/gut-protein",
          badge_text: "Affiliate Offer",
        },
        {
          id: "oem-3",
          title: "Full-Body Preventive Blood Panel",
          subtitle: "72 biomarkers with home sample collection at 6:30 AM.",
          category: "diagnostics",
          cta_label: "Book Package",
          affiliate_url: "https://synthycon.com/wellness/preventive-panel",
          badge_text: "Synthycon OEM",
        },
      ]);
      setShareWallet({
        week_key: "2026-W49",
        task_eligible: true,
        weekly_missions_done: 5,
        clinic_referrals_done: 3,
        habit_score: 78,
        is_unlocked: false,
        invites_remaining: 2,
        max_uses: 2,
        invite_code: null,
      });
      setCareCoins({
        balance: 245,
        lifetime_earned: 410,
        current_streak: 8,
        multiplier: 1.5,
        checked_in_today: false,
        daily_tip_claimed_today: false,
        ledger: [
          { id: "l-1", delta: 30, reason: "Daily Care Check-in (7d streak · 1.5x)", created_at: new Date().toISOString() },
          { id: "l-2", delta: 15, reason: "Vitals logged", created_at: new Date().toISOString() },
        ],
      });
      setHabitHistory7d(
        Array.from({ length: 7 }, (_, idx) => {
          const d = new Date(Date.now() - (6 - idx) * 24 * 3600 * 1000).toISOString().slice(0, 10);
          return {
            log_date: d,
            completed_habits: idx % 2 === 0 ? ["water", "walk", "meds", "sleep"] : ["water", "meds"],
            is_rest_day: idx === 3,
          };
        })
      );
      setVitalsLogs([
        {
          id: "v-1",
          bp_systolic: 120,
          bp_diastolic: 78,
          blood_sugar_mg_dl: 98,
          weight_kg: 71.0,
          recorded_at: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: "v-2",
          bp_systolic: 124,
          bp_diastolic: 82,
          blood_sugar_mg_dl: 106,
          weight_kg: 71.5,
          recorded_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: "v-3",
          bp_systolic: 130,
          bp_diastolic: 84,
          blood_sugar_mg_dl: 112,
          weight_kg: 72.1,
          recorded_at: new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString(),
        },
      ]);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/patient/workspace", { credentials: "include" });
      if (!res.ok) return;
      const json = await res.json();
      setAccount(json.account ?? null);
      if (json.account) {
        setFullName(json.account.full_name || defaultName);
        setPhoneNumber(json.account.phone_e164 || defaultPhone || "");
        setAge(json.account.age != null ? String(json.account.age) : "");
        setGender(json.account.gender || "Female");
        setEmail(json.account.email || defaultEmail || "");
        setPinCode(json.account.pin_code || "");
        if (!json.account.profile_completed) setEditingProfile(true);
      }
      setFamily(json.family_members ?? []);
      setReminders(json.medicine_reminders ?? []);
      setCrossAppts(json.cross_clinic_appointments ?? []);
      setResources(json.clinic_resources ?? []);
      const apptsList = (json.cross_clinic_appointments ?? []) as CrossClinicAppt[];
      const urlOrg = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("org") : null;
      if (urlOrg && apptsList.some((a) => a.organization_id === urlOrg)) {
        setActiveOrgId(urlOrg);
      } else if (apptsList.length > 0) {
        setActiveOrgId((prev) => prev || apptsList[0].organization_id);
      }
      if (json.local_aqi) setLocalAqi(json.local_aqi);
      if (Array.isArray(json.store_products)) setStoreProducts(json.store_products);
      if (json.habit_state) {
        setAlarmTime(json.habit_state.alarm_time || "06:00");
        setAlarmEnabled(Boolean(json.habit_state.alarm_enabled));
        setMissionType((json.habit_state.mission_type as "math" | "water" | "medicine") || "math");
        setStreakCount(Number(json.habit_state.streak_count ?? 0));
        setMissionCompletedToday(Boolean(json.habit_state.mission_completed));
        setWaterGlasses(Number(json.habit_state.water_glasses ?? 0));
        setIsRestDay(Boolean(json.habit_state.is_rest_day));
        setHabitScore(Number(json.habit_state.habit_score ?? 60));
        const doneIds = new Set<string>(json.habit_state.completed_habits ?? []);
        setHabits((prev) => prev.map((h) => ({ ...h, done: doneIds.has(h.id) })));
      }
      if (Array.isArray(json.habit_history_7d)) setHabitHistory7d(json.habit_history_7d);
      if (Array.isArray(json.vitals_logs)) setVitalsLogs(json.vitals_logs);
      if (Array.isArray(json.oem_offers)) setOemOffers(json.oem_offers);
      if (json.share_wallet) setShareWallet(json.share_wallet);
      if (json.care_coins) setCareCoins(json.care_coins);
      if (json.consent) setConsent(json.consent);
    } finally {
      setLoading(false);
    }
  }, [defaultEmail, defaultName]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadWorkspace();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadWorkspace]);

  async function postAction(payload: Record<string, unknown>) {
    if (demoMode) {
      if (payload.action === "medgemma_search") {
        return {
          ok: true,
          data: {
            answer:
              "For mild seasonal fever or AQI-triggered throat irritation, stay well hydrated, rest, and avoid dusty outdoor exposure. If fever exceeds 101°F or lasts over 48 hours, book a consultation with your clinic doctor.",
            disclaimer: "Informational only — not a medical diagnosis.",
          },
        };
      }
      if (payload.action === "save_profile") {
        return {
          ok: true,
          data: {
            account: {
              id: "demo-acc",
              phone_e164: defaultPhone || "+91 98315 82626",
              full_name: String(payload.full_name || defaultName),
              age: Number(payload.age || 34),
              gender: String(payload.gender || "Male"),
              email: String(payload.email || ""),
              pin_code: String(payload.pin_code || "700001"),
              profile_completed: true,
            },
          },
        };
      }
      if (payload.action === "add_family_member") {
        return {
          ok: true,
          data: {
            member: {
              id: nextDemoId("fam"),
              full_name: String(payload.full_name || "Family"),
              relation: String(payload.relation || "family"),
              age: payload.age != null ? Number(payload.age) : null,
              gender: "",
            },
          },
        };
      }
      if (payload.action === "add_medicine_reminder") {
        return {
          ok: true,
          data: {
            reminder: {
              id: nextDemoId("rem"),
              medicine_name: String(payload.medicine_name || ""),
              dosage: String(payload.dosage || ""),
              schedule_times: Array.isArray(payload.schedule_times) ? payload.schedule_times : ["08:00", "20:00"],
              active: true,
            },
          },
        };
      }
      if (payload.action === "add_vitals_log") {
        return {
          ok: true,
          data: {
            vital: {
              id: nextDemoId("v"),
              bp_systolic: payload.bp_systolic ?? null,
              bp_diastolic: payload.bp_diastolic ?? null,
              blood_sugar_mg_dl: payload.blood_sugar_mg_dl ?? null,
              weight_kg: payload.weight_kg ?? null,
              recorded_at: nowIso(),
            },
          },
        };
      }
      if (payload.action === "unlock_share_pass") {
        return {
          ok: true,
          data: {
            invite: {
              invite_code: "SYNC-W49X2",
              max_uses: 2,
              used_count: 0,
            },
          },
        };
      }
      if (payload.action === "log_clinic_referral") {
        return {
          ok: true,
          data: {
            clinic_referrals_done: (shareWallet?.clinic_referrals_done ?? 0) + 1,
          },
        };
      }
      if (payload.action === "daily_checkin") {
        const nextStreak = careCoins.checked_in_today ? careCoins.current_streak : careCoins.current_streak + 1;
        const mult = nextStreak >= 30 ? 2 : nextStreak >= 7 ? 1.5 : 1;
        const reward = Math.round(20 * mult);
        return {
          ok: true,
          data: {
            coins_awarded: careCoins.checked_in_today ? 0 : reward,
            balance: careCoins.checked_in_today ? careCoins.balance : careCoins.balance + reward,
            current_streak: nextStreak,
            multiplier: mult,
          },
        };
      }
      if (payload.action === "claim_daily_tip") {
        return {
          ok: true,
          data: {
            coins_awarded: careCoins.daily_tip_claimed_today ? 0 : 10,
            balance: careCoins.daily_tip_claimed_today ? careCoins.balance : careCoins.balance + 10,
          },
        };
      }
      if (payload.action === "mark_med_taken" || payload.action === "family_care_checkin") {
        const reward = payload.action === "mark_med_taken" ? 10 : 5;
        return { ok: true, data: { coins_awarded: reward, balance: careCoins.balance + reward } };
      }
      if (payload.action === "redeem_coins") {
        const cost = Number(payload.cost ?? 0);
        if (careCoins.balance < cost) {
          return { ok: false, data: { error: `Need ${cost} Health Coins (you have ${careCoins.balance}).` } };
        }
        return {
          ok: true,
          data: {
            balance: careCoins.balance - cost,
            voucher_code: demoVoucherCode(),
          },
        };
      }
      return { ok: true, data: {} };
    }
    const res = await fetch("/api/patient/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  }

  async function handleDiscoverClinics(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (demoMode) return;
    setSearchingClinics(true);
    const { ok, data } = await postAction({
      action: "discover_clinics",
      query: clinicQuery,
      pin_code: pinCode,
    });
    setSearchingClinics(false);
    if (ok && Array.isArray(data.clinics)) {
      setDiscoveredClinics(data.clinics);
    }
  }

  async function handleUnlockSharePass() {
    setUnlockingShare(true);
    const { ok, data } = await postAction({ action: "unlock_share_pass" });
    setUnlockingShare(false);
    if (ok && data.invite) {
      setShareWallet((prev) =>
        prev
          ? {
              ...prev,
              is_unlocked: true,
              invite_code: data.invite.invite_code,
              max_uses: Number(data.invite.max_uses ?? 2),
              invites_remaining: Math.max(
                0,
                Number(data.invite.max_uses ?? 2) - Number(data.invite.used_count ?? 0)
              ),
            }
          : prev
      );
      setStatusMsg("Exclusive Care Pass unlocked! You can share with up to 2 people this week.");
    } else if (data?.error) {
      setStatusMsg(String(data.error));
    }
  }

  async function handleLogReferral() {
    setLoggingReferral(true);
    const { ok, data } = await postAction({ action: "log_clinic_referral" });
    setLoggingReferral(false);
    if (ok) {
      const nextRefs = Number(data.clinic_referrals_done ?? (shareWallet?.clinic_referrals_done ?? 0) + 1);
      setShareWallet((prev) =>
        prev
          ? {
              ...prev,
              clinic_referrals_done: nextRefs,
              task_eligible:
                prev.task_eligible || nextRefs >= 5 || prev.weekly_missions_done >= 5 || prev.habit_score >= 75,
            }
          : prev
      );
    }
  }

  function handleCopyShareLink(code: string) {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://synthycon.com";
    const shareUrl = `${origin}/patient?invite=${encodeURIComponent(code)}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(shareUrl);
    }
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2500);
  }

  async function handleDailyCheckin() {
    if (careCoins.checked_in_today || retentionBusy) return;
    setRetentionBusy(true);
    const { ok, data } = await postAction({ action: "daily_checkin" });
    setRetentionBusy(false);
    if (ok) {
      setCareCoins((prev) => ({
        ...prev,
        balance: Number(data.balance ?? prev.balance),
        lifetime_earned: prev.lifetime_earned + Number(data.coins_awarded ?? 20),
        current_streak: Number(data.current_streak ?? prev.current_streak + 1),
        multiplier: Number(data.multiplier ?? prev.multiplier),
        checked_in_today: true,
      }));
    }
  }

  async function handleClaimDailyTip() {
    if (careCoins.daily_tip_claimed_today || retentionBusy) return;
    setRetentionBusy(true);
    const { ok, data } = await postAction({ action: "claim_daily_tip" });
    setRetentionBusy(false);
    if (ok) {
      setCareCoins((prev) => ({
        ...prev,
        balance: Number(data.balance ?? prev.balance + 10),
        lifetime_earned: prev.lifetime_earned + Number(data.coins_awarded ?? 10),
        daily_tip_claimed_today: true,
      }));
    }
  }

  async function handleMarkMedTaken(medId: string, medLabel: string) {
    if (medsTakenToday.includes(medId)) return;
    setMedsTakenToday((prev) => [...prev, medId]);
    const { ok, data } = await postAction({
      action: "mark_med_taken",
      reminder_id: medId,
      label: `Dose taken: ${medLabel}`,
    });
    if (ok) {
      setCareCoins((prev) => ({
        ...prev,
        balance: Number(data.balance ?? prev.balance + 10),
        lifetime_earned: prev.lifetime_earned + Number(data.coins_awarded ?? 10),
      }));
    } else {
      setMedsTakenToday((prev) => prev.filter((id) => id !== medId));
      setStatusMsg(String(data?.error || "Could not record medicine check-in."));
    }
  }

  async function handleFamilyCheckin(memberId: string, memberName: string) {
    if (familyCheckedToday.includes(memberId)) return;
    setFamilyCheckedToday((prev) => [...prev, memberId]);
    const { ok, data } = await postAction({
      action: "family_care_checkin",
      family_member_id: memberId,
      label: `Family check-in: ${memberName}`,
    });
    if (ok) {
      setCareCoins((prev) => ({
        ...prev,
        balance: Number(data.balance ?? prev.balance + 5),
        lifetime_earned: prev.lifetime_earned + Number(data.coins_awarded ?? 5),
      }));
    } else {
      setFamilyCheckedToday((prev) => prev.filter((id) => id !== memberId));
      setStatusMsg(String(data?.error || "Could not record family check-in."));
    }
  }

  async function handleRedeemCoins(title: string, cost: number) {
    if (retentionBusy) return;
    setRetentionBusy(true);
    const { ok, data } = await postAction({ action: "redeem_coins", reward_title: title, cost });
    setRetentionBusy(false);
    if (ok) {
      setCareCoins((prev) => ({ ...prev, balance: Number(data.balance ?? Math.max(0, prev.balance - cost)) }));
      setRedeemedVoucher({ title, code: String(data.voucher_code || "CARE-VIP26") });
    } else if (data?.error) {
      setStatusMsg(String(data.error));
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setStatusMsg(null);
    const { ok, data } = await postAction({
      action: "save_profile",
      full_name: fullName,
      phone_e164: phoneNumber,
      age: Number(age),
      gender,
      email,
      pin_code: pinCode,
    });
    setSavingProfile(false);
    if (ok && data.account) {
      setAccount(data.account);
      setEditingProfile(false);
      setStatusMsg("Profile saved.");
    } else {
      setStatusMsg(data.error || "Please fill all required fields.");
    }
  }

  async function handleAddFamily(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const { ok, data } = await postAction({
      action: "add_family_member",
      full_name: famName,
      relation: famRelation,
      age: famAge ? Number(famAge) : null,
    });
    if (ok && data.member) {
      setFamily((prev) => [...prev, data.member]);
      setFamName("");
      setFamAge("");
      setShowFamilyForm(false);
    } else {
      setStatusMsg(String(data?.error || "Could not add family member."));
    }
  }

  async function handleAddReminder(
    name: string,
    dosage: string,
    scheduleTimes: string[] = ["08:00", "20:00"]
  ): Promise<boolean> {
    setStatusMsg(null);
    const { ok, data } = await postAction({
      action: "add_medicine_reminder",
      medicine_name: name,
      dosage,
      family_member_id: activeMemberId === "self" ? null : activeMemberId,
      schedule_times: scheduleTimes,
    });
    if (ok && data.reminder) {
      setReminders((prev) => [data.reminder, ...prev]);
      setMedName("");
      setShowMedForm(false);
      return true;
    } else {
      setStatusMsg(String(data?.error || "Could not add medicine reminder."));
      return false;
    }
  }

  async function runVisionRxScan(params: {
    base64?: string;
    mimeType?: string;
    previewUrl?: string | null;
    demo?: boolean;
  }) {
    setScanningRx(true);
    setRxScanError("");
    setRxSuccessMsg("");
    try {
      const payload = params.demo
        ? { demo: true }
        : { image_base64: params.base64, mime_type: params.mimeType || "image/jpeg" };

      const res = await fetch("/api/patient/scan-prescription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        setRxScanError(json.error || "Unable to read prescription.");
      } else {
        setScanPreviewUrl(params.previewUrl ?? null);
        setScanMeta({
          diagnosisContext: json.diagnosis_context ?? null,
          advice: json.advice ?? null,
          providerUsed: json.provider_used ?? null,
          escalatedToPro: Boolean(json.escalated_to_pro),
        });
        setScannedRxItems(Array.isArray(json.items) ? json.items : []);
        setRxConfirmError("");
        setRxConfirmOpen(true);
      }
    } catch {
      setRxScanError("Failed to scan prescription image.");
    } finally {
      setScanningRx(false);
    }
  }

  async function handleRxFileSelected(file?: File | null) {
    if (!file) {
      if (demoMode) {
        await runVisionRxScan({ demo: true });
      }
      return;
    }
    setRxScanError("");
    setRxSuccessMsg("");
    setCropFile(file);
  }

  async function handleConfirmScannedMedicines(confirmedItems: ParsedMedicineItem[]) {
    setConfirmingRx(true);
    setRxConfirmError("");
    try {
      const res = await fetch("/api/patient/confirm-scanned-medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          demo: demoMode,
          family_member_id: activeMemberId === "self" ? null : activeMemberId,
          items: confirmedItems.map((it) => ({
            medicine_name: it.medicine_name,
            dosage: it.dosage,
            schedule_times: it.schedule_times,
            salt_composition: it.salt_composition,
            confirmed: true,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRxConfirmError(String(json.error || "Could not activate medicines."));
        return;
      }
      if (Array.isArray(json.reminders) && json.reminders.length > 0) {
        setReminders((prev) => [...json.reminders, ...prev]);
      } else {
        for (const it of confirmedItems) {
          await handleAddReminder(
            it.medicine_name,
            `${it.dosage}${it.meal_timing === "before_meal" ? " · Before Meal" : it.meal_timing === "after_meal" ? " · After Meal" : ""}`,
            it.schedule_times
          );
        }
      }
      setRxConfirmOpen(false);
      setScannedRxItems([]);
      setRxSuccessMsg(`✓ Activated ${confirmedItems.length} confirmed medicine reminder(s).`);
    } catch {
      setRxConfirmError("Network error confirming reminders.");
    } finally {
      setConfirmingRx(false);
    }
  }

  async function handleToggleReminder(id: string, active: boolean) {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, active } : r)));
    await postAction({ action: "toggle_medicine_reminder", reminder_id: id, active });
  }

  async function handleMedGemmaSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!medQuery.trim()) return;
    setSearchingMed(true);
    const { ok, data } = await postAction({
      action: "medgemma_search",
      query: medQuery,
      pin_code: pinCode,
    });
    setSearchingMed(false);
    if (ok) {
      setMedAnswer(data);
      setMedModalOpen(true);
    }
  }

  async function syncHabitState(next: {
    alarm_time?: string;
    alarm_enabled?: boolean;
    mission_type?: "math" | "water" | "medicine";
    completed_habits?: string[];
    mission_completed?: boolean;
    water_glasses?: number;
    is_rest_day?: boolean;
  }) {
    const payload = {
      action: "save_habit_and_alarm",
      alarm_time: next.alarm_time ?? alarmTime,
      alarm_enabled: next.alarm_enabled ?? alarmEnabled,
      mission_type: next.mission_type ?? missionType,
      completed_habits: next.completed_habits ?? habits.filter((h) => h.done).map((h) => h.id),
      mission_completed: next.mission_completed ?? missionCompletedToday,
      streak_count: streakCount,
      water_glasses: next.water_glasses ?? waterGlasses,
      is_rest_day: next.is_rest_day ?? isRestDay,
      habit_score: habitScore,
    };
    const { ok, data } = await postAction(payload);
    if (ok && data.habit_state) {
      setStreakCount(Number(data.habit_state.streak_count ?? streakCount));
      setMissionCompletedToday(Boolean(data.habit_state.mission_completed));
      if (data.habit_state.habit_score != null) setHabitScore(Number(data.habit_state.habit_score));
    }
  }

  async function handleAddVitals(e: React.FormEvent) {
    e.preventDefault();
    const bpParts = bpInput.split("/").map((n) => Number(n.trim()));
    const bpSys = Number.isFinite(bpParts[0]) && bpParts[0] > 0 ? bpParts[0] : null;
    const bpDia = Number.isFinite(bpParts[1]) && bpParts[1] > 0 ? bpParts[1] : null;
    const sugar = sugarInput ? Number(sugarInput) : null;
    const weight = weightInput ? Number(weightInput) : null;
    if (!bpSys && !sugar && !weight) return;

    const { ok, data } = await postAction({
      action: "add_vitals_log",
      bp_systolic: bpSys,
      bp_diastolic: bpDia,
      blood_sugar_mg_dl: sugar,
      weight_kg: weight,
      family_member_id: activeMemberId === "self" ? null : activeMemberId,
    });
    if (ok && data.vital) {
      setVitalsLogs((prev) => [data.vital, ...prev]);
      setBpInput("");
      setSugarInput("");
      setWeightInput("");
    }
  }

  function openWakeUpMission() {
    const a = 11 + Math.floor(Math.random() * 15);
    const b = 6 + Math.floor(Math.random() * 14);
    setMathNums([a, b]);
    setMathInput("");
    setMissionError("");
    setMissionOpen(true);
  }

  async function completeWakeUpMission() {
    if (missionType === "math" && Number(mathInput) !== mathNums[0] + mathNums[1]) {
      setMissionError("Incorrect answer — solve to stop the alarm!");
      return;
    }
    const nextStreak = missionCompletedToday ? streakCount : streakCount + 1;
    setStreakCount(nextStreak);
    setMissionCompletedToday(true);
    setMissionOpen(false);
    await syncHabitState({ mission_completed: true });
  }

  async function handleCrossClinicCancel(appt: CrossClinicAppt) {
    setApptActionBusy(true);
    if (demoMode) {
      setCrossAppts((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: "cancelled" } : a)));
      setApptActionBusy(false);
      return;
    }
    const { ok } = await postAction({ action: "cancel_appointment", appointment_id: appt.id });
    if (ok) {
      setCrossAppts((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: "cancelled" } : a)));
    }
    setApptActionBusy(false);
  }

  useEffect(() => {
    if (!rescheduleAppt) return;
    if (demoMode) {
      const demoTimer = window.setTimeout(() => {
        setRescheduleSlots([
          { starts_at: new Date(`${rescheduleDate}T10:00:00+05:30`).toISOString(), label: "10:00 AM" },
          { starts_at: new Date(`${rescheduleDate}T11:30:00+05:30`).toISOString(), label: "11:30 AM" },
          { starts_at: new Date(`${rescheduleDate}T16:30:00+05:30`).toISOString(), label: "04:30 PM" },
        ]);
      }, 0);
      return () => window.clearTimeout(demoTimer);
    }
    if (!rescheduleAppt.clinic_slug || !rescheduleAppt.service_id || !rescheduleAppt.location_id || !rescheduleAppt.resource_id) {
      const clearTimer = window.setTimeout(() => setRescheduleSlots([]), 0);
      return () => window.clearTimeout(clearTimer);
    }
    createClient()
      .rpc("get_public_booking_slots", {
        p_slug: rescheduleAppt.clinic_slug,
        p_service_id: rescheduleAppt.service_id,
        p_location_id: rescheduleAppt.location_id,
        p_resource_id: rescheduleAppt.resource_id,
        p_date: rescheduleDate,
      })
      .then(({ data }) => {
        setRescheduleSlots((data as Array<{ starts_at: string; label: string }>) ?? []);
      });
  }, [rescheduleAppt, rescheduleDate, demoMode]);

  async function handleCrossClinicReschedule() {
    if (!rescheduleAppt || !selectedNewSlot) return;
    setApptActionBusy(true);
    if (demoMode) {
      setCrossAppts((prev) =>
        prev.map((a) => (a.id === rescheduleAppt.id ? { ...a, starts_at: selectedNewSlot, status: "confirmed" } : a))
      );
      setRescheduleAppt(null);
      setSelectedNewSlot("");
      setApptActionBusy(false);
      return;
    }
    const { ok } = await postAction({
      action: "reschedule_appointment",
      appointment_id: rescheduleAppt.id,
      starts_at: selectedNewSlot,
    });
    if (ok) {
      setCrossAppts((prev) =>
        prev.map((a) => (a.id === rescheduleAppt.id ? { ...a, starts_at: selectedNewSlot, status: "confirmed" } : a))
      );
      setRescheduleAppt(null);
      setSelectedNewSlot("");
    }
    setApptActionBusy(false);
  }

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const saved = JSON.parse(window.localStorage.getItem("synthycon_dismissed_broadcasts") || "[]");
        if (Array.isArray(saved)) setDismissedBroadcastIds(saved);
      } catch {
        // ignore
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const candidate = resources.find(
        (r) =>
          (!activeOrgId || !r.organization_id || r.organization_id === activeOrgId) &&
          (r.is_highlighted || r.category === "camp" || r.category === "package" || r.category === "new_doctor") &&
          !dismissedBroadcastIds.includes(r.id)
      );
      setPopupBroadcast(candidate ?? null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [resources, activeOrgId, dismissedBroadcastIds]);

  useEffect(() => {
    if (loading) return;
    const t = window.setTimeout(() => {
      try {
        const seenKey = "synthycon_welcome_unlocked_v1";
        const alreadySeen = window.localStorage.getItem(seenKey);
        if (!alreadySeen) {
          setShowWelcomeUnlock(true);
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [loading]);

  function dismissWelcomeUnlock() {
    setShowWelcomeUnlock(false);
    try {
      window.localStorage.setItem("synthycon_welcome_unlocked_v1", "1");
    } catch {
      // ignore
    }
  }

  function dismissBroadcastPopup(id: string) {
    const next = Array.from(new Set([...dismissedBroadcastIds, id]));
    setDismissedBroadcastIds(next);
    setPopupBroadcast(null);
    try {
      window.localStorage.setItem("synthycon_dismissed_broadcasts", JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function handleAddManualAppointment(e: React.FormEvent) {
    e.preventDefault();
    if (!manualClinic.trim() || !manualDoctor.trim() || !manualDateTime) return;
    if (demoMode) {
      const newLocal: CrossClinicAppt = {
        id: nextDemoId("manual"),
        organization_id: "manual",
        clinic_name: manualClinic.trim(),
        clinic_slug: "",
        doctor_name: manualDoctor.trim(),
        department: manualDept.trim(),
        fee_inr: manualFee ? Number(manualFee) : null,
        starts_at: new Date(manualDateTime).toISOString(),
        status: "local",
        notes: manualNotes.trim(),
        is_manual: true,
      };
      setCrossAppts((prev) => [newLocal, ...prev]);
      setManualClinic("");
      setManualDoctor("");
      setManualDept("");
      setManualFee("");
      setManualNotes("");
      setShowManualForm(false);
      return;
    }
    const { ok, data } = await postAction({
      action: "add_manual_appointment",
      clinic_name: manualClinic.trim(),
      doctor_name: manualDoctor.trim(),
      department: manualDept.trim(),
      starts_at: manualDateTime,
      fee_inr: manualFee ? Number(manualFee) : null,
      notes: manualNotes.trim(),
      family_member_id: activeMemberId === "self" ? null : activeMemberId,
    });
    if (ok && data.appointment) {
      setCrossAppts((prev) => [data.appointment, ...prev]);
      setManualClinic("");
      setManualDoctor("");
      setManualDept("");
      setManualFee("");
      setManualNotes("");
      setShowManualForm(false);
    }
  }

  async function handleSaveConsent(next: ConsentState) {
    setConsent(next);
    await postAction({ action: "save_consent", ...next });
  }

  if (loading) {
    return (
      <div className="p-4 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#199A8E]" /> Loading Care Pass...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {sectionFilter === "care_hub" && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { id: "all", label: "All Care Tools" },
            { id: "vitals", label: "Vitals & Family" },
            { id: "meds_habits", label: "Meds & Habits" },
            { id: "ai_clinic", label: "AI & Clinics" },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCareTab(pill.id as "all" | "vitals" | "meds_habits" | "ai_clinic")}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition cursor-pointer ${
                careTab === pill.id
                  ? "bg-[#199A8E] text-white"
                  : "bg-[#FBFBFB] border border-[#E8F3F1] text-[#717784] hover:text-[#101623]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      )}

      {/* First-Time Clinic Welcome & Care Pass Unlock */}
      {!hideWelcomePopups && sectionFilter !== "perks_only" && showWelcomeUnlock && (() => {
        const welcomeClinic =
          (crossAppts.find((a) => a.organization_id === activeOrgId) ?? crossAppts[0])?.clinic_name ||
          "Synthycon Care Clinic";
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-3xl bg-gradient-to-br from-[#199A8E] via-[#178E83] to-[#137A70] text-white p-6 shadow-2xl border border-white/30 space-y-4 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                <Unlock className="w-7 h-7 text-[#A7F3D0] animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-semibold uppercase tracking-wide">
                  <Sparkles className="w-3 h-3" /> Care Pass Unlocked
                </div>
                <h2 className="text-lg font-semibold text-white leading-snug pt-1">
                  Welcome to {welcomeClinic}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Hi <strong className="text-white">{fullName || defaultName || "Patient"}</strong>, your exclusive Care Pass is now unlocked for instant bookings, prescriptions, and clinic updates.
                </p>
              </div>
              <button
                type="button"
                onClick={dismissWelcomeUnlock}
                className="w-full h-10 rounded-xl bg-gradient-to-r from-[#52D1C6] to-[#199A8E] hover:opacity-95 text-white text-xs font-semibold tracking-wide shadow-lg transition"
              >
                Open My Care Pass →
              </button>
            </div>
          </div>
        );
      })()}

      {/* Mandatory Care Pass Signup Gate (Name, Phone, Email, Age, Gender) */}
      {!hideWelcomePopups && sectionFilter !== "perks_only" && !showWelcomeUnlock && account && !account.profile_completed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-[#E8F3F1] space-y-3.5"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F3F1] text-[#199A8E] text-[10px] font-semibold uppercase tracking-wider border border-[#199A8E]/25">
                Care Pass Signup
              </div>
              <h2 className="text-base font-semibold text-slate-900">Complete Your Patient Profile</h2>
              <p className="text-[11px] text-slate-500">
                Please confirm your mandatory details to activate your permanent Care Pass (always signed in).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name *"
                required
                className="col-span-2 rounded-xl border border-[#E8F3F1] px-3 py-2 text-xs"
              />
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Phone Number *"
                required
                className="col-span-2 rounded-xl border border-[#E8F3F1] px-3 py-2 text-xs"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address *"
                required
                className="col-span-2 rounded-xl border border-[#E8F3F1] px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age *"
                required
                min={0}
                max={125}
                className="rounded-xl border border-[#E8F3F1] px-3 py-2 text-xs"
              />
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                required
                className="rounded-xl border border-[#E8F3F1] px-2.5 py-2 text-xs bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
              <input
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-Digit PIN Code (Optional)"
                className="col-span-2 rounded-xl border border-[#E8F3F1] px-3 py-2 text-xs"
              />
            </div>
            {statusMsg && <p className="text-[11px] text-rose-600 font-medium">{statusMsg}</p>}
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full h-10 rounded-xl bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold transition disabled:opacity-60"
            >
              {savingProfile ? "Creating Care Pass..." : "Complete Signup & Enter →"}
            </button>
          </form>
        </div>
      )}

      {/* 1. Compact Profile Bar + Family Switcher */}
      {showCareVitals && (
      <>
      <div className="bg-white rounded-2xl p-3.5 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {account?.pat_code && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider bg-[#199A8E] text-[#E8F3F1] px-2 py-0.5 rounded-md">
                {account.pat_code}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-[#E8F3F1] text-[#199A8E] border border-[#199A8E]/25 px-2 py-0.5 rounded-md">
              <MapPin className="w-3 h-3" /> {pinCode ? `PIN ${pinCode}` : "Set PIN"}
            </span>
            <button
              type="button"
              onClick={() => setEditingProfile((v) => !v)}
              className="text-[11px] font-semibold text-[#199A8E] hover:underline"
            >
              {editingProfile ? "Hide Profile" : "Edit Profile"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowFamilyForm((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg"
          >
            <UserPlus className="w-3 h-3" /> Family
          </button>
        </div>
        {!editingProfile && statusMsg && (
          <p className="text-[11px] text-[#199A8E] font-medium bg-[#E8F3F1]/60 px-2.5 py-1 rounded-lg">{statusMsg}</p>
        )}

        {account && !demoMode && (
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            <span className="text-slate-500 font-semibold">Broadcast Consent:</span>
            <button
              type="button"
              onClick={() => {
                const next = !(account.clinic_broadcast_opt_in ?? true);
                setAccount((prev) => (prev ? { ...prev, clinic_broadcast_opt_in: next } : prev));
                void postAction({ action: "update_broadcast_prefs", clinic_broadcast_opt_in: next });
              }}
              className={`px-2 py-0.5 rounded-full font-bold border ${
                (account.clinic_broadcast_opt_in ?? true)
                  ? "bg-[#E8F3F1] text-[#199A8E] border-[#199A8E]/25"
                  : "bg-slate-100 text-slate-500 border-[#E8F3F1]"
              }`}
            >
              Clinic Updates: {(account.clinic_broadcast_opt_in ?? true) ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !(account.doctor_broadcast_opt_in ?? true);
                setAccount((prev) => (prev ? { ...prev, doctor_broadcast_opt_in: next } : prev));
                void postAction({ action: "update_broadcast_prefs", doctor_broadcast_opt_in: next });
              }}
              className={`px-2 py-0.5 rounded-full font-bold border ${
                (account.doctor_broadcast_opt_in ?? true)
                  ? "bg-sky-50 text-sky-700 border-sky-200"
                  : "bg-slate-100 text-slate-500 border-[#E8F3F1]"
              }`}
            >
              Doctor Updates: {(account.doctor_broadcast_opt_in ?? true) ? "ON" : "OFF"}
            </button>
          </div>
        )}

        {/* Family Pill Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setActiveMemberId("self")}
            className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 transition ${
              activeMemberId === "self"
                ? "bg-[#199A8E] text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {fullName || "Self"}
          </button>
          {family.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMemberId(m.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 transition ${
                activeMemberId === m.id
                  ? "bg-[#199A8E] text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {m.full_name} ({m.relation})
            </button>
          ))}
        </div>

        {/* Mandatory 6-Field Onboarding Form */}
        {editingProfile && (
          <form onSubmit={handleSaveProfile} className="pt-2 border-t border-slate-100 space-y-2.5">
            <div className="text-[11px] font-bold text-slate-700">
              Complete your Care Pass profile (mandatory)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name *"
                required
                className="col-span-2 rounded-lg border border-[#E8F3F1] px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age *"
                required
                min={0}
                max={125}
                className="rounded-lg border border-[#E8F3F1] px-3 py-1.5 text-xs"
              />
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Phone Number *"
                required
                className="rounded-lg border border-[#E8F3F1] px-3 py-1.5 text-xs"
              />
              <input
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="PIN Code (Optional)"
                className="rounded-lg border border-[#E8F3F1] px-3 py-1.5 text-xs"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email *"
                required
                className="col-span-2 rounded-lg border border-[#E8F3F1] px-3 py-1.5 text-xs"
              />
            </div>
            {statusMsg && <p className="text-[11px] text-[#199A8E] font-medium">{statusMsg}</p>}
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full h-9 rounded-xl bg-[#199A8E] text-white text-xs font-bold hover:bg-[#148278] disabled:opacity-60"
            >
              {savingProfile ? "Saving..." : "Save Care Pass Profile"}
            </button>
          </form>
        )}

        {/* Add Family Member Form */}
        {showFamilyForm && (
          <form onSubmit={handleAddFamily} className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#199A8E]" /> Add Family Member
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
                placeholder="Name"
                required
                className="col-span-2 rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                value={famAge}
                onChange={(e) => setFamAge(e.target.value)}
                placeholder="Age"
                className="rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={famRelation}
                onChange={(e) => setFamRelation(e.target.value)}
                className="flex-1 rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="parent">Parent</option>
                <option value="spouse">Spouse</option>
                <option value="child">Child</option>
                <option value="other">Other</option>
              </select>
              <button
                type="submit"
                className="px-4 rounded-lg bg-[#199A8E] text-white text-xs font-bold"
              >
                Add
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 1b. Daily Care Ring, Health Coins & 1-Tap Check-In */}
      {(() => {
        const habitsDone = habits.filter((h) => h.done).length;
        const medsTotal = Math.max(1, reminders.length);
        const medsDone = Math.min(medsTotal, medsTakenToday.length);
        const totalTasks = habits.length + medsTotal + 1;
        const doneTasks = habitsDone + medsDone + (careCoins.checked_in_today ? 1 : 0);
        const ringPct = Math.min(100, Math.round((doneTasks / totalTasks) * 100));
        const r = 22;
        const c = 2 * Math.PI * r;
        const offset = c - (ringPct / 100) * c;
        return (
          <div className="bg-gradient-to-br from-[#199A8E] via-[#178E83] to-[#137A70] text-white rounded-2xl p-4 space-y-3 shadow-md border border-[#199A8E]/25">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                  <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" />
                    <circle
                      cx="28"
                      cy="28"
                      r={r}
                      fill="none"
                      stroke="#A7F3D0"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={c}
                      strokeDashoffset={offset}
                    />
                  </svg>
                  <span className="absolute text-[11px] font-semibold text-white">{ringPct}%</span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">Today&apos;s Care Ring</div>
                  <div className="text-[10px] text-slate-300">
                    {doneTasks}/{totalTasks} daily actions done · {careCoins.current_streak}d streak
                  </div>
                  <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-semibold">
                    <Coins className="w-3 h-3" /> {careCoins.balance} Health Coins · {careCoins.multiplier}x
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={careCoins.checked_in_today || retentionBusy}
                onClick={() => void handleDailyCheckin()}
                className={`shrink-0 px-3 py-2 rounded-xl text-[11px] font-semibold transition ${
                  careCoins.checked_in_today
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                    : "bg-[#199A8E] hover:bg-[#148278] text-white shadow-sm"
                }`}
              >
                {careCoins.checked_in_today
                  ? "Checked In ✓"
                  : `Check In +${Math.round(20 * careCoins.multiplier)}`}
              </button>
            </div>

            {reminders.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#E8F3F1]">
                  1-Tap Medicine Check-In (+10 Coins each)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {reminders.slice(0, 4).map((rem) => {
                    const taken = medsTakenToday.includes(rem.id);
                    return (
                      <button
                        key={rem.id}
                        type="button"
                        onClick={() => void handleMarkMedTaken(rem.id, rem.medicine_name)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                          taken
                            ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                            : "bg-white/10 border-white/15 text-white hover:bg-white/15"
                        }`}
                      >
                        {taken ? <Check className="w-3 h-3 text-[#A7F3D0]" /> : <Pill className="w-3 h-3 text-[#E8F3F1]" />}
                        {rem.medicine_name} {taken ? "Taken" : "+10"}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 1c. Daily 60-Second Doctor Tip + Myth-Buster */}
      {(() => {
        const tip = DAILY_DOCTOR_TIPS[dailyTipIdx];
        return (
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                <Lightbulb className="w-3.5 h-3.5 text-[#D97706]" /> Daily 60-Sec Doctor Tip · {tip.tag}
              </span>
              <button
                type="button"
                disabled={careCoins.daily_tip_claimed_today || retentionBusy}
                onClick={() => void handleClaimDailyTip()}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition ${
                  careCoins.daily_tip_claimed_today
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-[#199A8E] text-white hover:bg-[#148278]"
                }`}
              >
                {careCoins.daily_tip_claimed_today ? "Claimed +10 ✓" : "Read & Claim +10"}
              </button>
            </div>
            <div className="text-xs font-semibold text-slate-900">{tip.title}</div>
            <p className="text-[11px] text-slate-600 leading-relaxed">{tip.body}</p>
            <div className="text-[10px] font-semibold text-slate-500">{tip.doctor}</div>
          </div>
        );
      })()}

      {/* 1d. Personal Care Score (0-1000) & Vitals Trend Sparklines */}
      {(() => {
        const careScore = Math.min(
          1000,
          Math.round(habitScore * 6.5 + Math.min(30, careCoins.current_streak) * 8 + (missionCompletedToday ? 75 : 25))
        );
        const bpValues = vitalsLogs
          .map((v) => v.bp_systolic)
          .filter((v): v is number => typeof v === "number")
          .slice(0, 6)
          .reverse();
        const sugarValues = vitalsLogs
          .map((v) => v.blood_sugar_mg_dl)
          .filter((v): v is number => typeof v === "number")
          .slice(0, 6)
          .reverse();
        const buildPoints = (vals: number[]) => {
          if (vals.length < 2) return "";
          const min = Math.min(...vals);
          const max = Math.max(...vals);
          const span = Math.max(1, max - min);
          return vals
            .map((v, i) => {
              const x = (i / (vals.length - 1)) * 100;
              const y = 24 - ((v - min) / span) * 18;
              return `${x},${y}`;
            })
            .join(" ");
        };
        return (
          <div className="bg-white rounded-2xl border border-[#E8F3F1] p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#199A8E]" /> Personal Care Score
                </div>
                <div className="text-[10px] text-slate-500">Live 0–1000 index from habits, streaks &amp; vitals</div>
              </div>
              <div className="text-right">
                <span className="text-lg font-semibold text-[#199A8E]">{careScore}</span>
                <span className="text-[10px] font-bold text-slate-400"> / 1000</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                  <span>BP Trend</span>
                  <span className="text-[#199A8E]">
                    {bpValues.length > 0 ? `${bpValues[bpValues.length - 1]} sys` : "No log"}
                  </span>
                </div>
                {bpValues.length >= 2 ? (
                  <svg viewBox="0 0 100 28" className="w-full h-7 mt-1 overflow-visible">
                    <polyline fill="none" stroke="#199A8E" strokeWidth="2.5" points={buildPoints(bpValues)} />
                  </svg>
                ) : (
                  <div className="text-[9px] text-slate-400 mt-2">Log 2+ BP readings for trend</div>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                  <span>Sugar Trend</span>
                  <span className="text-[#D97706]">
                    {sugarValues.length > 0 ? `${sugarValues[sugarValues.length - 1]} mg/dL` : "No log"}
                  </span>
                </div>
                {sugarValues.length >= 2 ? (
                  <svg viewBox="0 0 100 28" className="w-full h-7 mt-1 overflow-visible">
                    <polyline fill="none" stroke="#D97706" strokeWidth="2.5" points={buildPoints(sugarValues)} />
                  </svg>
                ) : (
                  <div className="text-[9px] text-slate-400 mt-2">Log 2+ sugar readings for trend</div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 1e. Family Care Hub (Parents & Kids Daily Check-In) */}
      {family.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E8F3F1] p-3.5 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Users className="w-3.5 h-3.5 text-[#199A8E]" /> Family Care Hub
            </span>
            <span className="text-[10px] font-semibold text-slate-500">
              Check on parents &amp; kids (+5 Coins)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {family.map((m) => {
              const done = familyCheckedToday.includes(m.id);
              return (
                <div
                  key={m.id}
                  className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{m.full_name}</div>
                    <div className="text-[10px] text-slate-500 capitalize">
                      {m.relation}
                      {m.age ? ` · ${m.age}y` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveMemberId(m.id)}
                      className="px-2 py-1 rounded-lg bg-white border border-[#E8F3F1] text-[10px] font-bold text-slate-700"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      disabled={done}
                      onClick={() => void handleFamilyCheckin(m.id, m.full_name)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                        done ? "bg-emerald-100 text-emerald-800" : "bg-[#199A8E] text-white hover:bg-[#148278]"
                      }`}
                    >
                      {done ? "Checked ✓" : "Check +5"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </>
      )}

      {/* 1f. Health Coins Rewards & Clinic Perks */}
      {showPerksAndStore && (
      <div className="bg-white rounded-2xl border border-[#E8F3F1] p-3.5 space-y-2.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Gift className="w-3.5 h-3.5 text-[#D97706]" /> Redeem Health Coins
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
            <Award className="w-3 h-3" /> {careCoins.balance} Coins
          </span>
        </div>
        {redeemedVoucher && (
          <div className="rounded-xl bg-[#E8F3F1] border border-[#199A8E]/25 p-2.5 flex items-center justify-between text-[11px] text-emerald-900">
            <span>
              Unlocked <strong>{redeemedVoucher.title}</strong> · Code:{" "}
              <strong className="font-mono">{redeemedVoucher.code}</strong>
            </span>
            <button type="button" onClick={() => setRedeemedVoucher(null)} className="text-[#199A8E] font-bold">
              ✕
            </button>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          {[
            { title: "15% OEM Supplement", cost: 150 },
            { title: "₹100 Clinic Credit", cost: 200 },
            { title: "Free Sugar Add-On", cost: 350 },
          ].map((perk) => (
            <button
              key={perk.title}
              type="button"
              disabled={retentionBusy || careCoins.balance < perk.cost}
              onClick={() => void handleRedeemCoins(perk.title, perk.cost)}
              className={`rounded-xl p-2 text-left border transition ${
                careCoins.balance >= perk.cost
                  ? "bg-slate-50 hover:bg-[#FFFBEB] border-[#E8F3F1] hover:border-[#D97706]"
                  : "bg-slate-50/50 border-slate-100 opacity-60 cursor-not-allowed"
              }`}
            >
              <div className="text-[10px] font-semibold text-slate-900 leading-snug">{perk.title}</div>
              <div className="text-[10px] font-bold text-[#D97706] mt-1">{perk.cost} Coins</div>
            </button>
          ))}
        </div>
      </div>
      )}

      {/* 2. DigiYatra-Style Swipeable Booking Deck (hidden when Top-of-Home Hero Carousel is active) */}
      {!hideBookingsCarousel && showCareAiClinics && (
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Synthycon Care Pass · Swipe Bookings
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="text-[11px] font-bold text-[#D97706] hover:underline"
            >
              + Add Local Visit
            </button>
            {clinicSlug && (
              <Link
                href={`/book/${clinicSlug}`}
                className="text-[11px] font-bold text-[#199A8E] hover:underline"
              >
                + Book New
              </Link>
            )}
          </div>
        </div>

        {/* Manual / Local Appointment Entry Form */}
        {showManualForm && (
          <form
            onSubmit={handleAddManualAppointment}
            className="mb-3 rounded-2xl bg-white border border-[#D97706]/40 p-3.5 shadow-sm space-y-2"
          >
            <div className="text-xs font-bold text-[#101623]">Add Local / Offline Appointment</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={manualClinic}
                onChange={(e) => setManualClinic(e.target.value)}
                placeholder="Clinic / Hospital Name *"
                required
                className="col-span-2 rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
              <input
                value={manualDoctor}
                onChange={(e) => setManualDoctor(e.target.value)}
                placeholder="Doctor Name *"
                required
                className="rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
              <input
                value={manualDept}
                onChange={(e) => setManualDept(e.target.value)}
                placeholder="Department"
                className="rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
              <input
                type="datetime-local"
                value={manualDateTime}
                onChange={(e) => setManualDateTime(e.target.value)}
                required
                className="rounded-lg border border-[#E8F3F1] px-2 py-1.5 text-[11px]"
              />
              <input
                type="number"
                value={manualFee}
                onChange={(e) => setManualFee(e.target.value)}
                placeholder="Fee (₹)"
                className="rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
              <input
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="col-span-2 rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#199A8E] text-white text-xs font-bold"
              >
                Save Local Visit
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="px-3 py-1.5 rounded-lg border border-[#E8F3F1] text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Active Clinic Quick Booking Bar (Call + WhatsApp) */}
        {(() => {
          const activeAppt = crossAppts.find((a) => a.organization_id === activeOrgId) ?? crossAppts[0];
          const clinicPhone = (activeAppt?.clinic_phone || "+918031008500").replace(/[^\d+]/g, "");
          const waDigits = clinicPhone.replace(/\D/g, "");
          const clinicLabel = activeAppt?.clinic_name || "Clinic";
          return (
            <div className="mb-2.5 grid grid-cols-2 gap-2">
              <a
                href={`tel:${clinicPhone}`}
                style={{ color: "#ffffff" }}
                className="inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-gradient-to-r from-[#199A8E] to-[#137A70] border border-white/30 !text-white text-[11px] font-semibold tracking-wide shadow-sm hover:opacity-95"
              >
                <PhoneCall className="w-3.5 h-3.5 text-[#E8F3F1] shrink-0" />
                <span className="!text-white">Call to Book</span>
              </a>
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                  `Hi ${clinicLabel}, I would like to book an appointment.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#ffffff" }}
                className="inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-[#16A34A] !text-white text-[11px] font-semibold tracking-wide shadow-sm hover:bg-[#15803D]"
              >
                <MessageCircle className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="!text-white">WhatsApp Booking</span>
              </a>
            </div>
          );
        })()}

        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2">
          {crossAppts.length === 0 ? (
            <div className="min-w-full snap-center rounded-2xl bg-gradient-to-br from-[#199A8E] to-[#137A70] text-white p-4 shadow-md">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#E8F3F1]">
                Active Clinic Pass
              </div>
              <div className="text-sm font-bold mt-1">{doctorName}</div>
              <p className="text-xs text-slate-300 mt-1">
                Your upcoming and past bookings across all Synthycon clinics will appear here.
              </p>
              {onOpenScheduleTab && (
                <button
                  type="button"
                  onClick={onOpenScheduleTab}
                  className="mt-3 px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold"
                >
                  Manage Schedule →
                </button>
              )}
            </div>
          ) : (
            crossAppts.map((appt, idx) => {
              const isSelectedClinic = appt.organization_id === activeOrgId;
              return (
                <div
                  key={appt.id}
                  onClick={() => setActiveOrgId(appt.organization_id)}
                  className={`min-w-[88%] snap-center rounded-2xl p-4 shadow-md border cursor-pointer transition ${
                    idx === 0
                      ? "bg-gradient-to-br from-[#199A8E] to-[#137A70] text-white border-[#199A8E]"
                      : isSelectedClinic
                        ? "bg-white text-slate-900 border-2 border-[#199A8E]"
                        : "bg-white text-slate-900 border-[#E8F3F1]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        isSelectedClinic
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {isSelectedClinic ? "Active Clinic" : idx === 0 ? "Latest Pass" : "Tap to Switch"}
                    </span>
                    <span className="text-[10px] font-bold uppercase">{appt.status}</span>
                  </div>
                  <div className="text-sm font-bold mt-2">{appt.clinic_name}</div>
                  {appt.doctor_name && (
                    <div className={`text-[11px] font-medium ${idx === 0 ? "text-[#E8F3F1]" : "text-[#199A8E]"}`}>
                      {appt.doctor_name}
                    </div>
                  )}
                  <div className={`text-xs mt-1 ${idx === 0 ? "text-slate-300" : "text-slate-600"}`}>
                    <Calendar className="w-3 h-3 inline mr-1" />
                    {new Date(appt.starts_at).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </div>
                  {appt.reschedule_status === "awaiting_patient_choice" && appt.status !== "cancelled" && (
                    <div className="mt-2 rounded-lg bg-amber-500/20 border border-amber-400/50 px-2.5 py-2 text-[11px] text-amber-100 space-y-1.5">
                      <div className="font-bold text-amber-200">
                        Doctor on leave — pick a new slot or request refund
                      </div>
                      <button
                        type="button"
                        disabled={apptActionBusy}
                        onClick={async (e) => {
                          e.stopPropagation();
                          setApptActionBusy(true);
                          const { ok } = await postAction({
                            action: "request_holiday_refund",
                            appointment_id: appt.id,
                          });
                          if (ok) {
                            setCrossAppts((prev) =>
                              prev.map((a) =>
                                a.id === appt.id ? { ...a, status: "cancelled", reschedule_status: "refund_initiated" } : a
                              )
                            );
                          }
                          setApptActionBusy(false);
                        }}
                        className="px-2 py-1 rounded bg-amber-400 text-slate-950 font-bold text-[10px]"
                      >
                        Request Refund
                      </button>
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {appt.status !== "cancelled" && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveOrgId(appt.organization_id);
                            setRescheduleAppt(appt);
                            setSelectedNewSlot("");
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            idx === 0 ? "bg-[#199A8E] text-white" : "bg-slate-100 text-slate-800"
                          }`}
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          disabled={apptActionBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveOrgId(appt.organization_id);
                            void handleCrossClinicCancel(appt);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            idx === 0
                              ? "bg-white/10 text-rose-200 hover:bg-rose-500/20"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {appt.clinic_slug && (
                      <Link
                        href={`/book/${appt.clinic_slug}`}
                        onClick={(e) => e.stopPropagation()}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          idx === 0
                            ? "bg-white/15 text-white"
                            : "bg-[#E8F3F1] text-[#199A8E]"
                        }`}
                      >
                        Book Again
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Inline Cross-Clinic Reschedule Drawer */}
        {rescheduleAppt && (
          <div className="mt-2 rounded-2xl bg-white border-2 border-[#199A8E] p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-[#101623]">
                  Reschedule · {rescheduleAppt.clinic_name}
                </div>
                <div className="text-[11px] text-slate-500">{rescheduleAppt.doctor_name}</div>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleAppt(null)}
                className="text-xs font-semibold text-slate-500"
              >
                Close
              </button>
            </div>
            <input
              type="date"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="w-full rounded-lg border border-[#E8F3F1] px-3 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              {rescheduleSlots.length === 0 ? (
                <span className="text-[11px] text-slate-500">No free slots found for this date.</span>
              ) : (
                rescheduleSlots.map((slot) => (
                  <button
                    key={slot.starts_at}
                    type="button"
                    onClick={() => setSelectedNewSlot(slot.starts_at)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      selectedNewSlot === slot.starts_at
                        ? "bg-[#199A8E] text-white border-[#199A8E]"
                        : "bg-slate-50 text-slate-700 border-[#E8F3F1]"
                    }`}
                  >
                    {slot.label}
                  </button>
                ))
              )}
            </div>
            <button
              type="button"
              disabled={!selectedNewSlot || apptActionBusy}
              onClick={() => void handleCrossClinicReschedule()}
              className="w-full h-9 rounded-xl bg-[#199A8E] text-white text-xs font-semibold disabled:opacity-50"
            >
              {apptActionBusy ? "Updating CRM..." : "Confirm New Time"}
            </button>
          </div>
        )}
      </div>
      )}

      {/* 3. Medicine Reminders + Offline .ics Alarm + Handwritten Rx Scanner */}
      {showCareMedsHabits && (
      <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <Pill className="w-4 h-4 text-[#199A8E]" /> Medicine Reminders
          </h3>
          <div className="flex items-center gap-1.5">
            <a
              href={`/api/patient/alarm-ics${demoMode ? "?demo=1" : ""}`}
              download="synthycon-care-alarms.ics"
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#199A8E] bg-[#199A8E]/10 px-2 py-1 rounded-lg hover:bg-[#199A8E]/20"
            >
              <CalendarPlus className="w-3 h-3" /> Offline Alarms (.ics)
            </a>
            <label className="cursor-pointer inline-flex items-center gap-1 text-[10px] font-bold text-[#D97706] bg-[#FFFBEB] px-2 py-1 rounded-lg hover:bg-[#FEF3C7]">
              <Camera className="w-3 h-3" /> Scan Rx
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleRxFileSelected(e.target.files?.[0])}
              />
            </label>
            {demoMode && (
              <button
                type="button"
                onClick={() => void handleRxFileSelected(null)}
                className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded-lg"
              >
                Demo Scan
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMedForm((v) => !v)}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#199A8E] bg-[#E8F3F1] px-2 py-1 rounded-lg"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
        </div>

        {scanningRx && (
          <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97706]" /> Decoding prescription &amp; matching Indian formulary...
          </div>
        )}
        {rxScanError && <p className="text-[11px] text-rose-600 font-semibold">{rxScanError}</p>}
        {rxSuccessMsg && (
          <p className="text-[11px] text-[#199A8E] font-semibold bg-[#E8F3F1] px-2.5 py-1.5 rounded-lg">
            {rxSuccessMsg}
          </p>
        )}

        {cropFile && (
          <ClinicalScanCropper
            file={cropFile}
            mode="rx"
            title="Crop & Clean Prescription Photo"
            onCancel={() => setCropFile(null)}
            onReady={({ base64, mimeType, previewUrl }) => {
              setCropFile(null);
              void runVisionRxScan({ base64, mimeType, previewUrl });
            }}
          />
        )}

        {rxConfirmOpen && (
          <RxConfirmSheet
            mode="patient"
            items={scannedRxItems}
            diagnosisContext={scanMeta.diagnosisContext}
            advice={scanMeta.advice}
            previewUrl={scanPreviewUrl}
            providerUsed={scanMeta.providerUsed}
            escalatedToPro={scanMeta.escalatedToPro}
            saving={confirmingRx}
            error={rxConfirmError}
            onCancel={() => setRxConfirmOpen(false)}
            onConfirm={(confirmedItems) => void handleConfirmScannedMedicines(confirmedItems)}
          />
        )}

        {latestPrescriptionMedicines.length > 0 && reminders.length === 0 && (
          <button
            type="button"
            onClick={() => {
              const first = latestPrescriptionMedicines[0];
              void handleAddReminder(first.medicine_name, first.dosage || "As prescribed");
            }}
            className="w-full text-left rounded-xl bg-[#E8F3F1] border border-[#199A8E]/25 p-2.5 text-[11px] font-semibold text-emerald-800 flex items-center justify-between"
          >
            <span>1-Tap Import from Rx: {latestPrescriptionMedicines[0].medicine_name}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}

        {showMedForm && (
          <div className="flex gap-2">
            <input
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              placeholder="Medicine name"
              className="flex-1 rounded-lg border border-[#E8F3F1] px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => medName.trim() && void handleAddReminder(medName, medDosage)}
              className="px-3 rounded-lg bg-[#199A8E] text-white text-xs font-bold"
            >
              Save
            </button>
          </div>
        )}

        {reminders.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            No active pill reminders yet. Add a medicine or import from your prescription.
          </p>
        ) : (
          <div className="space-y-2">
            {reminders.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 border border-slate-100"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{r.medicine_name}</div>
                  <div className="text-[10px] text-slate-500">
                    <Bell className="w-2.5 h-2.5 inline mr-1" />
                    {(r.schedule_times || []).join(" & ")} · {r.dosage}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={r.active}
                  onChange={(e) => void handleToggleReminder(r.id, e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* 4. Emergency & Medical Search Engine (Google-backed) */}
      {showCareAiClinics && (
      <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <Hospital className="w-4 h-4 text-rose-600" /> Emergency &amp; Medical Finder
          </h3>
          <a
            href="tel:108"
            className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full hover:bg-rose-100"
          >
            <PhoneCall className="w-2.5 h-2.5" /> Call 108
          </a>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!locatorQuery.trim()) return;
            setEmergencyPopupQuery(`${locatorQuery.trim()} near ${pinCode || "India"}`);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={locatorQuery}
              onChange={(e) => setLocatorQuery(e.target.value)}
              placeholder="Search hospital, ambulance, blood bank..."
              className="w-full rounded-xl border border-[#E8F3F1] pl-8 pr-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
          >
            Find
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "Hospitals", q: "hospital" },
            { label: "Ambulance", q: "ambulance service" },
            { label: "Blood Banks", q: "blood bank" },
            { label: "24x7 Pharmacy", q: "24 hour pharmacy" },
            { label: "Lab / Diagnostics", q: "diagnostic lab" },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => setEmergencyPopupQuery(`${chip.q} near ${pinCode || "India"}`)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-700"
            >
              {chip.label === "Ambulance" && <Ambulance className="w-2.5 h-2.5 text-rose-600" />}
              {chip.label}
            </button>
          ))}
        </div>

        {/* Emergency & Medical Finder Pop-Up Modal */}
        {emergencyPopupQuery && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-[#E8F3F1] overflow-hidden">
              <div className="bg-rose-600 text-white px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Hospital className="w-4 h-4" />
                  <span className="text-xs font-semibold truncate max-w-[230px]">
                    {emergencyPopupQuery}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEmergencyPopupQuery(null)}
                  className="text-white/80 hover:text-white text-sm font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="h-72 bg-slate-100">
                <iframe
                  title="Emergency Medical Map"
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(emergencyPopupQuery)}&output=embed`}
                  className="w-full h-full border-0"
                  loading="lazy"
                />
              </div>
              <div className="p-3.5 flex items-center gap-2 bg-white">
                <a
                  href="tel:108"
                  style={{ color: "#ffffff" }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-xl bg-rose-600 !text-white text-xs font-semibold"
                >
                  <PhoneCall className="w-3.5 h-3.5" /> Call 108
                </a>
                <a
                  href={`https://www.google.com/maps/search/${encodeURIComponent(emergencyPopupQuery)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#ffffff" }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-[#199A8E] !text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Full Google Maps
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* 5. Personal AI Voice Call Coach + Early Wake-Up Alarm & Habit Tracker */}
      {showCareMedsHabits && (
        <AiVoiceRemindersPanel defaultName={defaultName} />
      )}
      {showCareMedsHabits && (
      <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <AlarmClock className="w-4 h-4 text-[#D97706]" /> Early Alarm &amp; Habits
            </h3>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-full">
              <Flame className="w-2.5 h-2.5" /> {streakCount}d
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#E8F3F1] text-[#199A8E] border border-[#199A8E]/25 px-2 py-0.5 rounded-full">
              {habitScore}% Score
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={alarmTime}
              onChange={(e) => {
                const val = e.target.value;
                setAlarmTime(val);
                void syncHabitState({ alarm_time: val });
              }}
              className="rounded-lg border border-[#E8F3F1] px-2 py-0.5 text-[11px] font-mono text-slate-800"
            />
            <input
              type="checkbox"
              checked={alarmEnabled}
              onChange={(e) => {
                const checked = e.target.checked;
                setAlarmEnabled(checked);
                void syncHabitState({ alarm_enabled: checked });
              }}
              aria-label="Enable early wake-up alarm"
              className="h-4 w-4 accent-[#199A8E]"
            />
          </div>
        </div>

        {/* Hydration Quick Counter + Rest Day Toggle */}
        <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-2.5 flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#0369A1]">
              <span className="inline-flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5" /> Hydration: {waterGlasses} / 8 glasses
              </span>
              <span>{Math.min(100, Math.round((waterGlasses / 8) * 100))}%</span>
            </div>
            <div className="w-full h-1.5 bg-white rounded-full overflow-hidden mt-1.5">
              <div
                className="h-full bg-[#199A8E] transition-all"
                style={{ width: `${Math.min(100, Math.round((waterGlasses / 8) * 100))}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = Math.min(12, waterGlasses + 1);
              setWaterGlasses(next);
              void syncHabitState({ water_glasses: next });
            }}
            className="px-2.5 py-1 rounded-lg bg-[#199A8E] text-white text-[10px] font-bold shrink-0"
          >
            +1 Glass
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-100 px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-slate-600">Mission:</span>
            <select
              value={missionType}
              onChange={(e) => {
                const val = e.target.value as "math" | "water" | "medicine";
                setMissionType(val);
                void syncHabitState({ mission_type: val });
              }}
              className="rounded-md border border-[#E8F3F1] bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800"
            >
              <option value="math">Math Puzzle</option>
              <option value="water">Drink Water</option>
              <option value="medicine">Morning Meds</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !isRestDay;
                setIsRestDay(next);
                void syncHabitState({ is_rest_day: next });
              }}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                isRestDay
                  ? "bg-amber-100 border-amber-300 text-amber-900"
                  : "bg-white border-[#E8F3F1] text-slate-600"
              }`}
            >
              {isRestDay ? "Rest Day ✓" : "Rest Day"}
            </button>
            <button
              type="button"
              onClick={openWakeUpMission}
              className="px-2.5 py-1 rounded-lg bg-[#199A8E] hover:bg-[#148278] text-white text-[10px] font-bold"
            >
              {missionCompletedToday ? "Mission Done ✓" : "Start Mission"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {habits.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => {
                const updated = habits.map((item) =>
                  item.id === h.id ? { ...item, done: !item.done } : item
                );
                setHabits(updated);
                void syncHabitState({
                  completed_habits: updated.filter((item) => item.done).map((item) => item.id),
                });
              }}
              className={`rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold border flex items-center justify-between transition ${
                h.done
                  ? "bg-[#E8F3F1] border-[#199A8E]/25 text-emerald-800"
                  : "bg-slate-50 border-[#E8F3F1] text-slate-600"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                {h.id === "water" && <Droplets className="w-3 h-3 text-[#199A8E] shrink-0" />}
                {h.label}
              </span>
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  h.done ? "bg-[#199A8E] text-white" : "border border-slate-300"
                }`}
              >
                {h.done && <Check className="w-2.5 h-2.5" />}
              </span>
            </button>
          ))}
        </div>

        {/* 7-Day Compact Habit Matrix */}
        {habitHistory7d.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Last 7 Days Matrix
            </div>
            <div className="space-y-1">
              {habits.map((h) => (
                <div key={`m-${h.id}`} className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-600 font-medium w-28 truncate">{h.label}</span>
                  <div className="flex items-center gap-1.5">
                    {habitHistory7d.slice(0, 7).reverse().map((day) => {
                      const done = day.completed_habits.includes(h.id);
                      return (
                        <span
                          key={`${h.id}-${day.log_date}`}
                          title={day.log_date}
                          className={`w-3.5 h-3.5 rounded-sm ${
                            day.is_rest_day
                              ? "bg-amber-300"
                              : done
                                ? "bg-[#199A8E]"
                                : "bg-slate-200"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="text-[10px] text-slate-500 flex items-center justify-between">
          <span>
            {habits.filter((h) => h.done).length}/{habits.length} daily habits completed
          </span>
          <span>{alarmEnabled ? `Wake-up set for ${alarmTime}` : "Alarm paused"}</span>
        </div>

        {missionOpen && (
          <div className="rounded-xl border-2 border-[#D97706] bg-[#FFFBEB]/70 p-3 space-y-2">
            <div className="text-xs font-bold text-[#101623]">
              Wake-Up Mission ({missionType === "math" ? "Solve to Stop Alarm" : "Confirm Habit"})
            </div>
            {missionType === "math" ? (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#101623] font-mono">
                  {mathNums[0]} + {mathNums[1]} =
                </span>
                <input
                  type="number"
                  value={mathInput}
                  onChange={(e) => setMathInput(e.target.value)}
                  placeholder="?"
                  className="w-20 rounded-lg border border-orange-300 bg-white px-2.5 py-1 text-xs font-bold"
                />
              </div>
            ) : (
              <p className="text-[11px] text-slate-700">
                {missionType === "water"
                  ? "Have you drunk 1 glass of morning water?"
                  : "Have you taken your scheduled morning medicine?"}
              </p>
            )}
            {missionError && <p className="text-[11px] font-semibold text-rose-600">{missionError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void completeWakeUpMission()}
                className="px-3 py-1.5 rounded-lg bg-[#199A8E] text-white text-xs font-bold"
              >
                Complete &amp; Log Streak
              </button>
              <button
                type="button"
                onClick={() => setMissionOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[#E8F3F1] bg-white text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* 5b. Quick Vitals Log (BP, Blood Sugar, Weight) */}
      {(showCareVitals || showCareMedsHabits) && (
      <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <HeartPulse className="w-4 h-4 text-rose-600" /> Quick Vitals Log
          </h3>
          <span className="text-[10px] text-slate-500">Share at next OPD visit</span>
        </div>
        <form onSubmit={handleAddVitals} className="grid grid-cols-4 gap-1.5">
          <input
            value={bpInput}
            onChange={(e) => setBpInput(e.target.value)}
            placeholder="BP 120/80"
            className="rounded-lg border border-[#E8F3F1] px-2 py-1.5 text-[11px]"
          />
          <input
            type="number"
            value={sugarInput}
            onChange={(e) => setSugarInput(e.target.value)}
            placeholder="Sugar"
            className="rounded-lg border border-[#E8F3F1] px-2 py-1.5 text-[11px]"
          />
          <input
            type="number"
            step="0.1"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder="Kg"
            className="rounded-lg border border-[#E8F3F1] px-2 py-1.5 text-[11px]"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#199A8E] text-white text-[11px] font-bold"
          >
            Log
          </button>
        </form>
        {vitalsLogs.length > 0 && (
          <div className="space-y-1">
            {vitalsLogs.slice(0, 3).map((v) => (
              <div
                key={v.id}
                className="rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5 flex items-center justify-between text-[11px]"
              >
                <span className="font-semibold text-slate-800">
                  {v.bp_systolic ? `BP ${v.bp_systolic}/${v.bp_diastolic ?? "-"}` : ""}
                  {v.blood_sugar_mg_dl ? ` · Sugar ${v.blood_sugar_mg_dl} mg/dL` : ""}
                  {v.weight_kg ? ` · ${v.weight_kg} kg` : ""}
                </span>
                <span className="text-[10px] text-slate-400">
                  {new Date(v.recorded_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* 6. MedGemma Health Search & Local Health Radar */}
      {showCareAiClinics && (
      <>
      <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#199A8E]" /> MedGemma Health Guide
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full">
            <Wind className="w-3 h-3" />{" "}
            {localAqi?.us_aqi != null
              ? `AQI ${localAqi.us_aqi} (${localAqi.label})`
              : pinCode
                ? `PIN ${pinCode} · Seasonal Watch`
                : "AQI & Viral Alert"}
          </span>
        </div>

        <form onSubmit={handleMedGemmaSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={medQuery}
              onChange={(e) => setMedQuery(e.target.value)}
              placeholder="Ask about fever, AQI precautions, diet..."
              className="w-full rounded-xl border border-[#E8F3F1] pl-8 pr-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={searchingMed}
            className="px-3.5 rounded-xl bg-[#199A8E] text-white text-xs font-bold"
          >
            {searchingMed ? "..." : "Ask"}
          </button>
        </form>

        {medAnswer && (
          <div className="rounded-xl bg-slate-50 border border-[#E8F3F1] p-3 space-y-2">
            <p className="text-xs text-slate-700 leading-relaxed line-clamp-2">{medAnswer.answer}</p>
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <button
                type="button"
                onClick={() => setMedModalOpen(true)}
                className="font-bold text-[#199A8E] hover:underline"
              >
                Open Pop-Up Answer →
              </button>
              {clinicSlug && (
                <Link href={`/book/${clinicSlug}`} className="font-bold text-[#199A8E]">
                  Book Doctor →
                </Link>
              )}
            </div>
          </div>
        )}

        {/* MedGemma AI Result Pop-Up Modal */}
        {medModalOpen && medAnswer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-[#E8F3F1] overflow-hidden">
              <div className="bg-gradient-to-r from-[#199A8E] to-[#137A70] text-white px-4 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#E8F3F1]" />
                  <span className="text-xs font-semibold">MedGemma AI Health Guide</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMedModalOpen(false)}
                  className="text-white/80 hover:text-white text-sm font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800">
                  &ldquo;{medQuery}&rdquo;
                </div>
                {localAqi?.us_aqi != null && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold">
                    <Wind className="w-3 h-3" /> Local AQI: {localAqi.us_aqi} ({localAqi.label})
                  </div>
                )}
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {medAnswer.answer}
                </p>
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[10px] text-amber-900">
                  {medAnswer.disclaimer}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMedModalOpen(false)}
                    className="flex-1 h-9 rounded-xl border border-[#E8F3F1] text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  {clinicSlug && (
                    <Link
                      href={`/book/${clinicSlug}`}
                      style={{ color: "#ffffff" }}
                      className="flex-1 h-9 rounded-xl bg-[#199A8E] !text-white text-xs font-semibold inline-flex items-center justify-center"
                    >
                      Book Doctor →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 7. Cross-Clinic Synthycon Doctor Discovery & Offline Visits */}
      <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#199A8E]" /> Find Synthycon Doctors
          </h3>
          <div className="flex items-center gap-2.5">
            {hideBookingsCarousel && (
              <button
                type="button"
                onClick={() => setShowManualForm((v) => !v)}
                className="text-[11px] font-bold text-[#D97706] hover:underline"
              >
                + Log Local Visit
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDiscoverClinics()}
              className="text-[11px] font-bold text-[#199A8E] hover:underline"
            >
              {searchingClinics ? "Loading..." : "Show All"}
            </button>
          </div>
        </div>
        {hideBookingsCarousel && showManualForm && (
          <form
            onSubmit={handleAddManualAppointment}
            className="rounded-xl bg-[#FBFBFB] border border-[#D97706]/30 p-3 space-y-2"
          >
            <div className="text-xs font-bold text-[#101623]">Add Local / Offline Appointment</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={manualClinic}
                onChange={(e) => setManualClinic(e.target.value)}
                placeholder="Clinic / Hospital Name *"
                required
                className="col-span-2 rounded-lg border border-[#E8F3F1] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                value={manualDoctor}
                onChange={(e) => setManualDoctor(e.target.value)}
                placeholder="Doctor Name *"
                required
                className="rounded-lg border border-[#E8F3F1] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="datetime-local"
                value={manualDateTime}
                onChange={(e) => setManualDateTime(e.target.value)}
                required
                className="rounded-lg border border-[#E8F3F1] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#199A8E] text-white text-xs font-bold">
                Save Visit
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <form onSubmit={handleDiscoverClinics} className="flex gap-2">
          <input
            value={clinicQuery}
            onChange={(e) => setClinicQuery(e.target.value)}
            placeholder={`Search clinic or specialty${pinCode ? ` near ${pinCode}` : ""}...`}
            className="flex-1 rounded-xl border border-[#E8F3F1] px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="px-3 rounded-xl bg-[#199A8E] text-white text-xs font-bold"
          >
            Search
          </button>
        </form>

        {discoveredClinics.length > 0 && (
          <div className="space-y-2">
            {discoveredClinics.map((c) => (
              <div
                key={c.id}
                className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{c.name}</div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {c.doctors.length > 0 ? c.doctors.slice(0, 3).join(", ") : "OPD & Teleconsultation"}
                  </div>
                </div>
                {c.slug && (
                  <Link
                    href={`/book/${c.slug}`}
                    className="px-2.5 py-1 rounded-lg bg-[#199A8E] text-white text-[10px] font-bold shrink-0"
                  >
                    Book →
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pop-Up Alert for Highlighted Clinic Camp / Package / New Doctor Broadcast */}
      {popupBroadcast && (
        <div className="rounded-2xl border-2 border-[#D97706] bg-gradient-to-r from-orange-50 via-white to-amber-50 p-3.5 shadow-md space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#B45309]">
                <Bell className="w-3 h-3" /> Clinic Announcement
              </span>
              <h4 className="text-xs font-bold text-[#101623] mt-0.5">{popupBroadcast.title}</h4>
              <p className="text-[11px] text-slate-600 mt-0.5">{popupBroadcast.description}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissBroadcastPopup(popupBroadcast.id)}
              className="px-2 py-0.5 rounded-md border border-[#E8F3F1] bg-white text-[11px] font-bold text-slate-500 hover:text-slate-900 shrink-0"
              aria-label="Quick close announcement"
            >
              ✕
            </button>
          </div>
          {(popupBroadcast.external_link || popupBroadcast.file_url) && (
            <a
              href={popupBroadcast.external_link || popupBroadcast.file_url || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D97706] hover:underline"
            >
              View Details <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* 8. Clinic Broadcasts, Social Posts & Downloads (Strictly Scoped to Active Clinic Card) */}
      {(() => {
        const activeClinicName =
          crossAppts.find((a) => a.organization_id === activeOrgId)?.clinic_name || "Active Clinic";
        const scopedResources = resources.filter(
          (res) => !activeOrgId || !res.organization_id || res.organization_id === activeOrgId
        );
        if (scopedResources.length === 0) return null;

        function detectSocial(url?: string | null) {
          const u = (url || "").toLowerCase();
          if (u.includes("youtube.com") || u.includes("youtu.be")) {
            return { label: "YouTube", badge: "bg-rose-600 text-white" };
          }
          if (u.includes("instagram.com")) {
            return { label: "Instagram", badge: "bg-gradient-to-r from-pink-500 to-amber-500 text-white" };
          }
          if (u.includes("facebook.com") || u.includes("fb.watch")) {
            return { label: "Facebook", badge: "bg-blue-600 text-white" };
          }
          return null;
        }

        return (
          <div className="bg-white rounded-2xl p-4 border border-[#E8F3F1] shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#D97706]" /> Broadcasts &amp; Downloads
                <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-semibold">
                  {scopedResources.length}
                </span>
              </h3>
              <span className="text-[10px] font-semibold text-[#199A8E] truncate max-w-[140px]">
                {activeClinicName}
              </span>
            </div>
            {scopedResources.map((res) => {
              const targetUrl = res.external_link || res.file_url || "#";
              const social = detectSocial(res.external_link);
              return (
                <a
                  key={res.id}
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 p-2.5 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {social && (
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${social.badge}`}>
                          {social.label}
                        </span>
                      )}
                      {res.category && res.category !== "general" && res.category !== "social" && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-semibold uppercase">
                          {res.category.replace("_", " ")}
                        </span>
                      )}
                      <span className="text-xs font-bold text-slate-900 truncate">{res.title}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{res.description}</div>
                  </div>
                  <span className="p-1.5 rounded-lg bg-white border border-[#E8F3F1] text-[#199A8E] shrink-0">
                    {res.file_url && !social ? <Download className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                  </span>
                </a>
              );
            })}
          </div>
        );
      })()}

      {/* 9. Clinic Pharmacy & Health Essentials Store */}
      </>
      )}
      {showPerksAndStore && (
      <>
      <div className="bg-gradient-to-r from-[#199A8E] to-[#137A70] text-white rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8F3F1]">
            <ShoppingBag className="w-4 h-4" /> Clinic Pharmacy &amp; Essentials
          </span>
          {clinicSlug && (
            <Link
              href={`/${clinicSlug}/store`}
              className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#199A8E] text-white font-bold"
            >
              Open Store →
            </Link>
          )}
        </div>
        {storeProducts.length > 0 ? (
          <div className="grid grid-cols-3 gap-2">
            {storeProducts.slice(0, 3).map((item) => (
              <Link
                key={item.id}
                href={`/${item.clinic_slug || clinicSlug || "demo-clinic"}/store`}
                className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 p-2.5 flex flex-col justify-between"
              >
                <div className="text-[11px] font-semibold text-white leading-snug line-clamp-2">
                  {item.title}
                </div>
                <div className="text-xs font-semibold text-[#A7F3D0] mt-1.5">
                  ₹{item.price_inr}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-300">
            Order clinic-recommended refills, BP monitors, and seasonal wellness essentials directly
            from your Care Pass.
          </p>
        )}
      </div>

      {/* 10. Task Completion & Exclusive Non-Shareable Pass Gate */}
      <div className="bg-white rounded-2xl border border-[#E8F3F1] p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                shareWallet?.is_unlocked
                  ? "bg-emerald-100 text-[#199A8E]"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              {shareWallet?.is_unlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </span>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Exclusive Care Pass · Share Gate
              </div>
              <div className="text-[10px] text-slate-500">
                Complete weekly tasks to unlock 2 limited family/friend invites ({shareWallet?.week_key || "This Week"})
              </div>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
              shareWallet?.is_unlocked
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {shareWallet?.is_unlocked
              ? `Unlocked · ${shareWallet.invites_remaining}/${shareWallet.max_uses} Left`
              : "Locked"}
          </span>
        </div>

        {/* Weekly Task Progress */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
              <span>Clinic Referrals</span>
              <span className="text-[#199A8E]">
                {Math.min(5, shareWallet?.clinic_referrals_done ?? 0)}/5
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#199A8E] rounded-full transition-all"
                style={{
                  width: `${Math.min(100, ((shareWallet?.clinic_referrals_done ?? 0) / 5) * 100)}%`,
                }}
              />
            </div>
            <button
              type="button"
              disabled={loggingReferral}
              onClick={() => void handleLogReferral()}
              className="w-full py-1 rounded-lg bg-white border border-[#E8F3F1] hover:border-[#199A8E] text-[10px] font-bold text-slate-700 transition"
            >
              {loggingReferral ? "Saving..." : "+1 Log Referral"}
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
              <span>6 AM Missions</span>
              <span className="text-[#D97706]">
                {Math.min(5, shareWallet?.weekly_missions_done ?? 0)}/5
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#199A8E] rounded-full transition-all"
                style={{
                  width: `${Math.min(100, ((shareWallet?.weekly_missions_done ?? 0) / 5) * 100)}%`,
                }}
              />
            </div>
            <div className="text-[9px] text-slate-500">Wake-up &amp; morning walk</div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
              <span>Habit Score</span>
              <span className="text-[#199A8E]">{shareWallet?.habit_score ?? habitScore}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#199A8E] rounded-full transition-all"
                style={{ width: `${Math.min(100, shareWallet?.habit_score ?? habitScore)}%` }}
              />
            </div>
            <div className="text-[9px] text-slate-500">Target: 75%+ weekly</div>
          </div>
        </div>

        {/* Unlock / Share Action Box */}
        {shareWallet?.is_unlocked && shareWallet.invite_code ? (
          <div className="rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-[#199A8E]/25 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#199A8E]">
                  Your Weekly Exclusive Invite Code
                </div>
                <div className="text-sm font-semibold font-mono text-slate-900 tracking-wide">
                  {shareWallet.invite_code}
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-white border border-[#199A8E]/25 text-[10px] font-bold text-emerald-800">
                {shareWallet.invites_remaining} of {shareWallet.max_uses} uses left
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyShareLink(shareWallet.invite_code!)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2 px-3 transition"
              >
                {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {shareCopied ? "Invite Link Copied!" : "Copy Invite Link"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `I unlocked an exclusive Synthycon Care Pass invite for you! Join with my limited code ${shareWallet.invite_code}: ${
                    typeof window !== "undefined" ? window.location.origin : "https://synthycon.com"
                  }/patient?invite=${shareWallet.invite_code}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold py-2 px-3 transition"
              >
                <Share2 className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>
            <p className="text-[10px] text-emerald-800">
              Complete next week&apos;s healthy habit or referral milestone to unlock 2 fresh invites next week.
            </p>
          </div>
        ) : shareWallet?.task_eligible ? (
          <button
            type="button"
            disabled={unlockingShare}
            onClick={() => void handleUnlockSharePass()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#199A8E] to-[#52D1C6] hover:opacity-95 text-white text-xs font-semibold py-2.5 px-4 shadow-sm transition"
          >
            {unlockingShare ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Unlock className="w-4 h-4" />
            )}
            Milestone Reached! Unlock 2 Share Invites Now
          </button>
        ) : (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-3 flex items-center gap-2.5 text-[11px] text-slate-600">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Pass sharing is locked by default. Complete <strong>5 clinic referrals</strong>,{" "}
              <strong>5 morning 6 AM missions</strong>, or reach <strong>75%+ Habit Score</strong> to unlock 2 invites.
            </span>
          </div>
        )}
      </div>

      {/* 11. Synthycon OEM Curated Wellness & Supplement Picks */}
      {oemOffers.length > 0 && (
        <div className="bg-gradient-to-br from-[#199A8E] via-[#178E83] to-[#137A70] text-white rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D97706]" />
              <div>
                <div className="text-xs font-semibold text-white">
                  Synthycon OEM Wellness &amp; Supplement Picks
                </div>
                <div className="text-[10px] text-slate-300">
                  Curated supplements, nutrition &amp; preventive partner offers
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[9px] font-bold uppercase tracking-wider text-[#E8F3F1]">
              Sponsored
            </span>
          </div>

          {consent.personalized_wellness_offers ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {oemOffers.map((offer) => (
                <a
                  key={offer.id}
                  href={offer.affiliate_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 p-3 flex flex-col justify-between gap-2 transition"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7]/25 text-[#FDE68A] text-[9px] font-bold uppercase">
                        {offer.badge_text || offer.category}
                      </span>
                      <ExternalLink className="w-3 h-3 text-slate-300 shrink-0" />
                    </div>
                    <div className="text-xs font-bold text-white leading-snug">{offer.title}</div>
                    <p className="text-[10px] text-slate-300 leading-relaxed line-clamp-2">
                      {offer.subtitle}
                    </p>
                  </div>
                  <div className="text-[11px] font-semibold text-[#A7F3D0]">
                    {offer.cta_label || "Explore Offer"} →
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-white/10 border border-white/10 p-3 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-200">
                Enable &ldquo;Allow wellness &amp; daily essential offers&rdquo; below to view curated Synthycon supplement &amp; wellness partner links.
              </span>
              <button
                type="button"
                onClick={() =>
                  void handleSaveConsent({ ...consent, personalized_wellness_offers: true })
                }
                className="shrink-0 px-3 py-1.5 rounded-lg bg-[#199A8E] hover:bg-[#148278] text-white text-[10px] font-semibold transition"
              >
                Enable Picks
              </button>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-2xl p-3.5 border border-[#E8F3F1] space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Cookie className="w-3.5 h-3.5 text-[#D97706]" /> Privacy &amp; Offer Preferences (DPDP)
        </div>
        <label className="flex items-center justify-between text-[11px] text-slate-600">
          <span>Allow wellness &amp; daily essential offers</span>
          <input
            type="checkbox"
            checked={consent.personalized_wellness_offers}
            onChange={(e) =>
              void handleSaveConsent({ ...consent, personalized_wellness_offers: e.target.checked })
            }
            className="accent-emerald-600"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-slate-600">
          <span>Allow analytics cookies</span>
          <input
            type="checkbox"
            checked={consent.analytics_cookies}
            onChange={(e) =>
              void handleSaveConsent({ ...consent, analytics_cookies: e.target.checked })
            }
            className="accent-emerald-600"
          />
        </label>
      </div>
      </>
      )}
    </div>
  );
}
