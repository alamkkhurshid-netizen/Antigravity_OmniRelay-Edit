import { Agent } from "@/app/app/agents/types";

interface KnowledgeMetricsProps {
  documentsCount: number;
  approved: number;
  pending: number;
  activeAgent?: Agent;
}

export function KnowledgeMetrics({ documentsCount, approved, pending, activeAgent }: KnowledgeMetricsProps) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <span className="block text-xs font-semibold text-slate-600">Knowledge items</span>
        <b className="mt-2 block text-2xl font-extrabold tracking-tight text-slate-900">{documentsCount}</b>
        <small className="mt-1 block text-xs font-medium text-slate-500">Workspace-owned sources</small>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <span className="block text-xs font-semibold text-slate-600">Approved</span>
        <b className="mt-2 block text-2xl font-extrabold tracking-tight text-slate-900">{approved}</b>
        <small className="mt-1 block text-xs font-medium text-slate-500">Eligible for agent answers</small>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <span className="block text-xs font-semibold text-slate-600">Awaiting indexing</span>
        <b className="mt-2 block text-2xl font-extrabold tracking-tight text-slate-900">{pending}</b>
        <small className="mt-1 block text-xs font-medium text-slate-500">Runs after model connection</small>
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <span className="block text-xs font-semibold text-slate-600">Agent status</span>
        <b className="mt-2 block text-2xl font-extrabold tracking-tight capitalize text-slate-900">
          {activeAgent?.status ?? "Training"}
        </b>
        <small className="mt-1 block text-xs font-medium text-slate-500">
          {activeAgent?.name ?? "Appointment Concierge"}
        </small>
      </article>
    </section>
  );
}
