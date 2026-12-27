import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {requireClinicMember} from "@/lib/workspace";
import {isWorkerPaused, recordWorkerPauseAudit} from "@/lib/runtime-controls";
import {executeCampaignDispatch, executeCampaignTestDispatch} from "@/lib/campaign-dispatcher";
import {canSendMessage} from "@/lib/billing/deduction-engine";
import {checkFeatureEntitlement, checkOrganizationQuota} from "@/lib/billing/subscription";
import {parseServiceControls} from "@/lib/service-controls";
const eventByType:Record<string,string>={care:"care_campaign",marketing:"marketing_campaign",emergency:"emergency_notice"};
const normalizeAddress=(value:string)=>value.replace(/\D/g,"");
export async function POST(request:Request){
 const gate = await requireClinicMember("admin");
 if (!gate.ok) return NextResponse.json({error: gate.error}, {status: gate.status});
 const {supabase,organization,user}=gate;
 const b=await request.json(),type=String(b.campaignType??"");
 const name=String(b.name??"").trim(),messageNote=String(b.messageNote??"").trim();
 if(!eventByType[type])return NextResponse.json({error:"Invalid campaign type."},{status:400});
 const requiredFeature = type === "emergency" ? "whatsapp_reminders" : "campaigns_broadcast";
 const [entCheck, quotaCheck] = await Promise.all([
   checkFeatureEntitlement(organization.id, requiredFeature),
   checkOrganizationQuota(organization.id, "whatsapp_conversations"),
 ]);
 if (!entCheck.allowed) {
   return NextResponse.json({ error: entCheck.reason || "Broadcast campaigns require Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED" }, { status: 402 });
 }
 if (!quotaCheck.allowed) {
   return NextResponse.json({ error: quotaCheck.reason || "Monthly WhatsApp quota reached.", code: "QUOTA_EXCEEDED" }, { status: 402 });
 }
 if(name.length<2||name.length>120)return NextResponse.json({error:"Enter a campaign name between 2 and 120 characters."},{status:400});
 if(messageNote.length<3||messageNote.length>1000)return NextResponse.json({error:"Enter a patient-safe message between 3 and 1,000 characters."},{status:400});
 const emergencyAction=String(b.action??"");
 if(type==="emergency"&&(!b.locationId||!b.resourceId||!b.appointmentDate||!["reschedule_required","notify_only"].includes(emergencyAction)))return NextResponse.json({error:"Choose the affected doctor, chamber, date and appointment action."},{status:400});
 const {data:template}=await supabase.from("channel_message_templates").select("id").eq("id",b.templateId).eq("organization_id",organization.id).eq("event_type",eventByType[type]).eq("status","approved").maybeSingle();
 if(!template)return NextResponse.json({error:"The matching Meta template must be approved first."},{status:400});
  const [{data:patients},{data:outs},{data:appointments}]=await Promise.all([
   supabase.from("patient_profiles").select("id,phone,health_concern,care_communications_consent,marketing_consent,last_seen_at").eq("organization_id",organization.id),
   supabase.from("communication_opt_outs").select("address,scope").eq("organization_id",organization.id).eq("channel","whatsapp"),
   supabase.from("appointments").select("id,patient_id,resource_id,location_id,service_name,status,starts_at,network_doctor_id").eq("organization_id",organization.id)
  ]);

  let eligible: Array<{ id: string; phone: string | null; last_seen_at?: string | null }> = [];
  const allAppointments = appointments ?? [];
  const affectedRows = type === "emergency"
    ? allAppointments.filter(
        (a) =>
          a.resource_id === b.resourceId &&
          (!b.locationId || a.location_id === b.locationId) &&
          a.starts_at >= `${b.appointmentDate}T00:00:00+05:30` &&
          a.starts_at <= `${b.appointmentDate}T23:59:59+05:30` &&
          ["pending", "payment_pending", "confirmed", "arrived", "rescheduling_required"].includes(a.status)
      )
    : [];
  const affected=new Set(affectedRows.map(a=>a.patient_id).filter(Boolean));

  if (b.segment === "csv") {
    const rawCsvContacts: Array<{ name: string; phone: string; notes?: string }> = Array.isArray(b.csvContacts) ? b.csvContacts : [];
    if (!rawCsvContacts.length) {
      return NextResponse.json({ error: "Upload or provide at least one valid contact in the CSV list." }, { status: 400 });
    }
    const csvConsentConfirmed = Boolean(b.csvConsentConfirmed);
    if (!csvConsentConfirmed) {
      return NextResponse.json({ error: "Explicit documented patient consent confirmation is required before importing CSV broadcast contacts." }, { status: 400 });
    }

    const currentPatients = patients ?? [];
    const patientByPhone = new Map(currentPatients.filter(p => p.phone).map(p => [normalizeAddress(p.phone!), p]));
    const toInsert: Array<{ organization_id: string; full_name: string; phone: string; health_concern: string | null; care_communications_consent: boolean; marketing_consent: boolean; source: string }> = [];

    for (const contact of rawCsvContacts) {
      const cleanPhone = contact.phone ? normalizeAddress(contact.phone) : "";
      if (!cleanPhone || cleanPhone.length < 10) continue;
      if (!patientByPhone.has(cleanPhone)) {
        toInsert.push({
          organization_id: organization.id,
          full_name: (contact.name || "Patient").trim(),
          phone: contact.phone.startsWith("+") ? contact.phone : `+${contact.phone}`,
          health_concern: contact.notes || null,
          care_communications_consent: type !== "marketing" ? csvConsentConfirmed : false,
          marketing_consent: type === "marketing" ? csvConsentConfirmed : false,
          source: "csv_broadcast",
        });
      }
    }

    if (toInsert.length) {
      const { data: inserted, error: insertError } = await supabase.from("patient_profiles").insert(toInsert).select("id,phone,health_concern,care_communications_consent,marketing_consent,last_seen_at");
      if (!insertError && inserted) {
        inserted.forEach(p => { if (p.phone) patientByPhone.set(normalizeAddress(p.phone), p as any); });
      }
    }

    const scope = type === "marketing" ? "marketing" : "care";
    const optedOutSet = new Set((outs ?? []).filter(o => o.scope === "all" || o.scope === scope).map(o => normalizeAddress(o.address)));

    for (const contact of rawCsvContacts) {
      const cleanPhone = contact.phone ? normalizeAddress(contact.phone) : "";
      if (optedOutSet.has(cleanPhone)) continue;
      const patient = patientByPhone.get(cleanPhone) as { id: string; phone: string | null; care_communications_consent?: boolean; marketing_consent?: boolean; last_seen_at?: string | null } | undefined;
      const hasConsent = type === "marketing" ? patient?.marketing_consent === true : patient?.care_communications_consent === true;
      if (patient && hasConsent) {
        eligible.push({ id: patient.id, phone: patient.phone, last_seen_at: patient.last_seen_at ?? null });
      }
    }
  } else {
    // 90 days ago cutoff for dormant filter
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const recentPatientIds = new Set(allAppointments.filter(a => a.starts_at >= ninetyDaysAgo).map(a => a.patient_id).filter(Boolean));
    const deptMatchIds = b.segment === "department" && b.department
      ? new Set(allAppointments.filter(a => String(a.service_name || "").toLowerCase().includes(String(b.department).toLowerCase())).map(a => a.patient_id).filter(Boolean))
      : null;

    eligible=(patients??[]).filter(p=>{
      if(!p.phone)return false;
      const scope=type==="marketing"?"marketing":"care";
      if(type==="marketing"?!p.marketing_consent:!p.care_communications_consent)return false;
      if((outs??[]).some(o=>normalizeAddress(o.address)===normalizeAddress(p.phone!)&&(o.scope==="all"||o.scope===scope)))return false;
      if(type==="emergency"&&!affected.has(p.id))return false;
      if (b.segment === "health" && !String(p.health_concern ?? "").toLowerCase().includes(String(b.keyword ?? "").toLowerCase())) return false;
      if (b.segment === "department" && deptMatchIds && !deptMatchIds.has(p.id) && !String(p.health_concern ?? "").toLowerCase().includes(String(b.department).toLowerCase())) return false;
      if (b.segment === "dormant" && recentPatientIds.has(p.id)) return false;
      return true;
    });
  }

 if(type==="emergency"&&!affectedRows.length)return NextResponse.json({error:"No active appointments match that doctor, chamber and date."},{status:400});

 const networkDoctorId = typeof b.networkDoctorId === "string" && b.networkDoctorId.trim() ? b.networkDoctorId.trim() : null;
 if (networkDoctorId) {
   const docPatientIds = new Set(
     allAppointments
       .filter((a) => (a as { network_doctor_id?: string | null }).network_doctor_id === networkDoctorId && a.patient_id)
       .map((a) => a.patient_id)
   );
   eligible = eligible.filter((p) => docPatientIds.has(p.id));
 }

 // Layer 3 Broadcast Ownership: scoped lookup across target phone variants (fail closed === true)
 if (type !== "emergency" && eligible.length > 0) {
   const admin = createAdminClient();
   const phoneVariants = Array.from(
     new Set(
       eligible.flatMap((p) => {
         const d10 = normalizeAddress(String(p.phone ?? "")).slice(-10);
         return d10.length === 10 ? [d10, `91${d10}`, `+91${d10}`] : [];
       })
     )
   );
   const optedOutCarePhones = new Set<string>();
   for (let i = 0; i < phoneVariants.length; i += 200) {
     const chunk = phoneVariants.slice(i, i + 200);
     const { data: careAccounts } = await admin
       .from("patient_accounts")
       .select("phone_e164, clinic_broadcast_opt_in, doctor_broadcast_opt_in")
       .in("phone_e164", chunk);
     for (const acc of careAccounts ?? []) {
       const last10 = normalizeAddress(String(acc.phone_e164 ?? "")).slice(-10);
       if (!last10) continue;
       const allowed = networkDoctorId
         ? acc.doctor_broadcast_opt_in !== false
         : acc.clinic_broadcast_opt_in !== false;
       if (!allowed) optedOutCarePhones.add(last10);
     }
   }
   if (optedOutCarePhones.size > 0) {
     eligible = eligible.filter((p) => !optedOutCarePhones.has(normalizeAddress(String(p.phone ?? "")).slice(-10)));
   }
 }

 if(!eligible.length)return NextResponse.json({error:"No patients remain after consent and audience safeguards."},{status:400});
 // Prioritize recently active patients first so Lot 1 hits high-engagement numbers first (protects Meta Quality Rating)
 eligible.sort((a, b) => {
   const ta = a.last_seen_at ? Date.parse(a.last_seen_at) : 0;
   const tb = b.last_seen_at ? Date.parse(b.last_seen_at) : 0;
   return tb - ta;
 });

 const requestedDailyLimit = Number(b.dailyBatchLimit ?? 250);
 const dailyBatchLimit = type === "emergency"
   ? 0
   : (Number.isFinite(requestedDailyLimit) && requestedDailyLimit === 0
       ? 0
       : Math.max(50, Math.min(2000, Math.round(Number.isFinite(requestedDailyLimit) ? requestedDailyLimit : 250))));

 const scheduled=b.scheduledFor?new Date(b.scheduledFor).toISOString():new Date().toISOString();
 const baseScheduledMs = new Date(scheduled).getTime();
 const effectiveBatchSize = dailyBatchLimit > 0 ? dailyBatchLimit : Math.max(1, eligible.length);
 const totalWaves = dailyBatchLimit > 0 ? Math.ceil(eligible.length / effectiveBatchSize) : 1;

 const {data:c,error}=await supabase.from("campaigns").insert({organization_id:organization.id,name,campaign_type:type,template_id:template.id,status:"scheduled",scheduled_for:scheduled,message_note:messageNote,network_doctor_id:networkDoctorId,audience_filter:{segment:b.segment,department:b.department||null,keyword:b.keyword||null,mediaType:b.mediaType||"none",mediaUrl:b.mediaUrl||null,storagePath:b.storagePath||null,storageBucket:b.storageBucket||null,actionLink:b.actionLink||null,location_id:b.locationId,resource_id:b.resourceId,appointment_date:b.appointmentDate,action:emergencyAction,dailyBatchLimit:dailyBatchLimit>0?dailyBatchLimit:null,totalWaves,wavePriority:"recent_first"},created_by:user.id}).select("id").single();
 if(error||!c)return NextResponse.json({error:error?.message??"Creation failed."},{status:400});
 const recipientRows = eligible.map((p, idx) => {
   const waveIndex = dailyBatchLimit > 0 ? Math.floor(idx / effectiveBatchSize) : 0;
   const waveScheduledFor = new Date(baseScheduledMs + waveIndex * 24 * 60 * 60 * 1000).toISOString();
   return {campaign_id:c.id,organization_id:organization.id,patient_id:p.id,recipient_address:p.phone,consent_basis:type,scheduled_for:waveScheduledFor,status:"approved"};
 });
 const {error:re}=await supabase.from("campaign_recipients").insert(recipientRows);
 if(re)return NextResponse.json({error:re.message},{status:400});
 if(type==="emergency"){
  const futureIds=affectedRows.filter(a=>a.status!=="arrived"&&new Date(a.starts_at).getTime()>Date.now()).map(a=>a.id);
  if(emergencyAction==="reschedule_required"&&futureIds.length)await supabase.from("appointments").update({status:"rescheduling_required",updated_at:new Date().toISOString()}).in("id",futureIds).eq("organization_id",organization.id);
  const optedOut=(outs??[]);
  const exceptionTasks=affectedRows.flatMap(a=>{
    if(!a.patient_id)return [];
    const patient=(patients??[]).find(p=>p.id===a.patient_id),phone=patient?.phone??"",blocked=!phone?"No WhatsApp number is recorded.":!patient?.care_communications_consent?"Care communication consent is not active.":optedOut.some(o=>normalizeAddress(o.address)===normalizeAddress(phone)&&(o.scope==="all"||o.scope==="care"))?"Patient opted out of WhatsApp care messages.":a.status==="arrived"?"Patient is already marked arrived; coordinate in clinic.":"";
    return blocked?[{organization_id:organization.id,patient_id:a.patient_id,appointment_id:a.id,task_type:"care",title:"Emergency contact required",details:`Doctor-specific emergency notice: ${blocked}`,due_at:new Date().toISOString(),priority:"urgent",status:"open",created_by:user.id}]:[];
  });
  if(exceptionTasks.length)await supabase.from("patient_care_tasks").insert(exceptionTasks);
 }
 await supabase.from("campaign_events").insert({organization_id:organization.id,campaign_id:c.id,event_type:"created",actor_user_id:user.id,payload:{eligible:eligible.length,total_waves:totalWaves,daily_batch_limit:dailyBatchLimit>0?dailyBatchLimit:null,resource_id:b.resourceId??null,location_id:b.locationId??null,appointment_date:b.appointmentDate??null,action:emergencyAction||null}});
 return NextResponse.json({id:c.id,eligible:eligible.length,totalWaves,dailyBatchLimit:dailyBatchLimit>0?dailyBatchLimit:null});
}

