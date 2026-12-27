import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description: "Refund, cancellation, and settlement terms for Synthycon SaaS subscriptions, prepaid AI wallets, and clinic bookings.",
  alternates: { canonical: "/refund-policy" },
};

const sections = [
  {
    title: "Legal Entity & Contact",
    paragraphs: [
      "Synthycon is operated in India by THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420, GSTIN: 19AAWFT8498B1Z8, UDYAM-WB-14-0153169), 283/202, B.T. Road, Viveknagar, 3rd Floor, Flat-3B, Baranagar, Kolkata - 700036, West Bengal, India.",
      "Billing, cancellation, and refund requests are handled at support@synthycon.com.",
    ],
  },
  {
    title: "SaaS Subscription Plans",
    items: [
      "Monthly subscriptions may be cancelled at any time from Billing before the next renewal timestamp to stop future charges.",
      "Subscription periods already started are generally non-refundable, except in cases of verified duplicate charges, erroneous overbilling, or statutory consumer entitlement.",
      "Verified duplicate or erroneous SaaS charges are refunded within 5 to 7 business days back to the original payment source via Razorpay or Cashfree.",
    ],
  },
  {
    title: "Prepaid Voice & WhatsApp Wallets",
    items: [
      "Prepaid top-up balances are consumed per billed pulse / Meta conversation delivered and expire only per active workspace terms.",
      "Unused prepaid wallet balances resulting from duplicate payment capture or unactivated accounts may be requested for refund within 7 days of top-up at support@synthycon.com.",
      "Approved wallet refunds are credited back to the original payment method within 5 to 7 business days (net of statutory gateway fees where applicable).",
    ],
  },
  {
    title: "Patient Appointment Payments",
    paragraphs: [
      "Patient consultation fees and booking deposits are collected either directly into the clinic's own payment gateway/UPI account or via split settlement to the clinic. Refund eligibility for cancelled or rescheduled patient visits follows the respective clinic's cancellation policy.",
      "If a clinic cancels an OPD slot (including Doctor Holiday Cascade), patients may reschedule without extra charge or submit a refund request inside Care Pass for clinic processing within 5 to 7 business days.",
    ],
  },
];

export default function RefundPolicyPage() {
  return (
    <LegalPage
      eyebrow="LEGAL · REFUNDS & CANCELLATION"
      title="Refund & Cancellation Policy"
      summary="Clear billing, wallet top-up, and clinic appointment refund timelines for Synthycon Healthcare workspaces."
      sections={sections}
    />
  );
}
