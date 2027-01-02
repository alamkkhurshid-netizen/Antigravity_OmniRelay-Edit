"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CreditCard, Layers3, ReceiptText, Wallet } from "lucide-react";

type BillingTabKey = "overview" | "plans" | "usage" | "invoices";

export function BillingTabs({
  defaultTab = "overview",
  plansCount,
  invoicesCount,
  overviewContent,
  plansContent,
  usageContent,
  invoicesContent,
}: {
  defaultTab?: BillingTabKey;
  plansCount: number;
  invoicesCount: number;
  overviewContent: ReactNode;
  plansContent: ReactNode;
  usageContent: ReactNode;
  invoicesContent: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<BillingTabKey>(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const tabs: Array<{ key: BillingTabKey; label: string; icon: typeof Wallet; badge?: number }> = [
    { key: "overview", label: "Overview & Wallet", icon: Wallet },
    { key: "plans", label: "Plans & GEO Add-On", icon: Layers3, badge: plansCount },
    { key: "usage", label: "Usage & Rate Cards", icon: CreditCard },
    { key: "invoices", label: "Invoices & Notices", icon: ReceiptText, badge: invoicesCount },
  ];

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Billing sections"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? "bg-[#2E37A4] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" && <div className="space-y-6">{overviewContent}</div>}
      {activeTab === "plans" && <div className="space-y-6">{plansContent}</div>}
      {activeTab === "usage" && <div className="space-y-6">{usageContent}</div>}
      {activeTab === "invoices" && <div className="space-y-6">{invoicesContent}</div>}
    </div>
  );
}
