"use client";

interface WorkspaceHeaderProps {
  indexing: boolean;
  approved: number;
  indexApprovedKnowledge: () => void;
  setShowForm: (val: boolean) => void;
}

export function WorkspaceHeader({
  indexing, approved, indexApprovedKnowledge, setShowForm
}: WorkspaceHeaderProps) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between mb-4">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#2E37A4] uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
          RAG KNOWLEDGE WORKSPACE
        </span>
        <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Teach the agent what is true.
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 font-medium">
          Add only approved clinic information. Synthycon will use this controlled library for grounded answers, while appointments and prices continue to come directly from the booking system.
        </p>
      </div>
      
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <button className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer" type="button" disabled={indexing||approved===0} onClick={()=>void indexApprovedKnowledge()}>
          {indexing ? "Indexing changed knowledge…" : "Index changed knowledge"}
        </button>
        <button className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#2E37A4] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#232a82] cursor-pointer" onClick={()=>setShowForm(true)}>
          + Add knowledge
        </button>
      </div>
    </section>
  );
}
