export default function ClinicOperationsLoading() {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 pb-12 animate-pulse">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="h-7 w-60 rounded-lg bg-slate-200/80" />
        <div className="flex gap-2">
          <div className="h-10 w-32 rounded-xl bg-slate-100" />
          <div className="h-10 w-40 rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-slate-50 border border-slate-100" />
        ))}
      </div>
    </div>
  );
}
