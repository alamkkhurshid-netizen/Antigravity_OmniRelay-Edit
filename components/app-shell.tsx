"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  BookOpen,
  BookOpenCheck,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  ContactRound,
  CreditCard,
  Download,
  FileBarChart2,
  Globe,
  HeartPulse,
  House,
  ImagePlus,
  LineChart,
  Megaphone,
  Menu,
  MessagesSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  PlugZap,
  Radar,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Stethoscope,
  Store,
  Syringe,
  Tag,
  Target,
  TrendingUp,
  Users,
  UsersRound,
  Workflow,
  X,
} from "lucide-react";
import { Brand } from "./brand";
import { createClient } from "@/lib/supabase/client";
import { PwaRegistration } from "./pwa-registration";
import { PwaInstallBanner } from "./pwa-install-banner";

const SynthyconGuide = dynamic(
  () => import("./omni-relay-guide").then((m) => m.SynthyconGuide),
  { ssr: false }
);
const FloatingOnboardingModal = dynamic(
  () => import("./onboarding/FloatingOnboardingModal").then((m) => m.FloatingOnboardingModal),
  { ssr: false }
);
const ProductTour = dynamic(
  () => import("./product-tour").then((m) => m.ProductTour),
  { ssr: false }
);
const WhatsAppCostCalculator = dynamic(
  () => import("./whatsapp-cost-calculator").then((m) => m.WhatsAppCostCalculator),
  { ssr: false }
);
const QuickBookingCalendar = dynamic(
  () => import("./quick-booking-calendar").then((m) => m.QuickBookingCalendar),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("./app-shell/command-palette").then((m) => m.CommandPalette),
  { ssr: false }
);

type NavItem = readonly [
  label: string,
  href: string,
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
];

const navGroups: ReadonlyArray<{ label: string; items: readonly NavItem[] }> = [
  {
    label: "Workspace",
    items: [
      ["Overview", "/app", House],
      ["Analytics & Insights", "/app/analytics", LineChart],
      ["Reports & Updates", "/app/reports", FileBarChart2],
      ["Action centre", "/app/action-centre", CircleAlert],
    ],
  },
  {
    label: "Patient care",
    items: [
      ["Conversations", "/app/conversations", MessagesSquare],
      ["Contacts", "/app/contacts", ContactRound],
      ["Care plans", "/app/care-plans", HeartPulse],
      ["Appointments", "/app/appointments", CalendarDays],
      ["Clinic operations", "/app/clinic-operations", Building2],
      ["Vaccines & Camps", "/app/vaccines", Syringe],
      ["Booking concierge", "/app/booking-concierge", CalendarClock],
    ],
  },
  {
    label: "Automation & engagement",
    items: [
      ["Care reminders", "/app/automations", BellRing],
      ["Campaigns", "/app/campaigns", Megaphone],
      ["Reviews, GEO & AEO", "/app/reviews", Star],
      ["GEO & AEO Radar", "/app/reviews?tab=geo", Globe],
      ["Knowledge base", "/app/knowledge", BookOpen],
      ["Integrations", "/app/integrations", PlugZap],
      ["AI agents", "/app/agents", PhoneCall],
    ],
  },
  {
    label: "Administration",
    items: [
      ["Team operations", "/app/team", UsersRound],
      ["Operations", "/app/operations", ShieldCheck],
      ["Go-live readiness", "/app/readiness", BookOpenCheck],
      ["Activity logs", "/app/activity", ClipboardList],
      ["Business setup", "/app/settings", Settings2],
      ["Plans & billing", "/app/billing", CreditCard],
    ],
  },
];

const doctorNavGroups: ReadonlyArray<{ label: string; items: readonly NavItem[] }> = [
  {
    label: "Doctor Chambers",
    items: [
      ["My Chambers", "/app/my-chambers", Stethoscope],
      ["Vaccines & Camps", "/app/vaccines", Syringe],
    ],
  },
];

const retailNavGroups: ReadonlyArray<{ label: string; items: readonly NavItem[] }> = [
  {
    label: "Store Operations",
    items: [
      ["Store Hub", "/app/retail", Store],
      ["Order Pipeline", "/app/retail/orders", Package],
      ["Digital Catalog", "/app/retail/catalog", ShoppingBag],
      ["Offers & Loyalty", "/app/retail/offers", Tag],
      ["Revenue Analytics", "/app/retail/analytics", TrendingUp],
    ],
  },
  {
    label: "Customers & Chat",
    items: [
      ["Customer CRM", "/app/retail/customers", Users],
      ["Live Conversations", "/app/conversations", MessagesSquare],
    ],
  },
  {
    label: "WhatsApp Automation",
    items: [
      ["Flow Builder", "/app/retail/flows", Workflow],
      ["Broadcast Campaigns", "/app/retail/broadcasts", Megaphone],
      ["Commerce AI Agents", "/app/agents", PhoneCall],
    ],
  },
  {
    label: "Marketing & Growth",
    items: [
      ["Meta Ads Autopilot", "/app/retail/marketing", Target],
      ["Creative Engine", "/app/retail/creative", ImagePlus],
      ["Content Calendar", "/app/retail/calendar", CalendarDays],
      ["Trend Radar", "/app/retail/trends", Radar],
      ["Google Reviews", "/app/reviews", Star],
    ],
  },
  {
    label: "Store Settings",
    items: [
      ["Business Setup", "/app/settings", Settings2],
      ["Integrations", "/app/integrations", PlugZap],
      ["Plans & Billing", "/app/billing", CreditCard],
      ["Team Operations", "/app/team", UsersRound],
    ],
  },
];

