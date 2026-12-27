export default function AppointmentsLoading() {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 pb-12 animate-pulse">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="h-7 w-64 rounded-lg bg-slate-200/80" />
        <div className="flex gap-2">
          <div className="h-10 w-28 rounded-xl bg-slate-100" />
          <div className="h-10 w-36 rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-slate-50 border border-slate-100" />
          ))}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-6 w-40 rounded bg-slate-100" />
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-50" />
          ))}
        </div>
      </div>
    </div>
  );
}
