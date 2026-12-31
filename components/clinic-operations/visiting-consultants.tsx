import React, { useState } from "react";
import { Trash2, Pencil } from "lucide-react";
import { RegisteredConsultant, RosterRow, ClinicLocation } from "@/app/app/clinic-operations/types";
import { EditDoctorModal } from "./edit-doctor-modal";

export function VisitingConsultants({
  filteredConsultants,
  visibleRoster,
  searchQuery,
  setSearchQuery,
  jumpToShiftDay,
  dayInfo,
  deleteDoctor,
  updateDoctor,
  locations = [],
}: {
  filteredConsultants: RegisteredConsultant[];
  visibleRoster: RosterRow[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  jumpToShiftDay: (weekday: number) => void;
  dayInfo: { weekdayName: string };
  deleteDoctor?: (id: string, name: string) => Promise<any> | void;
  updateDoctor?: (id: string, payload: any) => Promise<any> | void;
  locations?: ClinicLocation[];
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingDoctor, setEditingDoctor] = useState<RegisteredConsultant | null>(null);

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to remove ${name} from this clinic? Their shifts and future bookings will be discontinued.`)) {
      return;
    }
    if (deleteDoctor) {
      setDeletingId(id);
      try {
        await deleteDoctor(id, name);
      } finally {
        setDeletingId(null);
      }
    }
  };

  return (
    <section className="grid gap-5">
      {filteredConsultants.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
          <p className="text-base font-bold text-slate-700">
            No visiting consultants match &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-3 text-xs font-bold text-teal-600 hover:underline"
          >
            Clear search filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredConsultants.map((doc) => {
            const isVisitingOnSelectedDate = visibleRoster.some(
              (r) => r.doctor.toLowerCase() === doc.name.toLowerCase()
            );
            return (
              <article
                key={doc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-400 to-blue-500" />
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {doc.name}
                      </h3>
                      {doc.qualifications && (
                        <div className="text-xs text-slate-600 font-medium mt-0.5">
                          {doc.qualifications}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span className="inline-block rounded-md bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 border border-teal-200">
                          {doc.specialization}
                        </span>
                        {typeof doc.displayPriority === "number" && doc.displayPriority <= 25 && (
                          <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800 border border-amber-200">
                            {doc.displayPriority <= 10 ? "⭐ Featured #1" : "⬆️ Promoted OPD"}
                          </span>
                        )}
                        {typeof doc.displayPriority === "number" && doc.displayPriority >= 300 && (
                          <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                            Overflow Rank
                          </span>
                        )}
                        {doc.experienceYears !== null && doc.experienceYears !== undefined && (
                          <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                            {doc.experienceYears} yrs exp
                          </span>
                        )}
                        {(doc.docCode || doc.registrationNumber) ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-mono font-semibold border ${
                              /^TEMP-/i.test(String(doc.docCode || ""))
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : doc.claimStatus === "claimed"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-indigo-50 text-indigo-800 border-indigo-200"
                            }`}
                            title="Canonical Doctor ID (Medical Registration Number)"
                          >
                            ID: {doc.docCode || doc.registrationNumber}
                            {/^TEMP-/i.test(String(doc.docCode || ""))
                              ? " · Reg Pending"
                              : doc.claimStatus === "claimed"
                              ? " · Connected"
                              : " · Unclaimed"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            Reg Missing
                          </span>
                        )}
                      </div>
                    </div>
                    {isVisitingOnSelectedDate ? (
                      <span className="rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 text-xs font-extrabold flex items-center gap-1 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Visiting {dayInfo.weekdayName.slice(0, 3)}
                      </span>
                    ) : (
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600 shrink-0">
                        {doc.chambers[0] || "Chamber"}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">📞 Phone:</span>
                      <span className="font-semibold text-slate-800">
                        {doc.phone || (
                          <em className="text-slate-400">Not recorded</em>
                        )}
                      </span>
                      {doc.queueEnabled && (
                        <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded font-bold">
                          WhatsApp Active
                        </span>
                      )}
                    </div>
                    {doc.email && (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">✉️ Email:</span>
                        <span className="font-medium text-slate-700 truncate">
                          {doc.email}
                        </span>
                      </div>
                    )}
                    {doc.languages && doc.languages.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">🗣️ Languages:</span>
                        <span className="font-medium text-slate-700 truncate">
                          {doc.languages.join(", ")}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">🏥 Chamber(s):</span>
                      <span className="font-medium text-slate-800">
                        {doc.chambers.join(", ")}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Weekly Recurring Shifts ({doc.shifts.length})
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingDoctor(doc)}
                        className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline"
                      >
                        Edit Timings
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {doc.shifts.length === 0 ? (
                        <span className="text-xs text-slate-400 italic">
                          No recurring shift days configured
                        </span>
                      ) : (
                        doc.shifts.map((shift) => (
                          <button
                            key={shift.id}
                            type="button"
                            onClick={() => jumpToShiftDay(shift.weekday)}
                            className="group flex items-center gap-1.5 rounded-lg bg-slate-50 hover:bg-teal-50 hover:border-teal-300 border border-slate-200 px-2.5 py-1.5 text-xs transition-colors text-left"
                            title={`Jump to next ${shift.dayLabel} roster`}
                          >
                            <b className="text-slate-900 group-hover:text-teal-800">
                              {shift.dayLabel}
                            </b>
                            <span className="text-slate-600">
                              {shift.startTime}–{shift.endTime}
                            </span>
                            <span className="text-xs text-teal-700 font-semibold">
                              ({shift.chamber})
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingDoctor(doc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100 transition-colors cursor-pointer"
                      title={`Edit ${doc.name} timings, chamber, and credentials`}
                    >
                      <Pencil className="size-3" />
                      <span>Edit Timings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id, doc.name)}
                      disabled={deletingId === doc.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                      title={`Remove ${doc.name} from clinic`}
                    >
                      <Trash2 className="size-3" />
                      <span>{deletingId === doc.id ? "Removing…" : "Remove"}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400 font-medium">
                      {doc.shifts.length} shift{doc.shifts.length === 1 ? "" : "s"}
                    </span>
                    {doc.shifts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => jumpToShiftDay(doc.shifts[0].weekday)}
                        className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline"
                      >
                        View {doc.shifts[0].dayLabel} ➔
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingDoctor && (
        <EditDoctorModal
          doctor={editingDoctor}
          locations={locations}
          onClose={() => setEditingDoctor(null)}
          onSave={async (id, payload) => {
            if (updateDoctor) {
              await updateDoctor(id, payload);
            }
          }}
        />
      )}
    </section>
  );
}