const titles: Record<string, string> = {
  "/app": "Overview",
  "/app/analytics": "Analytics & Insights",
  "/app/reports": "Reports & Updates",
  "/app/action-centre": "Action centre",
  "/app/conversations": "Conversations",
  "/app/contacts": "Contacts",
  "/app/care-plans": "Care plans",
  "/app/team": "Team operations",
  "/app/appointments": "Appointments",
  "/app/my-chambers": "My Chambers",
  "/app/clinic-operations": "Clinic operations",
  "/app/vaccines": "Vaccines & Camps",
  "/app/booking-concierge": "WhatsApp booking concierge",
  "/app/agents": "AI agents",
  "/app/automations": "Medication & follow-up reminders",
  "/app/campaigns": "Campaigns",
  "/app/reviews": "Reviews, GEO & AEO",
  "/app/knowledge": "Knowledge base",
  "/app/operations": "Operations centre",
  "/app/readiness": "Clinic go-live readiness",
  "/app/integrations": "Integrations",
  "/app/activity": "Activity logs",
  "/app/settings": "Business setup",
  "/app/billing": "Plans & billing",
  "/app/super-cto": "Super CTO Architecture Bot",
  "/app/retail": "Store Hub",
  "/app/retail/orders": "Order Pipeline",
  "/app/retail/catalog": "Digital Catalog",
  "/app/retail/offers": "Offers & Loyalty",
  "/app/retail/analytics": "Revenue Analytics",
  "/app/retail/customers": "Customer CRM",
  "/app/retail/flows": "Flow Builder",
  "/app/retail/broadcasts": "Broadcast Campaigns",
  "/app/retail/marketing": "Meta Ads Autopilot",
  "/app/retail/creative": "Creative Velocity Engine",
  "/app/retail/calendar": "Content Calendar",
  "/app/retail/trends": "Trend Radar",
};

function resolveAppTitle(pathname: string): string {
  if (titles[pathname]) return titles[pathname];
  if (pathname.startsWith("/app/prescriptions/")) return "Digital Prescription";
  if (pathname.startsWith("/app/retail/orders/")) return "Order Details";
  if (pathname.startsWith("/app/retail/")) return "Retail Workspace";
  return "Workspace";
}

function urlBase64ToBytes(value: string) {
  const padded = `${value.replace(/-/g, "+").replace(/_/g, "/")}${"=".repeat((4 - (value.length % 4)) % 4)}`;
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

type NotificationItem = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  priority: string;
  escalation_level: number;
  created_at: string;
};

type WhatsAppRate = {
  message_category: string;
  base_rate_paise: number | string;
  platform_fee_paise: number | string;
  source_version: string;
  verification_status?: "draft" | "verified";
};

const notificationHref = (href: string | null) =>
  href === "/app/action-centre" ? "/app/action-centre#priority-review-queue" : href ?? "/app/team";

const notificationTime = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));

