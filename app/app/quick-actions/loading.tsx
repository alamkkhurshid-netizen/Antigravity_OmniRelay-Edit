export default function QuickActionsLoading() {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 pb-12 animate-pulse">
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="h-4 w-36 rounded-full bg-slate-100" />
          <div className="h-7 w-72 rounded-lg bg-slate-200/80" />
        </div>
        <div className="h-10 w-40 rounded-xl bg-slate-100" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-5 w-44 rounded bg-slate-100" />
          <div className="h-11 rounded-xl bg-slate-50" />
          <div className="h-11 rounded-xl bg-slate-50" />
        </div>
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-5 w-40 rounded bg-slate-100" />
          <div className="h-24 rounded-xl bg-slate-50" />
          <div className="h-10 w-36 rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-36 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="h-5 w-32 rounded bg-slate-100" />
            <div className="h-4 w-full rounded bg-slate-50" />
            <div className="h-9 w-28 rounded-xl bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
