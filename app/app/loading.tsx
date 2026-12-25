export default function Loading() {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 pb-12 animate-pulse">
      {/* Light Preclinic Skeleton for Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-2xs">
        <div className="flex flex-col gap-2.5 flex-1">
          <div className="h-5 w-32 rounded-full bg-slate-100"></div>
          <div className="h-7 w-3/4 max-w-md rounded-lg bg-slate-200/80"></div>
          <div className="h-4 w-full max-w-2xl rounded bg-slate-100 mt-1"></div>
        </div>
        <div className="h-10 w-36 rounded-xl bg-slate-100"></div>
      </div>

      {/* Skeletons for Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col gap-3">
            <div className="h-4 w-24 rounded bg-slate-100"></div>
            <div className="h-8 w-16 rounded-lg bg-slate-200/70"></div>
            <div className="h-3 w-32 rounded bg-slate-100 mt-1"></div>
          </div>
        ))}
      </div>

      {/* Skeleton for Main Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 mt-1">
        <div className="flex items-center justify-between mb-5">
          <div className="h-6 w-48 rounded bg-slate-100"></div>
          <div className="h-8 w-24 rounded bg-slate-100"></div>
        </div>
        <div className="flex flex-col gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 w-full rounded-lg bg-slate-50 border border-slate-100"></div>
          ))}
        </div>
      </div>
    </div>
  );
}
