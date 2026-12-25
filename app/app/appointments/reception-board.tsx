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
  const rows=useMemo(()=>appointments.filter(item=>dayKey(item.starts_at)===date&&["pending","payment_pending","confirmed","arrived","in_consultation","rescheduling_required"].includes(item.status)&&(!resourceId||item.resource_id===resourceId)&&(!locationId||item.location_id===locationId)).sort((a,b)=>a.starts_at.localeCompare(b.starts_at)),[appointments,date,resourceId,locationId]);
  const queueMap=useMemo(()=>new Map(queueEntries.map(item=>[item.appointment_id,item])),[queueEntries]);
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
    const client=createClient();const results=await Promise.all(ids.map(id=>client.rpc("update_appointment_status",{p_organization_id:organizationId,p_appointment_id:id,p_status:"arrived"})));
    const failed=results.find(item=>item.error);setBusy("");setSelected([]);setNotice(failed?.error?.message??`${ids.length} patient${ids.length===1?"":"s"} marked arrived.`);if(!failed)router.refresh();
  }
  async function followUp(appointment:Appointment,days:number){setBusy(appointment.id);setNotice("");const {error}=await createClient().rpc("set_appointment_follow_up",{p_organization_id:organizationId,p_appointment_id:appointment.id,p_follow_up_at:toIso(addDays(date,days)),p_note:`Follow-up planned ${days} days after visit.`});setBusy("");setNotice(error?.message??`${appointment.customer_name}: follow-up planned.`);if(!error)router.refresh();}
  async function assignToken(appointment:Appointment){setBusy(appointment.id);setNotice("");const {data,error}=await createClient().rpc("assign_appointment_queue_token",{p_organization_id:organizationId,p_appointment_id:appointment.id});setBusy("");setNotice(error?.message??`${appointment.customer_name}: token #${data.token_number} assigned.`);if(!error)router.refresh();}
  async function setServing(entry:QueueEntry){setBusy(entry.appointment_id);setNotice("");const {error}=await createClient().rpc("set_queue_now_serving",{p_organization_id:organizationId,p_resource_id:entry.resource_id,p_location_id:entry.location_id,p_queue_date:entry.queue_date,p_token_number:entry.token_number});setBusy("");setNotice(error?.message??`Now serving token #${entry.token_number}. Patient WhatsApp queue alerts remain off until the dedicated Meta template is approved.`);if(!error)router.refresh();}
  return <section className="reception-board" id="reception-board">
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between mb-4">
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
          📥 Download Sheet (CSV)
        </button>
        <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 cursor-pointer" disabled={busy!==""} onClick={triggerEmailDispatch} title="Send Daily Summary Email to Clinic & Doctors">
          {busy==="dispatch" ? "Dispatching..." : "✉️ Dispatch Email"}
        </button>
        <span className="inline-flex items-center justify-center rounded-xl bg-[#2E37A4] px-4 py-2 text-sm font-semibold text-white shadow-xs">
          {rows.length} active visit{rows.length===1?"":"s"}
        </span>
      </div>
    </section>
    <div className="reception-filters">
      <label>
        Date
        <div style={{display:"flex",gap:"6px",alignItems:"center"}}>
          <input type="date" value={date} onChange={event=>{setDate(event.target.value);setSelected([])}}/>
          <button type="button" style={{padding:"6px 10px",fontSize:"12px",borderRadius:"8px",border:"1px solid #cbd5e1",background:date===todayDate?"#eef0fa":"#fff",color:date===todayDate?"#2E37A4":"#334155",fontWeight:date===todayDate?700:500,cursor:"pointer"}} onClick={()=>{setDate(todayDate);setSelected([])}}>Today</button>
          <button type="button" style={{padding:"6px 10px",fontSize:"12px",borderRadius:"8px",border:"1px solid #cbd5e1",background:date===tomorrowDate?"#eef0fa":"#fff",color:date===tomorrowDate?"#2E37A4":"#334155",fontWeight:date===tomorrowDate?700:500,cursor:"pointer"}} onClick={()=>{setDate(tomorrowDate);setSelected([])}}>Tomorrow</button>
        </div>
      </label>
      <label>Doctor<select value={resourceId} onChange={event=>{setResourceId(event.target.value);setSelected([])}}><option value="">All doctors</option>{resources.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Chamber<select value={locationId} onChange={event=>{setLocationId(event.target.value);setSelected([])}}><option value="">All chambers</option>{locations.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <button type="button" className="secondary-button" style={{background:"#0f172a", color:"#fff", borderColor:"#0f172a", fontWeight:600}} disabled={!selected.length||busy!==""} onClick={()=>markArrived(selected.filter(id=>rows.find(row=>row.id===id)?.status==="confirmed"))}>{busy==="arrived" ? "Processing..." : "Mark selected arrived"}</button>
    </div>
    <div className="reception-queue-note">
      <b>Patient queue & daily booking story</b>
      <span>Download the complete doctor-wise patient roster as a spreadsheet or dispatch the evening briefing to clinic staff and doctors with a single click.</span>
    </div>
    {rows.length===0?<p className="provider-note">No active appointments match this date and filter.</p>:<div className="reception-list">{rows.map(appointment=>{const entry=queueMap.get(appointment.id);return <article key={appointment.id}><label className="reception-select"><input type="checkbox" checked={selected.includes(appointment.id)} disabled={appointment.status!=="confirmed"} onChange={event=>setSelected(current=>event.target.checked?[...current,appointment.id]:current.filter(id=>id!==appointment.id))}/></label><div className="reception-patient"><div className="reception-patient-title"><b>{label(appointment.starts_at)} · {appointment.customer_name}</b><span className={`status-badge ${appointment.status}`}>{appointment.status.replaceAll("_"," ")}</span>{entry && <span className="status-badge" style={{background:"#f8fafc", color:"#475569", border:"1px solid #cbd5e1"}}>Token #{entry.token_number}</span>}</div><div className="reception-patient-meta"><span><Stethoscope size={14}/> {resources.find(item=>item.id===appointment.resource_id)?.name??"Doctor"}</span><span><MapPin size={14}/> {locations.find(item=>item.id===appointment.location_id)?.name??"Chamber"}</span>{appointment.follow_up_at && <span><Clock size={14}/> Follow-up {dayKey(appointment.follow_up_at)}</span>}{entry && <span style={{textTransform:"capitalize"}}>({entry.queue_status})</span>}</div></div><div className="reception-actions">{appointment.status==="confirmed"&&<button type="button" className="primary-action" disabled={busy!==""} onClick={()=>markArrived([appointment.id])}>{busy===appointment.id ? "..." : "Arrived"}</button>}{["confirmed","arrived","in_consultation"].includes(appointment.status)&&!entry&&<button type="button" disabled={busy!==""} onClick={()=>assignToken(appointment)}>Assign token</button>}{entry&&<button type="button" className={entry.queue_status!=="called" ? "primary-action" : ""} disabled={busy!==""||entry.queue_status==="called"} onClick={()=>setServing(entry)}>{entry.queue_status==="called"?"Now serving":"Set serving"}</button>}{["confirmed","arrived","in_consultation"].includes(appointment.status)&&<><button type="button" disabled={busy!==""} onClick={()=>followUp(appointment,10)}>10D</button><button type="button" disabled={busy!==""} onClick={()=>followUp(appointment,30)}>30D</button></>}</div></article>})}</div>}
    {notice&&<p className="form-message" role="status">{notice}</p>}
  </section>;
}
