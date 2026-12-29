"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Clock, MapPin, Stethoscope } from "lucide-react";

type Appointment={id:string;resource_id:string;location_id:string;customer_name:string;starts_at:string;status:string;follow_up_at:string|null};
type Option={id:string;name:string};
type QueueEntry={appointment_id:string;resource_id:string;location_id:string;queue_date:string;token_number:number;queue_status:string};
const dayKey=(value:Date|string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date(value));
const addDays=(date:string,days:number)=>{const value=new Date(`${date}T00:00:00+05:30`);value.setUTCDate(value.getUTCDate()+days);return dayKey(value)};
const toIso=(date:string)=>new Date(`${date}T09:00:00+05:30`).toISOString();
const label=(value:string)=>new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit"}).format(new Date(value));

export function ReceptionBoard({organizationId,appointments,resources,locations,queueEntries,nowIso}:{organizationId:string;appointments:Appointment[];resources:Option[];locations:Option[];queueEntries:QueueEntry[];nowIso:string}){
  const router = useRouter();
  const todayDate = dayKey(new Date(nowIso));
  const tomorrowDate = addDays(todayDate, 1);
  const [date,setDate]=useState(todayDate),[resourceId,setResourceId]=useState(""),[locationId,setLocationId]=useState(""),[selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
  const [statusOverrides, setStatusOverrides] = useState<Record<string, Partial<Appointment>>>({});
  const [queueOverrides, setQueueOverrides] = useState<Record<string, Partial<QueueEntry>>>({});
  const resourceMap = useMemo(() => new Map(resources.map((r) => [r.id, r])), [resources]);
  const locationMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);
  const mergedAppointments = useMemo(() => appointments.map((a) => statusOverrides[a.id] ? { ...a, ...statusOverrides[a.id] } : a), [appointments, statusOverrides]);
  const mergedQueue = useMemo(() => queueEntries.map((q) => queueOverrides[q.appointment_id] ? { ...q, ...queueOverrides[q.appointment_id] } : q), [queueEntries, queueOverrides]);
  const rows=useMemo(()=>mergedAppointments.filter(item=>dayKey(item.starts_at)===date&&["pending","payment_pending","confirmed","arrived","in_consultation","rescheduling_required"].includes(item.status)&&(!resourceId||item.resource_id===resourceId)&&(!locationId||item.location_id===locationId)).sort((a,b)=>a.starts_at.localeCompare(b.starts_at)),[mergedAppointments,date,resourceId,locationId]);
  const queueMap=useMemo(()=>new Map(mergedQueue.map(item=>[item.appointment_id,item])),[mergedQueue]);
  const eligible=rows.filter(item=>["confirmed","arrived","in_consultation"].includes(item.status));

  function downloadRoster() {
    const url = `/api/clinic-operations/roster/export?date=${encodeURIComponent(date)}${resourceId ? `&doctorId=${encodeURIComponent(resourceId)}` : ""}&format=csv`;
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `daily-roster-${date}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setNotice(`Downloading daily booking sheet for ${date}...`);
  }

  async function triggerEmailDispatch() {
    setBusy("dispatch");
    setNotice("");
    try {
      const res = await fetch("/api/clinic-operations/roster/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to dispatch email");
      const clinicResult = data.results?.find((r: { type: string }) => r.type === "clinic");
      const doctorResults = data.results?.filter((r: { type: string }) => r.type === "doctor") || [];
      const simulatedNotice = !data.liveEmailConfigured ? " (Preview mode: add RESEND_API_KEY for live delivery)" : "";
      setNotice(`Daily roster dispatched for ${date}! Clinic: ${clinicResult?.status || "ok"}, Doctors notified: ${doctorResults.filter((r: { status: string }) => r.status !== "failed").length}/${doctorResults.length}${simulatedNotice}`);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : "Failed to dispatch email");
    } finally {
      setBusy("");
    }
  }

  async function markArrived(ids:string[]){
    if(!ids.length)return;setBusy("arrived");setNotice("");
    const prevOverrides = { ...statusOverrides };
    setStatusOverrides((curr) => {
      const next = { ...curr };
      for (const id of ids) next[id] = { ...next[id], status: "arrived" };
      return next;
    });
    const client=createClient();const results=await Promise.all(ids.map(id=>client.rpc("update_appointment_status",{p_organization_id:organizationId,p_appointment_id:id,p_status:"arrived"})));
    const failed=results.find(item=>item.error);
    if(failed){setStatusOverrides(prevOverrides);}
    setBusy("");setSelected([]);setNotice(failed?.error?.message??`${ids.length} patient${ids.length===1?"":"s"} marked arrived.`);if(!failed)router.refresh();
  }
  async function followUp(appointment:Appointment,days:number){
    setBusy(appointment.id);setNotice("");
    const targetIso = toIso(addDays(date,days));
    const prev = statusOverrides[appointment.id];
    setStatusOverrides((curr) => ({ ...curr, [appointment.id]: { ...curr[appointment.id], follow_up_at: targetIso } }));
    const {error}=await createClient().rpc("set_appointment_follow_up",{p_organization_id:organizationId,p_appointment_id:appointment.id,p_follow_up_at:targetIso,p_note:`Follow-up planned ${days} days after visit.`});
    if(error){setStatusOverrides((curr)=>({...curr,[appointment.id]:prev??{}}));}
    setBusy("");setNotice(error?.message??`${appointment.customer_name}: follow-up planned.`);if(!error)router.refresh();
  }
  async function assignToken(appointment:Appointment){
    setBusy(appointment.id);setNotice("");
    const {data,error}=await createClient().rpc("assign_appointment_queue_token",{p_organization_id:organizationId,p_appointment_id:appointment.id});
    if(!error && data?.token_number != null){
      setQueueOverrides((curr)=>({...curr,[appointment.id]:{...(curr[appointment.id]??{}),appointment_id:appointment.id,resource_id:appointment.resource_id,location_id:appointment.location_id,queue_date:date,token_number:Number(data.token_number),queue_status:"waiting"}}));
    }
    setBusy("");setNotice(error?.message??`${appointment.customer_name}: ${data?.token_number!=null?`token #${data.token_number} assigned.`:"token assigned."}`);if(!error)router.refresh();
  }
  async function setServing(entry:QueueEntry){
    setBusy(entry.appointment_id);setNotice("");
    const prev = queueOverrides[entry.appointment_id];
    setQueueOverrides((curr)=>({...curr,[entry.appointment_id]:{...(curr[entry.appointment_id]??entry),queue_status:"called"}}));
    const {error}=await createClient().rpc("set_queue_now_serving",{p_organization_id:organizationId,p_resource_id:entry.resource_id,p_location_id:entry.location_id,p_queue_date:entry.queue_date,p_token_number:entry.token_number});
    if(error){setQueueOverrides((curr)=>({...curr,[entry.appointment_id]:prev??entry}));}
    setBusy("");setNotice(error?.message??`Now serving token #${entry.token_number}. Patient WhatsApp queue alerts remain off until the dedicated Meta template is approved.`);if(!error)router.refresh();
  }
  return <section className="space-y-4" id="reception-board">
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#2E37A4] uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
          RECEPTION OPERATIONS
        </span>
        <h1 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Appointments &amp; Patient Board
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 font-medium">
          Use any date, doctor or chamber. Batch arrival and follow-up actions reduce end-of-session work; clinical completion remains protected in the appointment record.
        </p>
      </div>
      
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer" onClick={downloadRoster} title="Download Doctor-wise Booking Story as Excel/CSV">
          Download Sheet (CSV)
        </button>
        <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer" disabled={busy!==""} onClick={triggerEmailDispatch} title="Send Daily Summary Email to Clinic & Doctors">
          {busy==="dispatch" ? "Dispatching..." : "Dispatch Email"}
        </button>
        <span className="inline-flex items-center justify-center rounded-xl bg-[#2E37A4] px-4 py-2 text-sm font-semibold text-white shadow-xs">
          {rows.length} active visit{rows.length===1?"":"s"}
        </span>
      </div>
    </section>
    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_auto] xl:items-end">
      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        Date
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <input type="date" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900" value={date} onChange={event=>{setDate(event.target.value);setSelected([])}}/>
          <button type="button" className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${date===todayDate?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`} onClick={()=>{setDate(todayDate);setSelected([])}}>Today</button>
          <button type="button" className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${date===tomorrowDate?"border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]":"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`} onClick={()=>{setDate(tomorrowDate);setSelected([])}}>Tomorrow</button>
        </div>
      </label>
      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        Doctor
        <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900" value={resourceId} onChange={event=>{setResourceId(event.target.value);setSelected([])}}>
          <option value="">All doctors</option>
          {resources.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        Chamber
        <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900" value={locationId} onChange={event=>{setLocationId(event.target.value);setSelected([])}}>
          <option value="">All chambers</option>
          {locations.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <button type="button" className="min-h-10 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-40 cursor-pointer" disabled={!selected.length||busy!==""} onClick={()=>markArrived(selected.filter(id=>rows.find(row=>row.id===id)?.status==="confirmed"))}>{busy==="arrived" ? "Processing..." : "Mark selected arrived"}</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
      <span><strong className="font-semibold text-slate-900">Patient queue &amp; daily booking story:</strong> Download the complete doctor-wise patient roster or dispatch the evening briefing with one click.</span>
      {eligible.length > 0 && <span className="font-semibold text-[#0F766E]">{eligible.length} eligible for check-in</span>}
    </div>
    {rows.length===0?(
      <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No active appointments match this date and filter.</p>
    ):(
      <div className="space-y-2.5">{rows.map(appointment=>{const entry=queueMap.get(appointment.id);return (
        <article className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs" key={appointment.id}>
          <div className="flex items-start gap-3 min-w-0">
            <label className="pt-1 flex items-center cursor-pointer">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]" checked={selected.includes(appointment.id)} disabled={appointment.status!=="confirmed"} onChange={event=>setSelected(current=>event.target.checked?[...current,appointment.id]:current.filter(id=>id!==appointment.id))}/>
            </label>
            <div
              className="min-w-0 space-y-1 cursor-pointer group"
              role="button"
              tabIndex={0}
              onClick={() => window.dispatchEvent(new CustomEvent("synthycon:open-appointment", { detail: { id: appointment.id } }))}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  window.dispatchEvent(new CustomEvent("synthycon:open-appointment", { detail: { id: appointment.id } }));
                }
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-sm font-bold text-slate-900 group-hover:text-[#2E37A4] transition-colors">{label(appointment.starts_at)} · {appointment.customer_name}</b>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-[#2E37A4]">{appointment.status.replaceAll("_"," ")}</span>
                {entry && <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">Token #{entry.token_number}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1"><Stethoscope size={14}/> {resourceMap.get(appointment.resource_id)?.name??"Doctor"}</span>
                <span className="inline-flex items-center gap-1"><MapPin size={14}/> {locationMap.get(appointment.location_id)?.name??"Chamber"}</span>
                {appointment.follow_up_at && <span className="inline-flex items-center gap-1"><Clock size={14}/> Follow-up {dayKey(appointment.follow_up_at)}</span>}
                {entry && <span className="capitalize">({entry.queue_status})</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              onClick={() => window.dispatchEvent(new CustomEvent("synthycon:open-appointment", { detail: { id: appointment.id } }))}
            >
              Open
            </button>
            {appointment.status==="confirmed"&&<button type="button" className="rounded-lg bg-[#2E37A4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#232a82] cursor-pointer disabled:opacity-50" disabled={busy!==""} onClick={()=>markArrived([appointment.id])}>{busy===appointment.id ? "..." : "Arrived"}</button>}
            {["confirmed","arrived","in_consultation"].includes(appointment.status)&&!entry&&<button type="button" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50" disabled={busy!==""} onClick={()=>assignToken(appointment)}>Assign token</button>}
            {entry&&<button type="button" className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${entry.queue_status!=="called" ? "bg-[#0F766E] text-white hover:opacity-90" : "border border-slate-200 bg-slate-50 text-slate-600"}`} disabled={busy!==""||entry.queue_status==="called"} onClick={()=>setServing(entry)}>{entry.queue_status==="called"?"Now serving":"Set serving"}</button>}
            {["confirmed","arrived","in_consultation"].includes(appointment.status)&&<><button type="button" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50" disabled={busy!==""} onClick={()=>followUp(appointment,10)}>10D</button><button type="button" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50" disabled={busy!==""} onClick={()=>followUp(appointment,30)}>30D</button></>}
          </div>
        </article>
      );})}</div>
    )}
    {notice&&<p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800" role="status">{notice}</p>}
  </section>;
}