export function AppShell({
  children,
  email,
  isOperator,
  isVisitingDoctorOnly = false,
  doctorLabel,
  doctorCode,
  businessCategory,
  workspaceName = "Synthycon Workspace",
  workspaceLogoUrl = null,
  workspacePlanLabel = "Free Plan",
  copilotAllowed = true,
  googleReviewsAllowed = true,
  geoAiAllowed = true,
  trialBanner = null,
  voiceAlertBanner = null,
  kycBanner = null,
  resumeOnboarding = null,
  unreadNotifications,
  criticalNotifications,
  recentNotifications,
  whatsappRates,
  branches = [],
  activeBranchId = null,
  defaultBranchId = null,
}: {
  children: React.ReactNode;
  email: string;
  isOperator: boolean;
  isVisitingDoctorOnly?: boolean;
  doctorLabel?: string;
  doctorCode?: string;
  businessCategory?: string;
  workspaceName?: string;
  workspaceLogoUrl?: string | null;
  workspacePlanLabel?: string;
  copilotAllowed?: boolean;
  googleReviewsAllowed?: boolean;
  geoAiAllowed?: boolean;
  trialBanner?: { level: "trial" | "expired" | "past_due" | "cancelling"; title: string; detail: string; href: string } | null;
  voiceAlertBanner?: { level: "warning" | "critical"; title: string; detail: string; href: string } | null;
  kycBanner?: { level: "warning" | "critical"; title: string; detail: string; href: string } | null;
  resumeOnboarding?: {
    organizationId: string;
    initialState: Record<string, unknown>;
    planId: string;
    doctorCount: number;
    paymentSummary: string | null;
    whatsappConnected: boolean;
    whatsappStatus?: string;
    whatsappDisplayAddress: string | null;
    whatsappPhoneNumberId: string | null;
    whatsappLastError: string | null;
    metaAppId: string;
    metaConfigId: string;
    assignedVirtualNumber?: string | null;
  } | null;
  unreadNotifications: number;
  criticalNotifications: NotificationItem[];
  recentNotifications: NotificationItem[];
  whatsappRates: WhatsAppRate[];
  branches?: Array<{ id: string; name: string; location_type: string }>;
  activeBranchId?: string | null;
  defaultBranchId?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const title = resolveAppTitle(pathname);
  const [branchSwitching, setBranchSwitching] = useState(false);

  async function handleSelectBranch(nextBranchId: string, persistDefault = false) {
    setBranchSwitching(true);
    try {
      await fetch("/api/workspace/active-branch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: nextBranchId === "all" ? null : nextBranchId,
          persistDefault,
        }),
      });
      router.refresh();
    } finally {
      setBranchSwitching(false);
    }
  }
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [resumeOverlayOpen, setResumeOverlayOpen] = useState<boolean>(() => {
    if (!resumeOnboarding) return false;
    const dismissedUntil = resumeOnboarding.initialState?.dismissed_until as string | null | undefined;
    if (dismissedUntil && new Date(dismissedUntil).getTime() > Date.now()) return false;
    return true;
  });

  useEffect(() => {
    try {
      if (window.localStorage.getItem("synthycon-sidebar-collapsed") === "1") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("synthycon-sidebar-collapsed", next ? "1" : "0");
      }
      return next;
    });
  };

  const [unread, setUnread] = useState(unreadNotifications);
  const [critical, setCritical] = useState(criticalNotifications);
  const [unreadConversations, setUnreadConversations] = useState(0);
  const [notifications, setNotifications] = useState(recentNotifications);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [browserAlertState, setBrowserAlertState] = useState<NotificationPermission | "unsupported">("unsupported");
  const [pushDeliveryReady, setPushDeliveryReady] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dismissedCriticalId, setDismissedCriticalId] = useState<string | null>(() =>
    typeof window === "undefined" ? null : window.localStorage.getItem("omnirelay-dismissed-critical-action")
  );
  const knownCriticalIds = useRef(new Set(criticalNotifications.map((item) => item.id)));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileNavOpen(false);
    setNotificationsOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    if (mobileNavOpen) document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobileNavOpen(false);
      setNotificationsOpen(false);
      setAccountOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    const permissionTimer =
      "Notification" in window
        ? window.setTimeout(() => setBrowserAlertState(Notification.permission), 0)
        : undefined;

    if (!("serviceWorker" in navigator)) {
      return () => {
        if (permissionTimer !== undefined) window.clearTimeout(permissionTimer);
      };
    }

    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setPushDeliveryReady(Boolean(subscription)))
      .catch(() => setPushDeliveryReady(false));

    return () => {
      if (permissionTimer !== undefined) window.clearTimeout(permissionTimer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const response = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
      if (!response?.ok || !active) return;
      const payload = (await response.json()) as {
        unread: number;
        critical: NotificationItem[];
        notifications: NotificationItem[];
        unreadConversations?: number;
      };
      setUnread(payload.unread);
      setCritical(payload.critical);
      setNotifications(payload.notifications);
      if (typeof payload.unreadConversations === "number") {
        setUnreadConversations(payload.unreadConversations);
      }
      for (const item of payload.critical) {
        const isNew = !knownCriticalIds.current.has(item.id);
        knownCriticalIds.current.add(item.id);
        if (!isNew || pushDeliveryReady || !("Notification" in window) || Notification.permission !== "granted") {
          continue;
        }
        const alert = new Notification(`Synthycon: ${item.title}`, {
          body: item.body ?? "A clinic action requires review in Synthycon.",
          tag: `omnirelay-serious-action-${item.id}`,
          renotify: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
        alert.onclick = () => {
          window.focus();
          window.location.assign(notificationHref(item.href));
          alert.close();
        };
      }
    };
    const timer = window.setInterval(refresh, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pushDeliveryReady]);

  function dismissCritical(id: string) {
    window.localStorage.setItem("omnirelay-dismissed-critical-action", id);
    setDismissedCriticalId(id);
  }

  async function enableBrowserAlerts() {
    if (!("Notification" in window)) return;
    const permission = await Notification.requestPermission();
    setBrowserAlertState(permission);
    if (permission !== "granted" || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    const supabase = createClient();
    const { data, error } = await supabase.functions.invoke("device-push-config");
    const publicKey = !error && typeof data?.publicKey === "string" ? data.publicKey : null;
    if (!publicKey) return;
    const bytes = urlBase64ToBytes(publicKey);
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes,
    });
    const response = await fetch("/api/push-subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription),
    });
    if (!response.ok) await subscription.unsubscribe();
    else setPushDeliveryReady(true);
  }

  async function signOut() {
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.replace("/login");
  }

  const isRetail = !isVisitingDoctorOnly && (businessCategory === "Retail & e-commerce" || pathname.startsWith("/app/retail"));
  const baseNav = isVisitingDoctorOnly ? doctorNavGroups : isRetail ? retailNavGroups : navGroups;
  const activeNav = isVisitingDoctorOnly
    ? baseNav
    : baseNav
        .map((group) => ({
          ...group,
          items: group.items.filter(([, href]) => {
            if (href === "/app/reviews?tab=geo" && !geoAiAllowed) return false;
            if (href === "/app/reviews" && !googleReviewsAllowed && !geoAiAllowed) return false;
            return true;
          }),
        }))
        .filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-dvh bg-[#F5F7FA] text-slate-900">
      <PwaRegistration />
      <PwaInstallBanner />
      {mobileNavOpen && (
        <button
          type="button"
          className="fixed inset-0 z-45 bg-slate-950/40 backdrop-blur-[2px] lg:hidden cursor-pointer"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Workspace Sidebar */}
      <aside
        id="workspace-navigation"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200/90 bg-white px-4 py-4 shadow-xl transition-transform duration-200 lg:sticky lg:top-0 lg:z-40 lg:h-dvh lg:shadow-none lg:transition-[width,padding] ${
          sidebarCollapsed ? "lg:w-20 lg:px-2.5" : "lg:w-64 lg:px-4"
        } ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
        aria-label="Workspace navigation"
      >
        <div className="mb-3 flex justify-end lg:hidden">
          <button
            type="button"
            className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 cursor-pointer"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
          >
            <X className="size-5" />
          </button>
        </div>
        {browserAlertState === "default" && (
          <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50/90 p-3 text-xs text-teal-900 lg:hidden">
            <div className="flex items-center gap-2 font-bold">
              <BellRing className="size-4 text-teal-600" />
              <span>Enable App Push Alerts</span>
            </div>
            <p className="mt-1 text-teal-700">Receive instant lock-screen notifications for appointments and critical clinic alerts.</p>
            <button
              type="button"
              onClick={enableBrowserAlerts}
              className="mt-2.5 w-full rounded-lg bg-[#0F766E] py-2 text-center text-xs font-bold text-white shadow-xs hover:bg-teal-800 cursor-pointer"
            >
              Turn on alerts
            </button>
          </div>
        )}
        <div className={`mb-5 flex items-center ${sidebarCollapsed ? "lg:justify-center" : "justify-between"}`}>
          {sidebarCollapsed ? (
            <div className="hidden lg:block">
              <Brand compact href="/app" />
            </div>
          ) : null}
          <div className={sidebarCollapsed ? "block lg:hidden" : "block"}>
            <Brand href="/app" className="h-9 w-40" />
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden lg:grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-[#2E37A4] cursor-pointer"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="hidden lg:mx-auto lg:mb-3 lg:grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-[#2E37A4] cursor-pointer"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        )}

        <Link
          href={isVisitingDoctorOnly ? "/app/my-chambers" : "/app/settings"}
          title={isVisitingDoctorOnly ? "My Chambers Doctor Workspace" : "Customize company logo & workspace profile"}
          className={`flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 transition hover:border-[#2E37A4]/30 hover:bg-[#EEF0FA]/40 ${
            sidebarCollapsed ? "lg:justify-center justify-start" : "justify-start"
          }`}
        >
          {workspaceLogoUrl && !isVisitingDoctorOnly ? (
            <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="size-full object-contain p-0.5" src={workspaceLogoUrl} width={32} height={32} alt={workspaceName} />
            </span>
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#2E37A4] to-[#0F766E] text-xs font-bold text-white shadow-xs">
              {((isVisitingDoctorOnly ? doctorLabel : workspaceName) || "S").trim().charAt(0).toUpperCase()}
            </span>
          )}
          <b className={`min-w-0 flex-1 flex-col pl-2.5 text-sm text-slate-900 ${sidebarCollapsed ? "flex lg:hidden" : "flex"}`}>
            <span className="truncate font-semibold">{isVisitingDoctorOnly ? (doctorLabel || "Visiting Doctor") : workspaceName}</span>
            <small className="mt-0.5 truncate text-xs font-medium text-slate-500">
              {isVisitingDoctorOnly ? (doctorCode || "Linked Chambers") : isRetail ? `Retail · ${workspacePlanLabel}` : workspacePlanLabel}
            </small>
          </b>
          <ChevronDown className={`size-4 shrink-0 text-slate-400 ${sidebarCollapsed ? "block lg:hidden" : "block"}`} aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className={`mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-[#2E37A4]/30 hover:text-[#2E37A4] cursor-pointer ${
            sidebarCollapsed ? "lg:hidden flex" : "flex"
          }`}
          title="Quick jump to any feature (Ctrl+K)"
        >
          <span className="flex items-center gap-2">
            <Search className="size-3.5 text-slate-400" />
            Quick find features...
          </span>
          <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-500">⌘K</kbd>
        </button>
        <nav className="mt-4 flex flex-col gap-1.5" aria-label="Workspace navigation">
          {activeNav.map((group) => {
            const containsCurrent = group.items.some(([, href]) => href === pathname);
            const open = sidebarCollapsed ? true : containsCurrent || !collapsedGroups[group.label];
            return (
              <section className="flex flex-col gap-0.5" key={group.label}>
                <button
                  type="button"
                  className={`flex min-h-9 items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-[#2E37A4] cursor-pointer ${
                    sidebarCollapsed ? "lg:hidden" : "flex"
                  }`}
                  aria-expanded={open}
                  onClick={() => setCollapsedGroups((current) => ({ ...current, [group.label]: !open }))}
                >
                  {group.label}
                  {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                </button>
                {open &&
                  group.items.map(([label, href, Icon]) => {
                    const active = pathname === href;
                    return (
                      <Link
                        data-tour={
                          href === "/app"
                            ? "overview"
                            : href === "/app/action-centre"
                            ? "action-centre"
                            : href === "/app/conversations"
                            ? "conversations"
                            : href === "/app/appointments"
                            ? "appointments"
                            : undefined
                        }
                        className={`relative flex min-h-10 items-center rounded-xl border text-sm font-medium transition-colors ${
                          sidebarCollapsed ? "gap-3 px-3 lg:justify-center lg:gap-0 lg:px-0" : "justify-start gap-3 px-3"
                        } ${
                          active
                            ? "border-[#2E37A4]/15 bg-[#EEF0FA] text-[#2E37A4] font-semibold shadow-[inset_3px_0_#2E37A4]"
                            : "border-transparent text-slate-600 hover:border-slate-200/70 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                        href={href}
                        key={label}
                        title={label}
                      >
                        <Icon className="size-[1.05rem] shrink-0" strokeWidth={1.9} />
                        <span className={sidebarCollapsed ? "inline lg:hidden" : "inline"}>{label}</span>
                        {href === "/app/action-centre" && critical.length > 0 && (
                          <em className={`ml-auto grid min-w-5 place-items-center rounded-full bg-[#d74747] px-1.5 py-0.5 text-xs not-italic text-white ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1" : ""}`}>
                            {Math.min(critical.length, 99)}
                          </em>
                        )}
                        {href === "/app/conversations" && unreadConversations > 0 && (
                          <em className={`ml-auto grid min-w-5 place-items-center rounded-full bg-[#059669] px-1.5 py-0.5 text-xs not-italic text-white ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1" : ""}`}>
                            {Math.min(unreadConversations, 99)}
                          </em>
                        )}
                        {href === "/app/team" && unread > 0 && (
                          <em className={`ml-auto grid min-w-5 place-items-center rounded-full bg-[#2E37A4] px-1.5 py-0.5 text-xs not-italic text-white ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1" : ""}`}>
                            {Math.min(unread, 99)}
                          </em>
                        )}
                      </Link>
                    );
                  })}
              </section>
            );
          })}
        </nav>
        {!isVisitingDoctorOnly && (
        <div className={`mt-4 flex-col rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 ${sidebarCollapsed ? "flex lg:hidden" : "flex"}`}>
          <b className="text-sm font-semibold text-[#2E37A4]">7 days to explore</b>
          <span className="my-1.5 text-xs leading-5 text-slate-500">Connect a channel and launch your first workflow.</span>
          <Link className="text-xs font-bold text-[#0F766E] hover:underline" href="/app/billing">
            View plans
          </Link>
        </div>
        )}
        {isOperator && (
          <Link className={`mt-3 px-2 text-xs font-bold text-[#2E37A4] hover:underline ${sidebarCollapsed ? "block lg:hidden" : "block"}`} href="/oem">
            OEM operator panel
          </Link>
        )}
      </aside>

      {/* Main Content Area */}
      <main id="main-content" className="app-main min-w-0 flex-1 px-4 pb-24 sm:px-6 lg:px-8 lg:pb-12">
        <header className="sticky top-0 z-20 -mx-4 mb-4 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="or-compact-control grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 lg:hidden cursor-pointer"
              aria-label="Open navigation"
              aria-controls="workspace-navigation"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-4" />
            </button>
            <Brand compact href="/app" className="lg:hidden shrink-0" />
            <div className="min-w-0 flex items-center gap-2.5">
              <small className="hidden sm:inline text-xs font-bold uppercase tracking-wider text-[#2E37A4]">WORKSPACE</small>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-slate-900">{title}</h1>
              {!isVisitingDoctorOnly && branches.length > 1 && (
                <div className="hidden md:flex items-center gap-1 ml-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
                  <Building2 className="size-3.5 text-[#0F766E] shrink-0" />
                  <select
                    aria-label="Active workspace branch"
                    disabled={branchSwitching}
                    value={activeBranchId || "all"}
                    onChange={(e) => void handleSelectBranch(e.target.value, false)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-sm cursor-pointer max-w-[170px]"
                  >
                    <option value="all">All Branches ({branches.length})</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}{b.id === defaultBranchId ? " ★" : ""}
                      </option>
                    ))}
                  </select>
                  {activeBranchId && activeBranchId !== defaultBranchId && (
                    <button
                      type="button"
                      disabled={branchSwitching}
                      onClick={() => void handleSelectBranch(activeBranchId, true)}
                      title="Set as default branch for team logins"
                      className="text-[10px] font-bold text-[#2E37A4] hover:underline px-1 cursor-pointer"
                    >
                      Set default
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {browserAlertState === "default" && (
              <button
                className="or-compact-control hidden h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 md:flex cursor-pointer"
                onClick={enableBrowserAlerts}
              >
                <BellRing className="size-3.5 text-[#0F766E]" />
                Enable alerts
              </button>
            )}
            {browserAlertState === "denied" && (
              <span className="hidden text-xs text-rose-700 md:inline" title="Allow notifications for this site in your browser settings.">
                Alerts off
              </span>
            )}
            {!isVisitingDoctorOnly && <QuickBookingCalendar />}
            {!isVisitingDoctorOnly && <WhatsAppCostCalculator rates={whatsappRates} variant="header" />}
            {!isVisitingDoctorOnly && (
            <Link className="or-compact-control grid size-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#2E37A4] transition-colors" aria-label="Search patients & directory" href="/app/contacts">
              <Search className="size-4" />
            </Link>
            )}
            <div className="relative">
              <button
                type="button"
                className={`or-compact-control relative grid size-9 place-items-center rounded-lg border bg-white cursor-pointer transition-colors ${
                  critical.length ? "border-rose-300 bg-rose-50 text-rose-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
                aria-label={`${unread} unread notifications`}
                aria-expanded={notificationsOpen}
                aria-haspopup="dialog"
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Bell className="size-4" />
                {unread > 0 && (
                  <i className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[#ef5252] px-1 py-0.5 text-xs leading-none not-italic text-white">
                    {Math.min(unread, 99)}
                  </i>
                )}
              </button>
              {notificationsOpen && (
                <section className="fixed inset-x-4 top-20 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96" role="dialog" aria-label="Notifications">
                  <header className="flex min-h-14 items-center justify-between border-b border-slate-100 px-4 py-3">
                    <div>
                      <b className="block text-sm font-bold text-slate-900">Notifications</b>
                      <span className="text-xs font-medium text-slate-500">{unread ? `${unread} unread update${unread === 1 ? "" : "s"}` : "You are up to date"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {unread > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            setUnread(0);
                            await fetch("/api/notifications", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ all: true }),
                            }).catch(() => null);
                          }}
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-[#0F766E] hover:bg-teal-50 cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <Link className="rounded-lg px-2 py-1.5 text-xs font-bold text-[#2E37A4] hover:bg-indigo-50" href="/app/team" onClick={() => setNotificationsOpen(false)}>
                        View all
                      </Link>
                    </div>
                  </header>
                  {browserAlertState === "default" && (
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-teal-50/80 px-4 py-2.5 text-xs text-teal-900">
                      <div className="flex items-center gap-2">
                        <BellRing className="size-4 shrink-0 text-teal-600" />
                        <span className="font-medium leading-snug">Enable browser notifications for instant clinic updates</span>
                      </div>
                      <button
                        type="button"
                        onClick={enableBrowserAlerts}
                        className="shrink-0 rounded-lg bg-[#0F766E] px-2.5 py-1 text-xs font-bold text-white shadow-xs hover:bg-teal-800 cursor-pointer"
                      >
                        Enable
                      </button>
                    </div>
                  )}
                  {notifications.length ? (
                    <div className="max-h-[min(26rem,calc(100dvh-10rem))] overflow-y-auto divide-y divide-slate-100">
                      {notifications.map((item) => (
                        <Link
                          key={item.id}
                          href={notificationHref(item.href)}
                          onClick={async () => {
                            setNotificationsOpen(false);
                            if (unread > 0) setUnread((prev) => Math.max(0, prev - 1));
                            await fetch("/api/notifications", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: item.id }),
                            }).catch(() => null);
                          }}
                          className="group flex items-start gap-3 px-4 py-3 hover:bg-slate-50/90 transition-colors"
                        >
                          <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl text-xs font-bold ${item.priority === "urgent" ? "bg-rose-100 text-rose-700" : "bg-sky-100 text-sky-700"}`}>
                            {item.priority === "urgent" ? "!" : "i"}
                          </span>
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-xs font-bold text-slate-900 group-hover:text-[#2E37A4]">{item.title}</b>
                            {item.body && <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">{item.body}</span>}
                            <small className="mt-1 block text-[11px] font-medium text-slate-500">
                              {notificationTime(item.created_at)} · {item.priority === "urgent" ? "Needs action" : "Update"}
                            </small>
                          </span>
                          <span className="mt-1 shrink-0 text-xs font-bold text-[#0F766E]">Open</span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="px-4 py-8 text-center">
                      <Bell className="mx-auto size-6 text-slate-400" />
                      <b className="mt-2 block text-sm font-bold text-slate-900">No unread notifications</b>
                      <span className="mt-1 block text-xs text-slate-500">New clinic updates will appear here.</span>
                    </div>
                  )}
                </section>
              )}
            </div>
            <div className="relative">
              <button className="or-compact-control grid size-9 place-items-center rounded-lg bg-gradient-to-br from-[#2E37A4] to-[#0F766E] text-sm font-bold text-white shadow-xs cursor-pointer" aria-label="Open account menu" aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}>
                {email.slice(0, 1).toUpperCase()}
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-11 z-50 flex w-60 flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-2xl">
                  <span className="text-xs text-slate-500">Signed in as</span>
                  <b className="truncate text-slate-900 mb-1">{email}</b>
                  <Link className="rounded-lg px-2.5 py-2 font-semibold text-[#2E37A4] hover:bg-[#EEF0FA]" href="/app/settings" onClick={() => setAccountOpen(false)}>
                    Business setup
                  </Link>
                  {!isVisitingDoctorOnly && (
                    <Link
                      className="rounded-lg px-2.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      href="/app/billing"
                      onClick={() => setAccountOpen(false)}
                    >
                      <CreditCard className="size-3.5 text-[#0F766E]" />
                      Manage subscription
                    </Link>
                  )}
                  {!isVisitingDoctorOnly && (
                    <button
                      type="button"
                      className="rounded-lg px-2.5 py-2 text-left font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-2"
                      onClick={() => {
                        setAccountOpen(false);
                        window.dispatchEvent(new Event("omnirelay:start-tour"));
                      }}
                    >
                      <BookOpen className="size-3.5 text-[#2E37A4]" />
                      Take a tour
                    </button>
                  )}
                  <button
                    type="button"
                    className="rounded-lg px-2.5 py-2 text-left font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-2"
                    onClick={() => {
                      setAccountOpen(false);
                      window.dispatchEvent(new Event("synthycon:open-pwa-install"));
                    }}
                  >
                    <Download className="size-3.5 text-[#0F766E]" />
                    Install App
                  </button>
                  <button className="rounded-lg px-2.5 py-2 text-left font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 cursor-pointer" onClick={signOut} disabled={signingOut}>
                    {signingOut ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {trialBanner && (
          <section
            className={`mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-2xs ${
              trialBanner.level === "expired" || trialBanner.level === "past_due"
                ? "border-rose-200 bg-rose-50/95 text-rose-950"
                : trialBanner.level === "cancelling"
                  ? "border-amber-200 bg-amber-50/95 text-amber-950"
                  : "border-indigo-200 bg-indigo-50/90 text-indigo-950"
            }`}
            role="status"
          >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span
                className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                  trialBanner.level === "expired" || trialBanner.level === "past_due"
                    ? "bg-rose-600 text-white"
                    : trialBanner.level === "cancelling"
                      ? "bg-amber-600 text-white"
                      : "bg-[#2E37A4] text-white"
                }`}
              >
                {trialBanner.level === "past_due"
                  ? "Payment Due"
                  : trialBanner.level === "expired"
                    ? "Action Needed"
                    : trialBanner.level === "cancelling"
                      ? "Auto-Debit Off"
                      : "7-Day Trial"}
              </span>
              <b className="min-w-0 break-words text-xs font-bold">{trialBanner.title}</b>
              <span
                className={`min-w-0 text-xs opacity-85 ${
                  trialBanner.level === "past_due" || trialBanner.level === "expired"
                    ? "w-full leading-snug md:w-auto md:truncate"
                    : "truncate max-md:hidden"
                }`}
                title={trialBanner.detail}
              >
                {trialBanner.detail}
              </span>
            </div>
            <Link
              href={trialBanner.href}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition whitespace-nowrap ${
                trialBanner.level === "expired" || trialBanner.level === "past_due"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : trialBanner.level === "cancelling"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-[#2E37A4] hover:bg-[#232a82]"
              }`}
            >
              {trialBanner.level === "past_due"
                ? "Pay Now / Fix Mandate"
                : trialBanner.level === "expired"
                  ? "Activate Plan"
                  : trialBanner.level === "cancelling"
                    ? "View Billing"
                    : "Choose / Activate Plan"}
            </Link>
          </section>
        )}

        {voiceAlertBanner && (
          <section
            className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 shadow-xs ${
              voiceAlertBanner.level === "critical"
                ? "border-rose-200 bg-rose-50/95 text-rose-950"
                : "border-amber-200 bg-amber-50/95 text-amber-950"
            }`}
            role="status"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                    voiceAlertBanner.level === "critical"
                      ? "bg-rose-600 text-white"
                      : "bg-amber-600 text-white"
                  }`}
                >
                  {voiceAlertBanner.level === "critical" ? "Voice Paused" : "Low Quota Alert"}
                </span>
                <b className="text-sm font-bold">{voiceAlertBanner.title}</b>
              </div>
              <p className="mt-1 text-xs leading-relaxed opacity-90">{voiceAlertBanner.detail}</p>
            </div>
            <Link
              href={voiceAlertBanner.href}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition ${
                voiceAlertBanner.level === "critical"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              Recharge Wallet
            </Link>
          </section>
        )}

        {kycBanner && (
          <section
            className={`mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-2xs ${
              kycBanner.level === "critical"
                ? "border-rose-200 bg-rose-50/95 text-rose-950"
                : "border-teal-200 bg-teal-50/90 text-teal-950"
            }`}
            role="status"
          >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span
                className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                  kycBanner.level === "critical" ? "bg-rose-600 text-white" : "bg-[#0F766E] text-white"
                }`}
              >
                KYC Compliance
              </span>
              <b className="min-w-0 break-words text-xs font-bold">{kycBanner.title}</b>
              <span
                className={`min-w-0 text-xs opacity-85 ${
                  kycBanner.level === "critical"
                    ? "w-full leading-snug md:w-auto md:truncate"
                    : "truncate max-md:hidden"
                }`}
                title={kycBanner.detail}
              >
                {kycBanner.detail}
              </span>
            </div>
            <Link
              href={kycBanner.href}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition whitespace-nowrap ${
                kycBanner.level === "critical" ? "bg-rose-600 hover:bg-rose-700" : "bg-[#0F766E] hover:bg-[#0b5c55]"
              }`}
            >
              Verify Clinic
            </Link>
          </section>
        )}

        {critical.length > 0 && dismissedCriticalId !== critical[0].id && (
          <section className="sticky top-2 z-30 mb-5 grid grid-cols-[2.4rem_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-2xl border border-[#efb2ac] bg-[linear-gradient(100deg,#fff8f6,#fff1ef)] p-4 shadow-[0_15px_32px_rgba(145,48,37,.12)] max-sm:grid-cols-[2.2rem_minmax(0,1fr)_auto]" role="alert" aria-live="assertive">
            <i className="grid size-9 place-items-center rounded-xl bg-[#d74747] text-lg font-black not-italic text-white">!</i>
            <div className="flex min-w-0 flex-col gap-1">
              <small className="text-xs font-black tracking-[.12em] text-[#a72e2e]">ACTION NEEDS ATTENTION</small>
              <b className="text-sm">{critical[0].title}</b>
              <span className="truncate text-sm leading-5 text-[#6f4b4b] max-sm:whitespace-normal">{critical[0].body}</span>
              {critical.length > 1 && (
                <em className="text-xs font-black not-italic text-[#a72e2e]">
                  +{critical.length - 1} more unresolved action{critical.length > 2 ? "s" : ""}
                </em>
              )}
            </div>
            <Link className="min-h-11 rounded-xl bg-[linear-gradient(120deg,#bd4847,#92343b)] px-4 py-3 text-sm font-black text-white max-sm:col-span-full max-sm:text-center" href={critical[0].href === "/app/action-centre" ? "/app/action-centre#priority-review-queue" : critical[0].href ?? "/app/action-centre"}>
              Review
            </Link>
            <button type="button" className="grid size-11 place-items-center rounded-lg border border-[#e6a0a0] bg-white text-[#8b3b3b] cursor-pointer" onClick={() => dismissCritical(critical[0].id)} aria-label="Dismiss this alert">
              <X className="size-4" />
            </button>
          </section>
        )}

        {resumeOnboarding && !resumeOverlayOpen && (
          <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#18bfc5]/40 bg-teal-50/70 px-4 py-3 text-teal-950 shadow-2xs">
            <div className="min-w-0">
              <b className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                {resumeOnboarding.initialState?.status === "deferred_integrations"
                  ? "Finish Clinic Setup · 1 Step Remaining"
                  : "Resume Clinic Onboarding"}
              </b>
              <p className="mt-0.5 text-xs text-slate-700">
                {resumeOnboarding.initialState?.status === "deferred_integrations"
                  ? "Connect your clinic's WhatsApp number so automated booking confirmations & Care Pass dispatch live."
                  : "Pick up right where you left off to configure your doctors, payments, Maya AI, and trial activation."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResumeOverlayOpen(true)}
              className="shrink-0 rounded-xl bg-[#2E37A4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242c8a] transition cursor-pointer"
            >
              Resume Setup
            </button>
          </section>
        )}

        {children}
        {resumeOnboarding && resumeOverlayOpen && (
          <FloatingOnboardingModal
            mode="resume_overlay"
            organizationId={resumeOnboarding.organizationId}
            initialState={resumeOnboarding.initialState}
            initialPlan={resumeOnboarding.planId}
            planPreselected={Boolean(
              resumeOnboarding.initialState?.status === "deferred_integrations" ||
              resumeOnboarding.initialState?.plan_preselected
            )}
            initialDoctorCount={resumeOnboarding.doctorCount}
            initialPaymentSummary={resumeOnboarding.paymentSummary}
            initialWhatsappConnected={resumeOnboarding.whatsappConnected}
            initialWhatsappStatus={resumeOnboarding.whatsappStatus}
            initialWhatsappDisplayAddress={resumeOnboarding.whatsappDisplayAddress}
            initialWhatsappPhoneNumberId={resumeOnboarding.whatsappPhoneNumberId}
            initialWhatsappLastError={resumeOnboarding.whatsappLastError}
            metaAppId={resumeOnboarding.metaAppId}
            metaConfigId={resumeOnboarding.metaConfigId}
            assignedVirtualNumber={resumeOnboarding.assignedVirtualNumber}
            onCloseOverlay={() => setResumeOverlayOpen(false)}
          />
        )}
        <div data-tour="guide"><SynthyconGuide copilotAllowed={copilotAllowed} /></div>
        <ProductTour />
        {paletteOpen && (
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            items={activeNav.flatMap((group) =>
              group.items.map(([label, href]) => ({
                label,
                href,
                group: group.label,
                keywords:
                  href.includes("reviews")
                    ? "geo aeo chatgpt gemini perplexity google maps reviews"
                    : href.includes("reports")
                      ? "weekly monthly quarterly executive brief pdf"
                      : "",
              }))
            )}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar: Thumb-reach ergonomics for phone screens */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md shadow-[0_-4px_20px_rgba(15,23,42,0.06)] lg:hidden" aria-label="Mobile quick navigation">
        <Link href="/app" className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${pathname === "/app" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"}`}>
          <House className="size-5" />
          <span className="mt-0.5">Overview</span>
        </Link>
        <Link href="/app/analytics" className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${pathname === "/app/analytics" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"}`}>
          <LineChart className="size-5" />
          <span className="mt-0.5">Analytics</span>
        </Link>
        <Link href="/app/appointments" className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${pathname === "/app/appointments" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"}`}>
          <CalendarDays className="size-5" />
          <span className="mt-0.5">Visits</span>
        </Link>
        <Link href="/app/action-centre" className={`relative flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${pathname === "/app/action-centre" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"}`}>
          <CircleAlert className="size-5" />
          <span className="mt-0.5">Alerts</span>
          {critical.length > 0 && <span className="absolute right-2 top-1 grid min-w-4 place-items-center rounded-full bg-[#d74747] px-1 text-xs font-bold text-white">{critical.length}</span>}
        </Link>
        <button type="button" onClick={() => setMobileNavOpen(true)} className="flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold text-slate-600 hover:text-[#2E37A4] transition-colors cursor-pointer" aria-label="Open full workspace navigation">
          <Menu className="size-5" />
          <span className="mt-0.5">Menu</span>
        </button>
      </nav>
    </div>
  );
}
