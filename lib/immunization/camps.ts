import * as XLSX from "xlsx";

export type ColdChainAlertLevel = "ok" | "low_stock" | "expiring_soon" | "expired" | "empty";

export type AnnotatedLotStatus = {
  alertLevel: ColdChainAlertLevel;
  daysToExpiry: number | null;
  alertLabel: string | null;
};

export function evaluateColdChainLot(
  lot: { expiry_date?: string | null; doses_remaining?: number | null },
  referenceDate: Date = new Date()
): AnnotatedLotStatus {
  const remaining = Math.max(0, Number(lot.doses_remaining ?? 0));
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referenceDate);

  let daysToExpiry: number | null = null;
  if (lot.expiry_date && /^\d{4}-\d{2}-\d{2}$/.test(lot.expiry_date)) {
    const expMs = new Date(`${lot.expiry_date}T00:00:00Z`).getTime();
    const todayMs = new Date(`${todayKey}T00:00:00Z`).getTime();
    daysToExpiry = Math.round((expMs - todayMs) / 86400000);
  }

  if (daysToExpiry !== null && daysToExpiry < 0) {
    return { alertLevel: "expired", daysToExpiry, alertLabel: "Expired — Do Not Use" };
  }
  if (remaining <= 0) {
    return { alertLevel: "empty", daysToExpiry, alertLabel: "Out of Stock (0 doses)" };
  }
  if (daysToExpiry !== null && daysToExpiry <= 30) {
    return {
      alertLevel: "expiring_soon",
      daysToExpiry,
      alertLabel: daysToExpiry === 0 ? "Expires Today" : `Expires in ${daysToExpiry}d`,
    };
  }
  if (remaining <= 5) {
    return { alertLevel: "low_stock", daysToExpiry, alertLabel: `Low Stock (${remaining} left)` };
  }
  return { alertLevel: "ok", daysToExpiry, alertLabel: null };
}

export type ParsedCampRosterRow = {
  fullName: string;
  phone: string;
  last10: string;
  age: number | null;
};

/**
 * Parses CSV or Excel (.xlsx/.xls) camp rosters into deduplicated, canonical 10-digit Indian attendees.
 */
export function parseCampRosterSpreadsheet(buffer: Buffer): ParsedCampRosterRow[] {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
    defval: "",
  });

  const seenPhones = new Set<string>();
  const out: ParsedCampRosterRow[] = [];

  for (const raw of rows.slice(0, 350)) {
    const normalizedEntries = new Map<string, string>();
    for (const [k, v] of Object.entries(raw)) {
      normalizedEntries.set(k.toLowerCase().replace(/[^a-z0-9]/g, ""), String(v ?? "").trim());
    }

    const name =
      normalizedEntries.get("fullname") ||
      normalizedEntries.get("name") ||
      normalizedEntries.get("patientname") ||
      normalizedEntries.get("studentname") ||
      normalizedEntries.get("employeename") ||
      "";
    const phoneRaw =
      normalizedEntries.get("phone") ||
      normalizedEntries.get("mobile") ||
      normalizedEntries.get("whatsapp") ||
      normalizedEntries.get("phonenumber") ||
      normalizedEntries.get("contact") ||
      "";
    const ageRaw = normalizedEntries.get("age") || "";

    const digits = phoneRaw.replace(/\D/g, "");
    const last10 = digits.length >= 10 ? digits.slice(-10) : "";
    if (!name.trim() || !/^\d{10}$/.test(last10) || seenPhones.has(last10)) continue;

    seenPhones.add(last10);
    const parsedAge = Number(ageRaw);
    out.push({
      fullName: name.trim().slice(0, 120),
      phone: `+91${last10}`,
      last10,
      age: Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 120 ? Math.round(parsedAge) : null,
    });
  }

  return out;
}
