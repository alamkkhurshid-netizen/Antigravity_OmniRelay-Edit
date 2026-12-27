export default function ConversationsLoading() {
  return (
    <div className="grid h-[calc(100dvh-6rem)] grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)_300px] gap-3 animate-pulse">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="h-10 rounded-xl bg-slate-100" />
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-slate-50 border border-slate-100" />
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="space-y-3 my-auto">
          <div className="h-14 w-3/4 rounded-2xl bg-slate-50" />
          <div className="h-14 w-2/3 ml-auto rounded-2xl bg-slate-100" />
          <div className="h-12 w-1/2 rounded-2xl bg-slate-50" />
        </div>
        <div className="h-14 rounded-xl bg-slate-100" />
      </div>
      <div className="hidden lg:block rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="h-16 rounded-xl bg-slate-100" />
        <div className="h-32 rounded-xl bg-slate-50" />
        <div className="h-32 rounded-xl bg-slate-50" />
      </div>
    </div>
  );
}
