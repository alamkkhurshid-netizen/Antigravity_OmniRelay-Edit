import type { EmailVertical } from "./types.ts";

export interface VerticalEmailCopy {
  verticalKey: "healthcare" | "retail" | "hospitality" | "general";
  providerLabel: string;
  bookingLabel: string;
  venueLabel: string;
  accentColor: string;
  defaultFooterNote: string;
}

const VERTICAL_MAP: Record<string, VerticalEmailCopy> = {
  healthcare: {
    verticalKey: "healthcare",
    providerLabel: "Doctor / Specialist",
    bookingLabel: "Appointment",
    venueLabel: "Clinic",
    accentColor: "#0d9488",
    defaultFooterNote: "Please arrive 10 minutes before your scheduled consultation.",
  },
  clinic: {
    verticalKey: "healthcare",
    providerLabel: "Doctor / Specialist",
    bookingLabel: "Appointment",
    venueLabel: "Clinic",
    accentColor: "#0d9488",
    defaultFooterNote: "Please arrive 10 minutes before your scheduled consultation.",
  },
  retail: {
    verticalKey: "retail",
    providerLabel: "Representative / Store",
    bookingLabel: "Order / Visit",
    venueLabel: "Store",
    accentColor: "#2563eb",
    defaultFooterNote: "Keep your reference ID handy when visiting or contacting support.",
  },
  hospitality: {
    verticalKey: "hospitality",
    providerLabel: "Host / Concierge",
    bookingLabel: "Reservation",
    venueLabel: "Property",
    accentColor: "#b45309",
    defaultFooterNote: "We look forward to welcoming you. Contact our desk for special requests.",
  },
  restaurant: {
    verticalKey: "hospitality",
    providerLabel: "Host / Dining Desk",
    bookingLabel: "Table Reservation",
    venueLabel: "Restaurant",
    accentColor: "#b45309",
    defaultFooterNote: "Tables are held for 15 minutes past reservation time.",
  },
  general: {
    verticalKey: "general",
    providerLabel: "Representative",
    bookingLabel: "Booking",
    venueLabel: "Organization",
    accentColor: "#0f766e",
    defaultFooterNote: "Thank you for choosing OmniRelay.",
  },
};

export function getVerticalEmailCopy(vertical?: string | null): VerticalEmailCopy {
  const key = (vertical || "general").trim().toLowerCase();
  return VERTICAL_MAP[key] || VERTICAL_MAP.general;
}
