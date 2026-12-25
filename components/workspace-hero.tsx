import React from "react";

interface WorkspaceHeroProps {
  title: React.ReactNode;
  subtitle: React.ReactNode;
  tag?: string;
  action?: React.ReactNode;
}

export function WorkspaceHero({ title, subtitle, tag, action }: WorkspaceHeroProps) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-2xl">
        {tag && (
          <span className="inline-flex items-center gap-2 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#2E37A4] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
            {tag}
          </span>
        )}
        <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-snug">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 font-medium flex items-center flex-wrap gap-2">
          {subtitle}
        </p>
      </div>
      
      {action && (
        <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
          {action}
        </div>
      )}
    </section>
  );
}