export async function PATCH(request:Request){
 const gate = await requireClinicMember("admin");
 if (!gate.ok) return NextResponse.json({error: gate.error}, {status: gate.status});
 const {supabase,organization,user}=gate;
 const b=await request.json(),action=String(b.action??""),id=String(b.id??"");
 const {data:campaign}=await supabase.from("campaigns").select("id,campaign_type,status,audience_filter").eq("id",id).eq("organization_id",organization.id).maybeSingle();
 if(!campaign)return NextResponse.json({error:"Campaign not found."},{status:404});
 const requiredFeature = campaign.campaign_type === "emergency" ? "whatsapp_reminders" : "campaigns_broadcast";
 if(action==="send_test"){
  const testPhone = String(b.testPhone || "");
  if(!testPhone || testPhone.replace(/\D/g,"").length < 10) {
   return NextResponse.json({ error: "Please enter a valid 10+ digit WhatsApp phone number for testing." }, { status: 400 });
  }
  const testResult = await executeCampaignTestDispatch(id, organization.id, testPhone, user.id);
  if (!testResult.ok) {
   return NextResponse.json({ error: testResult.error || "Test dispatch failed." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, testDelivered: true, messageId: testResult.messageId });
 }
 if(action==="send_now"||action==="resume"){
  const [entBroadcast, waQuota] = await Promise.all([
    checkFeatureEntitlement(organization.id, requiredFeature),
    checkOrganizationQuota(organization.id, "whatsapp_conversations"),
  ]);
  if (!entBroadcast.allowed) {
    return NextResponse.json({ error: entBroadcast.reason || "Broadcast campaigns require Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED" }, { status: 402 });
  }
  if (!waQuota.allowed) {
    return NextResponse.json({ error: waQuota.reason || "Monthly WhatsApp quota reached.", code: "QUOTA_EXCEEDED" }, { status: 402 });
  }
  const svcControls = parseServiceControls(organization.extra);
  if (!svcControls.whatsapp_enabled) {
   return NextResponse.json({error:"WhatsApp Automation is currently OFF in Settings Kill Switch."},{status:403});
  }
  try {
   const walletCheck = await canSendMessage(organization.id, "marketing", "whatsapp", "IN");
   if (walletCheck && walletCheck.allowed === false) {
    return NextResponse.json({error:walletCheck.reason || "Insufficient wallet balance for WhatsApp campaigns. Top up in Billing."},{status:402});
   }
  } catch (walletErr) {
   console.error("[Campaigns] Wallet check failed closed:", walletErr);
   return NextResponse.json({error:"Unable to verify operational wallet balance right now. Please retry shortly."},{status:503});
  }
  const pauseCheck=await isWorkerPaused("campaign_dispatch",organization.id);
  if(pauseCheck.paused){
   await recordWorkerPauseAudit("campaign_dispatch",{organizationId:organization.id,controlKey:pauseCheck.controlKey||"WORKER_ENABLED",message:`Campaign dispatch paused via ${pauseCheck.controlKey}: ${pauseCheck.reason}`,metadata:{campaignId:id,action}});
   return NextResponse.json({error:`Campaign dispatch is temporarily paused by runtime safety control (${pauseCheck.controlKey}).`},{status:423});
  }
 }
 const updates:Record<string,unknown>={updated_at:new Date().toISOString()};
 if(action==="pause"&&["scheduled","running"].includes(campaign.status))updates.status="paused";
 else if(action==="resume"&&campaign.status==="paused")updates.status="scheduled";
 else if(action==="send_now"&&["scheduled","paused"].includes(campaign.status)){
   const nowIso = new Date().toISOString();
   updates.status="running";
   updates.scheduled_for=nowIso;
   const waveLimit = Number((campaign.audience_filter as Record<string, unknown> | null)?.dailyBatchLimit || 0);
   const { data: dueCheck } = await supabase
     .from("campaign_recipients")
     .select("id")
     .eq("campaign_id", id)
     .eq("status", "approved")
     .lte("scheduled_for", nowIso)
     .limit(1);
   if (!dueCheck || dueCheck.length === 0) {
     // Advance only the next earliest wave so future daily waves stay protected
     let nextWaveQuery = supabase
       .from("campaign_recipients")
       .select("id")
       .eq("campaign_id", id)
       .eq("status", "approved")
       .order("scheduled_for", { ascending: true });
     if (waveLimit > 0) nextWaveQuery = nextWaveQuery.limit(waveLimit);
     const { data: nextWaveRows } = await nextWaveQuery;
     const nextIds = (nextWaveRows ?? []).map((r: { id: string }) => r.id);
     if (nextIds.length > 0) {
       await supabase.from("campaign_recipients").update({ scheduled_for: nowIso }).in("id", nextIds);
     }
   }
 }
 else if(action==="cancel"&&!["completed","cancelled"].includes(campaign.status)){updates.status="cancelled";await supabase.from("campaign_recipients").update({status:"skipped",failure_reason:"Campaign cancelled."}).eq("campaign_id",id).in("status",["pending","approved"])}
 else return NextResponse.json({error:"That action is not valid for the current campaign state."},{status:409});
 const {error}=await supabase.from("campaigns").update(updates).eq("id",id).eq("organization_id",organization.id);
 if(error)return NextResponse.json({error:error.message},{status:400});
 await supabase.from("campaign_events").insert({organization_id:organization.id,campaign_id:id,event_type:action,actor_user_id:user.id,payload:{previous_status:campaign.status}});
 
 if(action==="send_now"){
   const dispatchResult = await executeCampaignDispatch(id, organization.id, user.id);
   return NextResponse.json({ ...dispatchResult, ok: dispatchResult.ok ?? true });
 }
 return NextResponse.json({ok:true});
}
