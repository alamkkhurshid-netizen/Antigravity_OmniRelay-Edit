export type QuickMedicinePreset = {
  displayName: string;
  genericName: string | null;
  doseFormName: string | null;
  supplierName: string | null;
  defaultDosage?: string;
  defaultFrequency?: string;
  defaultDuration?: string;
  defaultInstructions?: string;
};

export type RecentMedicineMemory = {
  medicineName: string;
  genericName: string | null;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  usedCount: number;
  lastUsedAt: number;
};

export const INDIAN_FREQUENCY_CHIPS = [
  "1-0-1",
  "1-0-0",
  "0-0-1",
  "1-1-1",
  "SOS",
] as const;

export const INDIAN_TIMING_CHIPS = [
  "After food",
  "Before food",
  "At bedtime",
  "Empty stomach",
  "With warm water",
] as const;

export const INDIAN_DURATION_CHIPS = [
  "3 days",
  "5 days",
  "7 days",
  "10 days",
  "14 days",
  "30 days",
] as const;

export function expandIndianDose(freq: string | null | undefined): string {
  const key = (freq || "").trim().toUpperCase();
  const map: Record<string, string> = {
    "1-0-1": "1-0-1 (Morning & Night)",
    "1-1-1": "1-1-1 (Morning, Afternoon & Night)",
    "1-0-0": "1-0-0 (Morning Only)",
    "0-0-1": "0-0-1 (Night Only)",
    "0-1-0": "0-1-0 (Afternoon Only)",
    "0-1-1": "0-1-1 (Afternoon & Night)",
    "1-1-0": "1-1-0 (Morning & Afternoon)",
    "1-1-1-1": "1-1-1-1 (Every 6 Hours)",
    OD: "OD (Once Daily)",
    BD: "BD (Twice Daily)",
    TDS: "TDS (Three Times Daily)",
    QID: "QID (Four Times Daily)",
    HS: "HS (At Bedtime)",
    SOS: "SOS (As Needed)",
    STAT: "STAT (Immediately Once)",
  };
  return map[key] || (freq || "—");
}

export function defaultReminderTimesForFrequency(freq: string): string {
  const key = (freq || "").trim().toUpperCase();
  if (key === "1-0-1" || key === "BD") return "09:00, 21:00";
  if (key === "1-1-1" || key === "TDS") return "09:00, 14:00, 21:00";
  if (key === "1-0-0" || key === "OD") return "09:00";
  if (key === "0-0-1" || key === "HS") return "21:00";
  if (key === "0-1-0") return "14:00";
  if (key === "1-1-1-1" || key === "QID") return "08:00, 12:00, 16:00, 21:00";
  return "09:00, 21:00";
}

export function parseDurationDays(duration: string): number {
  const m = String(duration || "").match(/(\d+)/);
  if (!m) return 5;
  const n = Number(m[1]);
  if (String(duration).toLowerCase().includes("week")) return Math.min(365, n * 7);
  if (String(duration).toLowerCase().includes("month")) return Math.min(365, n * 30);
  return Math.min(365, Math.max(1, n));
}

const RECENT_STORAGE_KEY = "synthycon_rx_recent_v1";

