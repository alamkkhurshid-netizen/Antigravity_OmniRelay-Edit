export default function ContactsLoading() {
  return (
    <div className="mx-auto grid max-w-7xl gap-4 pb-12 animate-pulse">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-52 rounded-lg bg-slate-200/80" />
          <div className="h-4 w-80 rounded bg-slate-100" />
        </div>
        <div className="h-10 w-64 rounded-xl bg-slate-100" />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="h-14 w-full rounded-xl bg-slate-50 border border-slate-100" />
        ))}
      </div>
    </div>
  );
}
