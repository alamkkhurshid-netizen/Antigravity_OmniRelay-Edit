export function isCleanWaName(name) {
  const clean = String(name ?? "").trim();
  return clean.length >= 2 && !/^\+?[\d\s\-]{5,}$/.test(clean) && !/^(unknown|patient|user|guest)$/i.test(clean);
}

export function compactBranchButtonTitle(branchName, clinicName = "", fallbackIndex = 1) {
  let clean = String(branchName ?? "").trim();
  const clinic = String(clinicName ?? "").trim();
  if (clinic && clean.toLowerCase().startsWith(clinic.toLowerCase())) {
    clean = clean.slice(clinic.length).replace(/^[\s\-–—:|/]+/, "").trim();
  }
  if (!clean) clean = String(branchName ?? "").trim() || `Branch ${fallbackIndex}`;
  return clean.slice(0, 20);
}

export function parseNameAndAge(rawInput) {
  const raw = String(rawInput ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return { name: null, age: null };

  const pureAge = raw.match(/^(\d{1,3})\s*(?:y|yr|yrs|years?)?$/i);
  if (pureAge) {
    const num = Number(pureAge[1]);
    if (Number.isFinite(num) && num >= 0 && num <= 120) {
      return { name: null, age: num };
    }
    return { name: null, age: null };
  }

  const trailing = raw.match(/^(.+?)\s*(?:[,/\-|(\s]+)\s*(\d{1,3})\s*(?:y|yr|yrs|years?)?\s*\)?$/i);
  if (trailing) {
    const candidateName = trailing[1].replace(/[,/\-|]+$/, "").trim();
    const num = Number(trailing[2]);
    if (candidateName.length >= 2 && Number.isFinite(num) && num >= 0 && num <= 120) {
      return { name: candidateName, age: num };
    }
  }

  const leading = raw.match(/^(\d{1,3})\s*(?:y|yr|yrs|years?)?\s*[,/\-|]\s*(.+)$/i);
  if (leading) {
    const num = Number(leading[1]);
    const candidateName = leading[2].trim();
    if (candidateName.length >= 2 && Number.isFinite(num) && num >= 0 && num <= 120) {
      return { name: candidateName, age: num };
    }
  }

  return { name: raw.length >= 2 ? raw : null, age: null };
}

export function formatCompactAddress(address) {
  if (!address) return "";
  if (typeof address === "string") {
    return address
      .replace(/,\s*(west bengal|maharashtra|karnataka|delhi|tamil nadu|telangana|gujarat|kerala|india)\b/gi, "")
      .trim()
      .slice(0, 64);
  }
  if (typeof address === "object" && address !== null) {
    const line1 = String(address.line1 ?? address.area ?? address.street ?? "").trim();
    const city = String(address.city ?? "").trim();
    const pin = String(address.postal_code ?? address.postalCode ?? address.pincode ?? address.pin ?? "").trim();
    const areaChunk = line1
      ? line1.split(",").map((s) => s.trim()).filter(Boolean).slice(-1)[0] || line1
      : "";
    const parts = [areaChunk, city].filter((v, idx, arr) => v && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx);
    const base = parts.join(", ");
    if (!base && !pin) return "";
    return pin ? `${base}${base ? " - " : ""}${pin}`.slice(0, 64) : base.slice(0, 64);
  }
  return "";
}

export function formatConciergeFeeLine(feePaise = 0, paymentMode = "pay_at_location", paidOnline = false) {
  const rs = Math.max(0, Math.round(Number(feePaise ?? 0) / 100));
  if (paidOnline) {
    const amtText = rs > 0 ? `${rs}/- Paid Online` : "Paid Online";
    return `Fee: ${amtText}\nFree cancellation & automatic refund up to 4 hrs before slot.`;
  }
  return rs > 0 ? `Fee: ${rs}/- (*PAY AT CLINIC*)` : "Payment: *PAY AT CLINIC*";
}

const NON_SEARCH_KEYWORDS = new Set([
  "hi", "hello", "hey", "hii", "hiii", "namaste", "menu", "main menu", "start", "stop",
  "book", "quick", "express", "help", "cancel", "reschedule", "today", "tomorrow", "other",
  "other date", "more", "back", "yes", "no", "accept", "decline", "ok", "okay", "great",
]);

export function searchDoctorsByPartialName(queryText, doctors) {
  if (!Array.isArray(doctors) || doctors.length === 0) return [];
  const raw = String(queryText ?? "").trim().toLowerCase();
  if (!raw || /^\d+$/.test(raw) || NON_SEARCH_KEYWORDS.has(raw)) return [];
  const stripped = raw
    .replace(/^(dr\.?|doctor)\s+/i, "")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length < 3 || NON_SEARCH_KEYWORDS.has(stripped)) return [];

  const seen = new Set();
  const matches = [];
  for (const d of doctors) {
    const docName = String(d.doctor_name || d.name || "").trim();
    const docNorm = docName.toLowerCase().replace(/^dr\.?\s+/i, "").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!docNorm.includes(stripped)) continue;
    const dedupeKey = `${d.resource_id || d.id}:${d.location_id || ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    matches.push(d);
  }
  return matches;
}

export function bookingMenu(welcomeMessage, patientName = "", clinicName = "") {
  let greeting;
  if (patientName) {
    greeting = clinicName ? `Welcome back to ${clinicName}, ${patientName}.` : `Welcome back, ${patientName}.`;
  } else if (clinicName && (!welcomeMessage || welcomeMessage.startsWith("Welcome."))) {
    greeting = `Welcome to ${clinicName}. I can help with your clinic visit, appointments, or contact details.`;
  } else {
    greeting = welcomeMessage;
  }
  const repeat = patientName ? "\n4. Repeat my last appointment" : "";
  return `${greeting}\n\n1. Choose appointment (Recommended)\n2. My bookings\n3. Last visit / prescription${repeat}\n5. Doctor directory & brochure\n6. Clinic timings & location\n7. Speak to front desk\n9. Human assistance\n\nUse the menu below. Type MENU anytime to restart.`;
}

export function nextSevenDates(now = Date.now(), timeZone = "Asia/Kolkata") {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now + (index + 1) * 86_400_000);
    return formatter.format(date);
  });
}

export function nextWorkingDates(activeWeekdays, count = 7, timeZone = "Asia/Kolkata", now = new Date()) {
  const weekdaysSet = activeWeekdays instanceof Set
    ? activeWeekdays
    : new Set(activeWeekdays ? [...activeWeekdays].map(Number) : []);
  const dates = [];

  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const todayIso = formatter.format(now);

  const addDays = (baseIso, days) => {
    const [y, m, d] = baseIso.split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
    return utcDate.toISOString().slice(0, 10);
  };

  if (!weekdaysSet || weekdaysSet.size === 0) {
    for (let i = 1; i <= count; i++) {
      dates.push(addDays(todayIso, i));
    }
    return dates;
  }

  for (let offset = 1; offset <= 45 && dates.length < count; offset++) {
    const candidateIso = addDays(todayIso, offset);
    const [y, m, d] = candidateIso.split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const weekday = utcDate.getUTCDay();
    if (weekdaysSet.has(weekday)) {
      dates.push(candidateIso);
    }
  }

  return dates;
}

export function matchDateChoice(inbound, dates, timeZone = "Asia/Kolkata") {
  if (!Array.isArray(dates) || !dates.length) return null;
  const trimmed = String(inbound ?? "").trim().toLowerCase();
  
  // 1. Direct 1-based index (e.g. "1", "2")
  const idx = Number(trimmed.match(/^\s*(\d+)\s*$/)?.[1] ?? 0) - 1;
  if (idx >= 0 && idx < dates.length) return dates[idx];

  // 2. Direct ISO match
  for (const d of dates) {
    if (d === trimmed) return d;
  }

  // 3. Match day-of-month and month or weekday
  for (const d of dates) {
    const dateObj = new Date(`${d}T12:00:00Z`);
    const day = dateObj.getUTCDate();
    const shortMonth = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone }).format(dateObj).toLowerCase();
    const longMonth = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone }).format(dateObj).toLowerCase();
    const weekdayShort = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone }).format(dateObj).toLowerCase();
    const weekdayLong = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone }).format(dateObj).toLowerCase();

    // Ensure day matches as a distinct word (e.g. "25", not "20" from "2026")
    const dayRegex = new RegExp(`(^|\\D)${day}(\\D|$)`);
    const hasDay = dayRegex.test(trimmed);
    const hasMonth = trimmed.includes(shortMonth) || trimmed.includes(longMonth);
    const hasWeekday = trimmed.includes(weekdayShort) || trimmed.includes(weekdayLong);

    if (hasDay && hasMonth) {
      return d;
    }
    if (hasDay && hasWeekday) {
      return d;
    }
  }

  return null;
}

export function matchDepartmentChoice(inbound, departments) {
  if (!Array.isArray(departments) || !departments.length) return null;
  const trimmed = String(inbound ?? "").trim().toLowerCase();
  const idx = Number(trimmed.match(/^\s*(\d+)/)?.[1] ?? 0) - 1;
  if (idx >= 0 && idx < departments.length) return departments[idx];

  const exact = departments.find((d) => String(d.name ?? "").toLowerCase() === trimmed);
  if (exact) return exact;

  const partial = departments.find((d) => {
    const name = String(d.name ?? "").toLowerCase();
    return name.includes(trimmed) || trimmed.includes(name);
  });
  return partial ?? null;
}

export function matchDoctorChoice(inbound, resources) {
  if (!Array.isArray(resources) || !resources.length) return null;
  const trimmed = String(inbound ?? "").trim().toLowerCase();
  const idx = Number(trimmed.match(/^\s*(\d+)/)?.[1] ?? 0) - 1;
  if (idx >= 0 && idx < resources.length) return resources[idx];

  const exact = resources.find((r) => String(r.name ?? "").toLowerCase() === trimmed);
  if (exact) return exact;

  const partial = resources.find((r) => {
    const name = String(r.name ?? "").toLowerCase();
    const pureName = name.replace(/^dr\.?\s*/i, "");
    return name.includes(trimmed) || trimmed.includes(pureName);
  });
  return partial ?? null;
}

export function isRepeatableAppointment(appointment) {
  return Boolean(appointment?.service?.id && appointment?.location?.id && appointment?.resource?.id);
}

export function relationshipForChoice(input) {
  return ["self", "child", "parent", "spouse", "relative"][Number(String(input).trim()) - 1] ?? null;
}

export function isResetCommand(input) {
  return ["menu", "start", "hi", "hello", "book", "quick", "express"].includes(String(input).trim().toLowerCase());
}

export function isStopCommand(input) {
  return ["stop", "unsubscribe", "cancel subscription", "opt out", "opt-out"].includes(String(input).trim().toLowerCase());
}

const compact = (value, limit) => String(value ?? "").trim().slice(0, limit);

export function replyButtons(body, buttons, footer = "") {
  if (!Array.isArray(buttons) || buttons.length < 1 || buttons.length > 3) return null;
  return {
    type: "button",
    body: { text: compact(body, 1024) },
    ...(footer ? { footer: { text: compact(footer, 60) } } : {}),
    action: {
      buttons: buttons.map((button) => ({
        type: "reply",
        reply: { id: compact(button.id, 256), title: compact(button.title, 20) },
      })),
    },
  };
}

export function choiceList(body, buttonText, rows, sectionTitle = "Options", footer = "") {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 10) return null;
  return {
    type: "list",
    body: { text: compact(body, 1024) },
    ...(footer ? { footer: { text: compact(footer, 60) } } : {}),
    action: {
      button: compact(buttonText, 20),
      sections: [{
        title: compact(sectionTitle, 24),
        rows: rows.map((row) => ({
          id: compact(row.id, 200),
          title: compact(row.title, 24),
          ...(row.description ? { description: compact(row.description, 72) } : {}),
        })),
      }],
    },
  };
}