export function loadFrequentMedicines(): RecentMedicineMemory[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function recordFrequentMedicines(
  items: Array<{
    medicineName: string;
    genericName?: string | null;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>,
) {
  if (typeof window === "undefined") return;
  try {
    const existing = loadFrequentMedicines();
    const byName = new Map(
      existing.map((item) => [item.medicineName.toLowerCase(), item]),
    );
    const now = Date.now();
    for (const med of items) {
      const name = med.medicineName.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const prev = byName.get(key);
      byName.set(key, {
        medicineName: name,
        genericName: med.genericName ?? prev?.genericName ?? null,
        dosage: med.dosage || prev?.dosage || "",
        frequency: med.frequency || prev?.frequency || "1-0-1",
        duration: med.duration || prev?.duration || "5 days",
        instructions: med.instructions || prev?.instructions || "After food",
        usedCount: (prev?.usedCount ?? 0) + 1,
        lastUsedAt: now,
      });
    }
    const sorted = Array.from(byName.values())
      .sort((a, b) => b.usedCount * 100000 + b.lastUsedAt - (a.usedCount * 100000 + a.lastUsedAt))
      .slice(0, 40);
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(sorted));
  } catch {}
}

export type IndianRxProtocol = {
  id: string;
  label: string;
  diagnosis: string;
  advice: string;
  medicines: Array<{
    medicineName: string;
    genericName: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
};

export const INDIAN_RX_PROTOCOLS: IndianRxProtocol[] = [
  {
    id: "viral_fever",
    label: "Viral Fever",
    diagnosis: "Acute Febrile Illness / Viral Fever",
    advice: "Adequate hydration (ORS / fluids), tepid sponging if fever > 101°F. Return if fever persists beyond 3 days.",
    medicines: [
      { medicineName: "Dolo 650 Tablet", genericName: "Paracetamol (650mg)", dosage: "1 Tab", frequency: "1-0-1", duration: "3 days", instructions: "After food (SOS if fever > 100°F)" },
      { medicineName: "Pan 40 Tablet", genericName: "Pantoprazole (40mg)", dosage: "1 Tab", frequency: "1-0-0", duration: "5 days", instructions: "Empty stomach (before breakfast)" },
    ],
  },
  {
    id: "dental_postop",
    label: "Dental Pain & Post-Op",
    diagnosis: "Dental Infection / Post-Procedure Care",
    advice: "Warm saline gargles twice daily after 24 hours. Avoid very hot or hard foods for 48 hours.",
    medicines: [
      { medicineName: "Augmentin 625 Duo Tablet", genericName: "Amoxycillin (500mg) + Clavulanic Acid (125mg)", dosage: "1 Tab", frequency: "1-0-1", duration: "5 days", instructions: "After food" },
      { medicineName: "Zerodol-SP Tablet", genericName: "Aceclofenac (100mg) + Paracetamol (325mg) + Serratiopeptidase (15mg)", dosage: "1 Tab", frequency: "1-0-1", duration: "5 days", instructions: "After food" },
      { medicineName: "Pan-D Capsule PR", genericName: "Pantoprazole (40mg) + Domperidone (30mg)", dosage: "1 Cap", frequency: "1-0-0", duration: "5 days", instructions: "Empty stomach" },
    ],
  },
  {
    id: "acidity_gerd",
    label: "Acidity / Gastritis",
    diagnosis: "Acid Peptic Disease / Gastritis",
    advice: "Avoid spicy/oily late-night meals, tea/coffee on empty stomach. Do not lie down immediately after dinner.",
    medicines: [
      { medicineName: "Pan-D Capsule PR", genericName: "Pantoprazole (40mg) + Domperidone (30mg)", dosage: "1 Cap", frequency: "1-0-0", duration: "14 days", instructions: "Empty stomach (30 min before breakfast)" },
      { medicineName: "Gelusil MPS Liquid", genericName: "Simethicone + Aluminium Hydroxide + Magnesium Hydroxide", dosage: "10 ml", frequency: "1-0-1", duration: "7 days", instructions: "After food" },
    ],
  },
  {
    id: "uri_cough",
    label: "Cough / URI",
    diagnosis: "Upper Respiratory Tract Infection",
    advice: "Steam inhalation twice daily, warm saline gargles, and plenty of warm fluids.",
    medicines: [
      { medicineName: "Azithral 500 Tablet", genericName: "Azithromycin (500mg)", dosage: "1 Tab", frequency: "1-0-0", duration: "5 days", instructions: "After food" },
      { medicineName: "Montair LC Tablet", genericName: "Montelukast (10mg) + Levocetirizine (5mg)", dosage: "1 Tab", frequency: "0-0-1", duration: "5 days", instructions: "At bedtime" },
      { medicineName: "Ascoril LS Syrup", genericName: "Ambroxol + Levosalbutamol + Guaifenesin", dosage: "10 ml", frequency: "1-0-1", duration: "5 days", instructions: "After food" },
    ],
  },
  {
    id: "allergy_rhinitis",
    label: "Allergy / Rhinitis",
    diagnosis: "Allergic Rhinitis / Urticaria",
    advice: "Avoid dust, cold beverages, and known triggers.",
    medicines: [
      { medicineName: "Allegra 120mg Tablet", genericName: "Fexofenadine (120mg)", dosage: "1 Tab", frequency: "0-0-1", duration: "7 days", instructions: "After food" },
      { medicineName: "Montair LC Tablet", genericName: "Montelukast (10mg) + Levocetirizine (5mg)", dosage: "1 Tab", frequency: "0-0-1", duration: "7 days", instructions: "At bedtime" },
    ],
  },
];

// Core everyday Indian OPD medicines bundled directly (<10 KB) for 0ms instant search before CDN shards finish loading
export const CORE_INDIAN_OPD_MEDICINES: QuickMedicinePreset[] = [
  { displayName: "Dolo 650 Tablet", genericName: "Paracetamol (650mg)", doseFormName: "Tab", supplierName: "Micro" },
  { displayName: "Calpol 500mg Tablet", genericName: "Paracetamol (500mg)", doseFormName: "Tab", supplierName: "GSK" },
  { displayName: "Crocin Advance 500mg Tablet", genericName: "Paracetamol (500mg)", doseFormName: "Tab", supplierName: "GSK" },
  { displayName: "Augmentin 625 Duo Tablet", genericName: "Amoxycillin (500mg) + Clavulanic Acid (125mg)", doseFormName: "Tab", supplierName: "GSK" },
  { displayName: "Moxikind-CV 625 Tablet", genericName: "Amoxycillin (500mg) + Clavulanic Acid (125mg)", doseFormName: "Tab", supplierName: "Mankind" },
  { displayName: "Clavam 625 Tablet", genericName: "Amoxycillin (500mg) + Clavulanic Acid (125mg)", doseFormName: "Tab", supplierName: "Alkem" },
  { displayName: "Azithral 500 Tablet", genericName: "Azithromycin (500mg)", doseFormName: "Tab", supplierName: "Alembic" },
  { displayName: "Azee 500 Tablet", genericName: "Azithromycin (500mg)", doseFormName: "Tab", supplierName: "Cipla" },
  { displayName: "Taxim-O 200 Tablet", genericName: "Cefixime (200mg)", doseFormName: "Tab", supplierName: "Alkem" },
  { displayName: "Zifi 200 Tablet", genericName: "Cefixime (200mg)", doseFormName: "Tab", supplierName: "FDC" },
  { displayName: "Monocef-O 200 Tablet", genericName: "Cefpodoxime Proxetil (200mg)", doseFormName: "Tab", supplierName: "Aristo" },
  { displayName: "Pan 40 Tablet", genericName: "Pantoprazole (40mg)", doseFormName: "Tab", supplierName: "Alkem" },
  { displayName: "Pan-D Capsule PR", genericName: "Pantoprazole (40mg) + Domperidone (30mg)", doseFormName: "Cap", supplierName: "Alkem" },
  { displayName: "Pantocid DSR Capsule", genericName: "Pantoprazole (40mg) + Domperidone (30mg)", doseFormName: "Cap", supplierName: "Sun" },
  { displayName: "Rantac 150 Tablet", genericName: "Ranitidine (150mg)", doseFormName: "Tab", supplierName: "JB Chemicals" },
  { displayName: "Omez 20 Capsule", genericName: "Omeprazole (20mg)", doseFormName: "Cap", supplierName: "Dr. Reddy's" },
  { displayName: "Razo-D Capsule", genericName: "Rabeprazole (20mg) + Domperidone (30mg)", doseFormName: "Cap", supplierName: "Dr. Reddy's" },
  { displayName: "Montair LC Tablet", genericName: "Montelukast (10mg) + Levocetirizine (5mg)", doseFormName: "Tab", supplierName: "Cipla" },
  { displayName: "Allegra 120mg Tablet", genericName: "Fexofenadine (120mg)", doseFormName: "Tab", supplierName: "Sanofi" },
  { displayName: "Okacet Tablet", genericName: "Cetirizine (10mg)", doseFormName: "Tab", supplierName: "Cipla" },
  { displayName: "Atarax 25mg Tablet", genericName: "Hydroxyzine (25mg)", doseFormName: "Tab", supplierName: "Dr. Reddy's" },
  { displayName: "Zerodol-SP Tablet", genericName: "Aceclofenac (100mg) + Paracetamol (325mg) + Serratiopeptidase (15mg)", doseFormName: "Tab", supplierName: "Ipca" },
  { displayName: "Zerodol-P Tablet", genericName: "Aceclofenac (100mg) + Paracetamol (325mg)", doseFormName: "Tab", supplierName: "Ipca" },
  { displayName: "Combiflam Tablet", genericName: "Ibuprofen (400mg) + Paracetamol (325mg)", doseFormName: "Tab", supplierName: "Sanofi" },
  { displayName: "Ketorol-DT Tablet", genericName: "Ketorolac (10mg)", doseFormName: "Tab", supplierName: "Dr. Reddy's" },
  { displayName: "Ultracet Tablet", genericName: "Tramadol (37.5mg) + Paracetamol (325mg)", doseFormName: "Tab", supplierName: "Janssen" },
  { displayName: "Ascoril LS Syrup", genericName: "Ambroxol + Levosalbutamol + Guaifenesin", doseFormName: "Syp", supplierName: "Glenmark" },
  { displayName: "Grilinctus Syrup", genericName: "Dextromethorphan + Chlorpheniramine", doseFormName: "Syp", supplierName: "Franco-Indian" },
  { displayName: "Sinarest New Tablet", genericName: "Paracetamol + Phenylephrine + Chlorpheniramine", doseFormName: "Tab", supplierName: "Centaur" },
  { displayName: "Wikoryl Tablet", genericName: "Paracetamol + Phenylephrine + Chlorpheniramine", doseFormName: "Tab", supplierName: "Alembic" },
  { displayName: "Metrogyl 400 Tablet", genericName: "Metronidazole (400mg)", doseFormName: "Tab", supplierName: "JB Chemicals" },
  { displayName: "Ornida 500 Tablet", genericName: "Ornidazole (500mg)", doseFormName: "Tab", supplierName: "Aristo" },
  { displayName: "Norflox-TZ Tablet", genericName: "Norfloxacin (400mg) + Tinidazole (600mg)", doseFormName: "Tab", supplierName: "Cipla" },
  { displayName: "Oflox-OZ Tablet", genericName: "Ofloxacin (200mg) + Ornidazole (500mg)", doseFormName: "Tab", supplierName: "Cipla" },
  { displayName: "Ondem 4 Tablet", genericName: "Ondansetron (4mg)", doseFormName: "Tab", supplierName: "Alkem" },
  { displayName: "Meftal-Spas Tablet", genericName: "Mefenamic Acid (250mg) + Dicyclomine (10mg)", doseFormName: "Tab", supplierName: "Blue Cross" },
  { displayName: "Cyclopam Tablet", genericName: "Dicyclomine (20mg) + Paracetamol (500mg)", doseFormName: "Tab", supplierName: "Indoco" },
  { displayName: "Telma 40 Tablet", genericName: "Telmisartan (40mg)", doseFormName: "Tab", supplierName: "Glenmark" },
  { displayName: "Telma-H Tablet", genericName: "Telmisartan (40mg) + Hydrochlorothiazide (12.5mg)", doseFormName: "Tab", supplierName: "Glenmark" },
  { displayName: "Amlokind-AT Tablet", genericName: "Amlodipine (5mg) + Atenolol (50mg)", doseFormName: "Tab", supplierName: "Mankind" },
  { displayName: "Stamlo 5 Tablet", genericName: "Amlodipine (5mg)", doseFormName: "Tab", supplierName: "Dr. Reddy's" },
  { displayName: "Atorva 10mg Tablet", genericName: "Atorvastatin (10mg)", doseFormName: "Tab", supplierName: "Zydus" },
  { displayName: "Rosuvas 10 Tablet", genericName: "Rosuvastatin (10mg)", doseFormName: "Tab", supplierName: "Sun" },
  { displayName: "Ecosprin 75 Tablet", genericName: "Aspirin (75mg)", doseFormName: "Tab", supplierName: "USV" },
  { displayName: "Clopilet 75 Tablet", genericName: "Clopidogrel (75mg)", doseFormName: "Tab", supplierName: "Sun" },
  { displayName: "Glycomet 500 SR Tablet", genericName: "Metformin (500mg)", doseFormName: "Tab", supplierName: "USV" },
  { displayName: "Glycomet-GP 1 Tablet", genericName: "Glimepiride (1mg) + Metformin (500mg)", doseFormName: "Tab", supplierName: "USV" },
  { displayName: "Thyronorm 50mcg Tablet", genericName: "Levothyroxine (50mcg)", doseFormName: "Tab", supplierName: "Abbott" },
  { displayName: "Shelcal 500 Tablet", genericName: "Calcium (500mg) + Vitamin D3 (250IU)", doseFormName: "Tab", supplierName: "Torrent" },
  { displayName: "Neurobion Forte Tablet", genericName: "Vitamin B Complex + B12", doseFormName: "Tab", supplierName: "P&G" },
  { displayName: "Limcee 500mg Chewable Tablet", genericName: "Vitamin C (500mg)", doseFormName: "Tab", supplierName: "Abbott" },
  { displayName: "Becosules Capsule", genericName: "Vitamin B Complex + Vitamin C", doseFormName: "Cap", supplierName: "Pfizer" },
  { displayName: "Evion 400 Capsule", genericName: "Vitamin E (400mg)", doseFormName: "Cap", supplierName: "Merck" },
  { displayName: "D-Rise 60K Capsule", genericName: "Cholecalciferol (60000 IU)", doseFormName: "Cap", supplierName: "USV" },
  { displayName: "Orofer-XT Tablet", genericName: "Ferrous Ascorbate + Folic Acid", doseFormName: "Tab", supplierName: "Emcure" },
  { displayName: "Gelusil MPS Liquid", genericName: "Simethicone + Aluminium Hydroxide + Magnesium Hydroxide", doseFormName: "Syp", supplierName: "Pfizer" },
  { displayName: "Duphalac Oral Solution", genericName: "Lactulose (10gm/15ml)", doseFormName: "Sol", supplierName: "Abbott" },
  { displayName: "Electral Powder Sachet", genericName: "Oral Rehydration Salts (ORS)", doseFormName: "Sachet", supplierName: "FDC" },
  { displayName: "Hexidine Mouthwash", genericName: "Chlorhexidine Gluconate (0.2%)", doseFormName: "Sol", supplierName: "Icpa" },
  { displayName: "Betadine 2% Gargle", genericName: "Povidone-Iodine (2% w/v)", doseFormName: "Sol", supplierName: "Win-Medicare" },
  { displayName: "Mupirocin 2% Ointment (T-Bact)", genericName: "Mupirocin (2% w/w)", doseFormName: "Oint", supplierName: "GSK" },
  { displayName: "Volini Gel", genericName: "Diclofenac + Linseed Oil + Methyl Salicylate + Menthol", doseFormName: "Gel", supplierName: "Sun" },
  { displayName: "Otrivin Adult Nasal Spray", genericName: "Xylometazoline (0.1%)", doseFormName: "Spray", supplierName: "GSK" },
  { displayName: "Budecort 200 Inhaler", genericName: "Budesonide (200mcg)", doseFormName: "Inhaler", supplierName: "Cipla" },
  { displayName: "Asthalin 100mcg Inhaler", genericName: "Salbutamol (100mcg)", doseFormName: "Inhaler", supplierName: "Cipla" },
];
