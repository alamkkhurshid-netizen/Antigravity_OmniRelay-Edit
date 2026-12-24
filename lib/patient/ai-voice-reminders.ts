export type AiReminderCategory = "wakeup" | "workout" | "medicine" | "work_focus" | "custom";
export type AiReminderTone = "high_energy_coach" | "calm_caregiver" | "crisp_assistant";
export type Call2Mode = "always_confirm" | "retry_if_unconfirmed";

export interface AiVoiceTemplate {
  id: string;
  label: string;
  category: AiReminderCategory;
  defaultTone: AiReminderTone;
  defaultTime: string;
  defaultDelayMin: number;
  call2Mode: Call2Mode;
  scriptTemplate: string;
}

export interface WalletRechargePack {
  id: "starter_99" | "habit_249" | "power_499";
  name: string;
  badge: string | null;
  baseAmountInr: number;
  baseAmountPaise: number;
  ratePerMinPaise: number;
  ratePer30sPaise: number;
  estimatedMinutes: number;
  highlights: string[];
}

export const PATIENT_VOICE_PACKS: WalletRechargePack[] = [
  {
    id: "starter_99",
    name: "Starter Try Pack",
    badge: null,
    baseAmountInr: 99,
    baseAmountPaise: 9900,
    ratePerMinPaise: 399,
    ratePer30sPaise: 200,
    estimatedMinutes: 25,
    highlights: ["₹3.99/min (₹2.00 / 30s pulse)", "~25 mins talktime", "₹0 charge on unanswered calls"],
  },
  {
    id: "habit_249",
    name: "Daily Habit Pack",
    badge: "Most Popular",
    baseAmountInr: 249,
    baseAmountPaise: 24900,
    ratePerMinPaise: 332,
    ratePer30sPaise: 166,
    estimatedMinutes: 75,
    highlights: ["₹3.32/min (₹1.66 / 30s pulse)", "~75 mins talktime (2 mos daily 30s)", "Priority morning queue"],
  },
  {
    id: "power_499",
    name: "Power 2-Call Pack",
    badge: "Best Value",
    baseAmountInr: 499,
    baseAmountPaise: 49900,
    ratePerMinPaise: 285,
    ratePer30sPaise: 143,
    estimatedMinutes: 175,
    highlights: ["₹2.85/min (₹1.43 / 30s pulse)", "~175 mins talktime", "Lowest per-minute rate unlocked"],
  },
];

export const AI_VOICE_REMINDER_TEMPLATES: AiVoiceTemplate[] = [
  {
    id: "wakeup_beast",
    label: "5 AM Beast Mode Wake-Up",
    category: "wakeup",
    defaultTone: "high_energy_coach",
    defaultTime: "05:00",
    defaultDelayMin: 15,
    call2Mode: "always_confirm",
    scriptTemplate:
      "Hey {{name}}, it is time to wake up! Drop the blanket right now — champions win the morning before the world wakes up. Stand up, drink a glass of water, and hit the day at full speed!",
  },
  {
    id: "workout_push",
    label: "Morning Workout & Gym Push",
    category: "workout",
    defaultTone: "high_energy_coach",
    defaultTime: "05:30",
    defaultDelayMin: 15,
    call2Mode: "always_confirm",
    scriptTemplate:
      "Hey {{name}}, lace up your shoes — no excuses today! Your future energy starts with the next 30 minutes of movement. Get out there and crush your workout!",
  },
  {
    id: "medicine_shield",
    label: "Precision Medicine Dose",
    category: "medicine",
    defaultTone: "calm_caregiver",
    defaultTime: "08:00",
    defaultDelayMin: 20,
    call2Mode: "retry_if_unconfirmed",
    scriptTemplate:
      "Hello {{name}}, this is your Synthycon Care reminder for your scheduled medicine dose. Please take your prescribed dose with water right now and stay on track.",
  },
  {
    id: "deep_work_sprint",
    label: "Work / Priority Task Deadline",
    category: "work_focus",
    defaultTone: "crisp_assistant",
    defaultTime: "09:00",
    defaultDelayMin: 30,
    call2Mode: "always_confirm",
    scriptTemplate:
      "Hi {{name}}, your priority focus sprint starts now. Close distractions and knock out your #1 task before checking any messages.",
  },
];

export const AI_VOICE_TONE_LABELS: Record<AiReminderTone, { title: string; subtitle: string }> = {
  high_energy_coach: {
    title: "High-Energy Motivational Coach",
    subtitle: "Punchy, pumped-up morning drive tone",
  },
  calm_caregiver: {
    title: "Warm Caregiver",
    subtitle: "Reassuring voice ideal for meds & elders",
  },
  crisp_assistant: {
    title: "Crisp Executive Coach",
    subtitle: "Direct, focused deadline accountability",
  },
};

export function getWalletPackById(packId?: string | null): WalletRechargePack | null {
  return PATIENT_VOICE_PACKS.find((p) => p.id === packId) ?? null;
}

export function calculate30SecPulseBilling(
  durationSeconds: number,
  ratePerMinPaise: number,
  answered = true
): { pulses: number; pulseRatePaise: number; totalPaise: number } {
  if (!answered || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return { pulses: 0, pulseRatePaise: Math.ceil(ratePerMinPaise / 2), totalPaise: 0 };
  }
  const pulses = Math.max(1, Math.ceil(durationSeconds / 30));
  const pulseRatePaise = Math.max(1, Math.ceil(ratePerMinPaise / 2));
  return {
    pulses,
    pulseRatePaise,
    totalPaise: pulses * pulseRatePaise,
  };
}

export function buildPersonalAiReminderScript(params: {
  callerName: string;
  customScript: string;
  title: string;
  category: AiReminderCategory;
  tone: AiReminderTone;
  callStage: 1 | 2;
  delayMinutes?: number;
}): string {
  const cleanName = params.callerName.trim() || "Champion";
  const renderedBase = params.customScript.replace(/\{\{\s*name\s*\}\}/gi, cleanName).trim();

  if (params.callStage === 2) {
    const mins = params.delayMinutes ?? 15;
    if (params.tone === "high_energy_coach") {
      return `Hey ${cleanName}, ${mins}-minute accountability check! Did you start "${params.title}" yet? Say YES or press 1 right now to lock in today's winning streak!`;
    }
    if (params.tone === "calm_caregiver") {
      return `Hello ${cleanName}, just checking back after ${mins} minutes — have you completed "${params.title}"? Press 1 or say done so I can record it in your Care Pass.`;
    }
    return `Hi ${cleanName}, ${mins}-minute confirmation check for "${params.title}". Press 1 to confirm completion or 2 if you need a follow-up.`;
  }

  return `${renderedBase} Say I am on it or press 1 to confirm, press 2 to snooze, or press 9 to pause tomorrow.`;
}
