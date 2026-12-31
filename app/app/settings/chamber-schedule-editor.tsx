"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DoctorRosterImportModal } from "@/components/doctor-roster-import-modal";
import { CalendarScheduleVector } from "@/components/icons/MedicalVectors";
import {
  SettingsCard,
  StatusPill,
  settingsInputCls,
  settingsLabelCls,
  settingsPrimaryBtnCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

type Resource={id:string;name:string};
type Location={id?:string;name:string};
type Service={id?:string;name:string;duration_minutes:number;buffer_minutes?:number;price_paise?:number|null};
type Assignment={id:string;resource_id:string;location_id:string;active:boolean;effective_from:string;effective_to:string|null;booking_window_days:number};
type PaymentMode="pay_at_location"|"full_online"|"deposit_online";
type AssignmentService={assignment_id:string;service_id:string;active:boolean;duration_minutes:number|null;buffer_minutes:number|null;price_paise:number|null;payment_mode:PaymentMode;allowed_payment_modes?:PaymentMode[];deposit_paise:number|null};
type Session={id?:string;resource_id:string;location_id:string|null;weekday:number;start_time:string;end_time:string;slot_interval_minutes:number};

const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const today=new Date().toISOString().slice(0,10);

export function ChamberScheduleEditor({organizationId,resources,locations,services,assignments,assignmentServices,chamberRules,paymentGateway,calendarConnections,category}:{
  organizationId:string;resources:Resource[];locations:Location[];services:Service[];
  assignments:Assignment[];assignmentServices:AssignmentService[];chamberRules:Session[];
  paymentGateway:{provider:string;status:string;account_label:string|null;last_verified_at:string|null}|null;
  calendarConnections?:Array<{resource_id:string|null;expires_at:string}>;
  category: string;
}) {
  const savedLocations=locations.filter((item):item is Location&{id:string}=>Boolean(item.id));
  const [resourceId,setResourceId]=useState(resources[0]?.id??"");
  const [locationId,setLocationId]=useState(savedLocations[0]?.id??"");
  const selected=assignments.find((item)=>item.resource_id===resourceId&&item.location_id===locationId);
  const initialServices=useMemo(()=>services.map((service)=>{
    const row=assignmentServices.find((item)=>item.assignment_id===selected?.id&&item.service_id===service.id);
    return {service_id:service.id??"",active:row?.active??Boolean(selected),duration_minutes:row?.duration_minutes??service.duration_minutes,buffer_minutes:row?.buffer_minutes??service.buffer_minutes??0,price_paise:row?.price_paise??service.price_paise??null,payment_mode:row?.payment_mode??"pay_at_location" as PaymentMode,allowed_payment_modes:row?.allowed_payment_modes?.length?row.allowed_payment_modes:[row?.payment_mode??"pay_at_location"],deposit_paise:row?.deposit_paise??null};
  }),[assignmentServices,selected,services]);
  const initialSessions=useMemo(()=>chamberRules.filter((item)=>item.resource_id===resourceId&&item.location_id===locationId).map((item)=>({...item,start_time:item.start_time.slice(0,5),end_time:item.end_time.slice(0,5)})),[chamberRules,locationId,resourceId]);
  const [active,setActive]=useState(selected?.active??true);
  const [effectiveFrom,setEffectiveFrom]=useState(selected?.effective_from??today);
  const [effectiveTo,setEffectiveTo]=useState(selected?.effective_to??"");
  const [bookingWindow,setBookingWindow]=useState(selected?.booking_window_days??60);
  const [serviceRows,setServiceRows]=useState(initialServices);
  const [sessions,setSessions]=useState<Session[]>(initialSessions);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");

  function load(resource:string,location:string) {
    const assignment=assignments.find((item)=>item.resource_id===resource&&item.location_id===location);
    setResourceId(resource);setLocationId(location);setActive(assignment?.active??true);
    setEffectiveFrom(assignment?.effective_from??today);setEffectiveTo(assignment?.effective_to??"");
    setBookingWindow(assignment?.booking_window_days??60);
    setServiceRows(services.map((service)=>{
      const row=assignmentServices.find((item)=>item.assignment_id===assignment?.id&&item.service_id===service.id);
      return {service_id:service.id??"",active:row?.active??Boolean(assignment),duration_minutes:row?.duration_minutes??service.duration_minutes,buffer_minutes:row?.buffer_minutes??service.buffer_minutes??0,price_paise:row?.price_paise??service.price_paise??null,payment_mode:row?.payment_mode??"pay_at_location" as PaymentMode,allowed_payment_modes:row?.allowed_payment_modes?.length?row.allowed_payment_modes:[row?.payment_mode??"pay_at_location"],deposit_paise:row?.deposit_paise??null};
    }));
    setSessions(chamberRules.filter((item)=>item.resource_id===resource&&item.location_id===location).map((item)=>({...item,start_time:item.start_time.slice(0,5),end_time:item.end_time.slice(0,5)})));
    setMessage("");
  }
  function patchService(index:number,patch:Partial<(typeof serviceRows)[number]>) {
    setServiceRows((rows)=>rows.map((row,i)=>i===index?{...row,...patch}:row));
  }
  function togglePayment(index:number,mode:PaymentMode) {
    setServiceRows((rows)=>rows.map((row,i)=>{
      if(i!==index)return row;
      const current=row.allowed_payment_modes??[row.payment_mode];
      const allowed=current.includes(mode)?current.filter((item)=>item!==mode):[...current,mode];
      if(!allowed.length)return row;
      const payment_mode:PaymentMode=allowed.includes("pay_at_location")?"pay_at_location":allowed[0];
      return {...row,allowed_payment_modes:allowed,payment_mode,deposit_paise:allowed.includes("deposit_online")?row.deposit_paise:null};
    }));
  }
  function patchSession(index:number,patch:Partial<Session>) {
    setSessions((rows)=>rows.map((row,i)=>i===index?{...row,...patch}:row));
  }
  async function save() {
    if(!resourceId||!locationId){setMessage("Select a provider and saved chamber.");return}
    if(!serviceRows.some((item)=>item.active)){setMessage("Enable at least one service for this chamber.");return}
    if(serviceRows.some((item)=>item.active&&!(item.allowed_payment_modes?.length))){setMessage("Choose at least one payment option for every active service.");return}
    if(serviceRows.some((item)=>item.active&&item.allowed_payment_modes?.includes("deposit_online")&&(!item.deposit_paise||item.deposit_paise<1))){setMessage("Enter a valid online deposit amount.");return}
    if(!sessions.length){setMessage("Add at least one weekly session.");return}
    if(sessions.some((item)=>item.end_time<=item.start_time)){setMessage("Every session must end after it starts.");return}
    setBusy(true);setMessage("");
    try {
      const {data,error}=await createClient().rpc("save_provider_chamber_schedule",{
        p_organization_id:organizationId,p_resource_id:resourceId,p_location_id:locationId,p_active:active,
        p_effective_from:effectiveFrom,p_effective_to:effectiveTo||null,p_booking_window_days:bookingWindow,
        p_services:serviceRows,p_sessions:sessions.map(({weekday,start_time,end_time,slot_interval_minutes})=>({weekday,start_time,end_time,slot_interval_minutes}))
      });
      if(error) throw error;
      if(!data) throw new Error("The chamber schedule was not confirmed. Please try again.");
      setMessage(`${category==="Healthcare"?"Chamber":"Location"} schedule saved. Your details remain on screen, and public booking now uses these dates, services, fees and sessions.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Unable to save the ${category==="Healthcare"?"chamber":"location"} schedule.`);
    } finally {
      setBusy(false);
    }
  }

  const paymentsReady=paymentGateway?.status==="test"||paymentGateway?.status==="live";
  const doctorCalendar = calendarConnections?.find(c => c.resource_id === resourceId);

  return (
    <SettingsCard
      id="chamber-schedules"
      eyebrow={category === "Healthcare" ? "DOCTOR–CHAMBER SCHEDULING" : "PROVIDER SCHEDULING"}
      title="Set where and when each provider works"
      subtitle={`Each ${category === "Healthcare" ? "chamber" : "location"} can have its own services, fees, dates and multiple daily sessions.`}
      icon={<CalendarScheduleVector className="h-5 w-5" />}
      status={<StatusPill tone="indigo">Live booking rules</StatusPill>}
      action={
        category === "Healthcare" ? (
          <DoctorRosterImportModal
            triggerClassName="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition cursor-pointer"
            triggerLabel="Bulk Import CSV"
          />
        ) : undefined
      }
    >
      {!resources.length || !savedLocations.length ? (
        <p className="text-xs text-slate-500">
          Save a provider and at least one {category === "Healthcare" ? "chamber" : "location"} before configuring schedules.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <label className={settingsLabelCls}>
              Provider
              <select className={settingsInputCls} value={resourceId} onChange={(e) => load(e.target.value, locationId)}>
                {resources.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className={settingsLabelCls}>
              {category === "Healthcare" ? "Chamber" : "Location"}
              <select className={settingsInputCls} value={locationId} onChange={(e) => load(resourceId, e.target.value)}>
                {savedLocations.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className={settingsLabelCls}>
              Booking window
              <select className={settingsInputCls} value={bookingWindow} onChange={(e) => setBookingWindow(Number(e.target.value))}>
                {[14, 30, 60, 90, 180].map((item) => (
                  <option value={item} key={item}>{item} days</option>
                ))}
              </select>
            </label>
            <label className={settingsLabelCls}>
              Effective from
              <input className={settingsInputCls} type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
            </label>
            <label className={settingsLabelCls}>
              Effective until
              <input className={settingsInputCls} type="date" min={effectiveFrom} value={effectiveTo} onChange={(e) => setEffectiveTo(e.target.value)} />
            </label>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                Accept bookings at this {category === "Healthcare" ? "chamber" : "location"}
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">GOOGLE CALENDAR</span>
                <b className="block text-xs font-bold text-slate-900 mt-0.5">
                  {doctorCalendar
                    ? category === "Healthcare" ? "Doctor Calendar Connected" : "Provider Calendar Connected"
                    : "Connect Personal Calendar"}
                </b>
                <small className="block text-[11px] text-slate-500 mt-0.5">
                  {doctorCalendar
                    ? "Appointments sync directly to Google Calendar."
                    : `Sync this ${category === "Healthcare" ? "doctor's" : "provider's"} appointments to Google Calendar.`}
                </small>
              </div>
              {!doctorCalendar ? (
                <a
                  href={`/api/auth/google-calendar?organizationId=${organizationId}&resourceId=${resourceId}`}
                  className={settingsSecondaryBtnCls}
                >
                  Connect
                </a>
              ) : (
                <StatusPill tone="success">Ready</StatusPill>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">PATIENT PAYMENT COLLECTION</span>
                <b className="block text-xs font-bold text-slate-900 mt-0.5">
                  {paymentsReady
                    ? `${paymentGateway?.account_label || paymentGateway?.provider || "Direct Gateway"} connected`
                    : `Pay at ${category === "Healthcare" ? "clinic" : "location"} is active`}
                </b>
                <small className="block text-[11px] text-slate-500 mt-0.5">
                  {paymentsReady
                    ? "Online deposits settle directly to your account."
                    : "Connect Razorpay/Cashfree/UPI in Channels & Safety to unlock online pay."}
                </small>
              </div>
              <StatusPill tone={paymentsReady ? "success" : "neutral"}>
                {paymentsReady ? "Direct Pay Ready" : "Safe Default"}
              </StatusPill>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Services, pricing and payment policy</h3>
            <div className="space-y-3">
              {serviceRows.map((row, index) => {
                const service = services[index];
                return (
                  <article
                    key={row.service_id}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
                          checked={row.active}
                          onChange={(e) => patchService(index, { active: e.target.checked })}
                        />
                        {service.name}
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          Duration
                          <input
                            type="number"
                            min="5"
                            step="5"
                            className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            value={row.duration_minutes}
                            onChange={(e) => patchService(index, { duration_minutes: Number(e.target.value) })}
                          />
                          <span>min</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          Buffer
                          <input
                            type="number"
                            min="0"
                            step="5"
                            className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            value={row.buffer_minutes}
                            onChange={(e) => patchService(index, { buffer_minutes: Number(e.target.value) })}
                          />
                          <span>min</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          Fee ₹
                          <input
                            type="number"
                            min="0"
                            className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            value={row.price_paise == null ? "" : row.price_paise / 100}
                            onChange={(e) =>
                              patchService(index, { price_paise: e.target.value ? Number(e.target.value) * 100 : null })
                            }
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-200/70 pt-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Payment options:
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#2E37A4]"
                          checked={row.allowed_payment_modes?.includes("pay_at_location")}
                          onChange={() => togglePayment(index, "pay_at_location")}
                        />
                        Pay at {category === "Healthcare" ? "clinic" : "location"}
                      </label>
                      <label
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          paymentsReady ? "text-slate-700 cursor-pointer" : "text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#2E37A4]"
                          disabled={!paymentsReady}
                          checked={row.allowed_payment_modes?.includes("full_online")}
                          onChange={() => togglePayment(index, "full_online")}
                        />
                        Full online
                      </label>
                      <label
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          paymentsReady ? "text-slate-700 cursor-pointer" : "text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#2E37A4]"
                          disabled={!paymentsReady}
                          checked={row.allowed_payment_modes?.includes("deposit_online")}
                          onChange={() => togglePayment(index, "deposit_online")}
                        />
                        Online deposit
                      </label>
                      {row.allowed_payment_modes?.includes("deposit_online") && (
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          Deposit ₹
                          <input
                            type="number"
                            min="1"
                            max={row.price_paise ? row.price_paise / 100 : undefined}
                            className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900"
                            value={row.deposit_paise == null ? "" : row.deposit_paise / 100}
                            onChange={(e) =>
                              patchService(index, {
                                deposit_paise: e.target.value ? Number(e.target.value) * 100 : null,
                              })
                            }
                          />
                        </label>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Weekly sessions</h3>
                <p className="text-xs text-slate-500">
                  Add morning/evening sessions separately. Overlapping work at another{" "}
                  {category === "Healthcare" ? "chamber" : "location"} is rejected.
                </p>
              </div>
              <button
                type="button"
                className={settingsSecondaryBtnCls}
                onClick={() =>
                  setSessions([
                    ...sessions,
                    {
                      resource_id: resourceId,
                      location_id: locationId,
                      weekday: 1,
                      start_time: "09:00",
                      end_time: "13:00",
                      slot_interval_minutes: 15,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add session
              </button>
            </div>

            {sessions.length ? (
              <div className="space-y-2">
                {sessions.map((item, index) => (
                  <article
                    key={`${item.id ?? "new"}-${index}`}
                    className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5"
                  >
                    <select
                      aria-label="Day"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                      value={item.weekday}
                      onChange={(e) => patchSession(index, { weekday: Number(e.target.value) })}
                    >
                      {days.map((day, i) => (
                        <option value={i} key={day}>{day}</option>
                      ))}
                    </select>
                    <input
                      aria-label="Start time"
                      type="time"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800"
                      value={item.start_time}
                      onChange={(e) => patchSession(index, { start_time: e.target.value })}
                    />
                    <span className="text-xs text-slate-400 font-semibold">to</span>
                    <input
                      aria-label="End time"
                      type="time"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800"
                      value={item.end_time}
                      onChange={(e) => patchSession(index, { end_time: e.target.value })}
                    />
                    <select
                      aria-label="Slot interval"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                      value={item.slot_interval_minutes}
                      onChange={(e) => patchSession(index, { slot_interval_minutes: Number(e.target.value) })}
                    >
                      {[10, 15, 20, 30, 60].map((minutes) => (
                        <option key={minutes} value={minutes}>{minutes} min slots</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label="Remove session"
                      onClick={() => setSessions((rows) => rows.filter((_, i) => i !== index))}
                      className="ml-auto rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No {category === "Healthcare" ? "chamber-specific" : "location-specific"} sessions yet. Add the first session; until then the legacy provider hours remain the fallback.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              Changes affect new availability immediately. Existing appointments remain intact.
            </span>
            <button
              type="button"
              className={settingsPrimaryBtnCls}
              onClick={save}
              disabled={busy}
            >
              {busy ? "Validating schedule…" : `Save ${category === "Healthcare" ? "chamber" : "location"} schedule`}
            </button>
          </div>
          {message && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800" role="status">
              {message}
            </p>
          )}
        </div>
      )}
    </SettingsCard>
  );
}
