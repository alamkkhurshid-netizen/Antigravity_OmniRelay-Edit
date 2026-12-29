import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { PatientDirectory } from "./patient-directory";
import type { PatientCarePassSummary } from "./patient-types";

export default async function ContactsPage() {
  const {supabase,organization,user,isVisitingDoctorOnly}=await getWorkspace();
  if(isVisitingDoctorOnly)redirect("/app/my-chambers");
  if(!organization)redirect("/onboarding");
  const adminClient = process.env.SUPABASE_SECRET_KEY ? createAdminClient() : null;
  const docsDb = adminClient ?? supabase;
  const [{data:patients},{data:appointments},encQuery,{data:prescriptions},docsQuery,{data:consentEvents},{data:tasks},{data:carePlans},{data:carePlanReminders},{data:staff},{data:guardianLinks},{data:doctors},{data:locations},{data:actor}]=await Promise.all([
    supabase.from("patient_profiles").select("id,full_name,phone,email,age,date_of_birth,primary_contact_phone,identity_status,health_concern,locality,pincode,patient_summary,care_communications_consent,marketing_consent,first_seen_at,last_seen_at,avatar_storage_path,avatar_updated_at").eq("organization_id",organization.id).order("last_seen_at",{ascending:false}).limit(400),
    supabase.from("appointments").select("id,patient_id,starts_at,status,source,notes,health_concern,patient_summary,location:business_locations(name),service:organization_services(name),resource:booking_resources(name)").eq("organization_id",organization.id).order("starts_at",{ascending:false}).limit(1200),
    supabase.from("patient_encounters").select("id,patient_id,appointment_id,encounter_type,occurred_at,diagnosis,clinical_note,treatment_plan,follow_up_at,follow_up_status,created_at,mom_summary,transcript_text,transcript_duration_sec,share_mom_with_patient").eq("organization_id",organization.id).order("occurred_at",{ascending:false}).limit(600),
    supabase.from("prescriptions").select("id,patient_id,encounter_id,appointment_id,prescription_number,issued_at,status,diagnosis,advice,tests_requested,follow_up_at,version,items:prescription_items(id,prescription_id,medicine_name,dosage,frequency,duration,instructions,sort_order)").eq("organization_id",organization.id).order("issued_at",{ascending:false}).limit(500),
    docsDb.from("patient_documents").select("id,patient_id,encounter_id,appointment_id,document_type,title,mime_type,file_size_bytes,doctor_name,doctor_remark,reviewed_by,reviewed_at,ocr_status,parsed_summary,abnormal_count,critical_flag,created_at").eq("organization_id",organization.id).order("created_at",{ascending:false}).limit(500),
    supabase.from("patient_consent_events").select("id,patient_id,consent_type,previous_status,new_status,source,captured_at,note").eq("organization_id",organization.id).order("captured_at",{ascending:false}).limit(600),
    supabase.from("patient_care_tasks").select("id,patient_id,encounter_id,appointment_id,care_plan_id,task_type,title,details,due_at,priority,status,assigned_to,created_by,completed_by,completed_at,created_at,updated_at").eq("organization_id",organization.id).order("created_at",{ascending:false}).limit(600),
    supabase.from("patient_care_plans").select("id,patient_id,encounter_id,plan_type,title,goal,instructions,status,starts_on,target_date,next_review_at,assigned_to,created_by,completed_by,completed_at,created_at,updated_at").eq("organization_id",organization.id).order("created_at",{ascending:false}).limit(400),
    supabase.from("care_reminders").select("id,patient_id,care_plan_id,status,next_run_at,last_run_at").eq("organization_id",organization.id).not("care_plan_id","is",null).limit(500),
    supabase.from("agents").select("user_id,name,extra").eq("organization_id",organization.id).eq("ai",false).not("user_id","is",null).limit(100),
    supabase.from("patient_guardian_links").select("id,patient_id,guardian_name,guardian_phone,relationship,verification_status,verified_at,created_at,updated_at").eq("organization_id",organization.id).order("created_at",{ascending:true}).limit(500),
    supabase.from("booking_resources").select("id,name,provider_profiles(specialization)").eq("organization_id",organization.id).eq("active",true).order("name").limit(100),
    supabase.from("business_locations").select("id,name").eq("organization_id",organization.id).eq("active",true).order("name").limit(100),
    user?supabase.from("agents").select("extra").eq("organization_id",organization.id).eq("user_id",user.id).eq("ai",false).maybeSingle():Promise.resolve({data:null}),
  ]);

  let encounters=encQuery.data;
  if(encQuery.error&&/column|schema cache/i.test(encQuery.error.message||"")){
    const fallbackEnc=await supabase.from("patient_encounters").select("id,patient_id,appointment_id,encounter_type,occurred_at,diagnosis,clinical_note,treatment_plan,follow_up_at,follow_up_status,created_at").eq("organization_id",organization.id).order("occurred_at",{ascending:false}).limit(600);
    encounters=fallbackEnc.data as typeof encounters;
  }

  let documents=docsQuery.data;
  if(docsQuery.error){
    const fallbackDocs=await docsDb.from("patient_documents").select("id,patient_id,encounter_id,appointment_id,document_type,title,mime_type,file_size_bytes,doctor_remark,reviewed_by,reviewed_at,created_at").eq("organization_id",organization.id).order("created_at",{ascending:false}).limit(500);
    documents=fallbackDocs.data as typeof documents;
  }

  const carePassSummaries:PatientCarePassSummary[]=[];
  const avatarPaths = Array.from(
    new Set((patients ?? []).map((p) => p.avatar_storage_path).filter((x): x is string => Boolean(x)))
  );
  const avatarUrlMap = new Map<string, string>();
  const signAvatarsPromise = avatarPaths.length > 0
    ? supabase.storage.from("patient-avatars").createSignedUrls(avatarPaths, 3600).catch(() => ({ data: null }))
    : Promise.resolve({ data: null });
  try{
    const phoneDigitsList=Array.from(new Set((patients??[]).map((p)=>{const d=String(p.phone??"").replace(/\D/g,"");return d.length>=10?d.slice(-10):"";}).filter(Boolean)));
    if(phoneDigitsList.length>0&&process.env.SUPABASE_SECRET_KEY){
      const admin=createAdminClient();
      const phoneVariants=Array.from(new Set(phoneDigitsList.slice(0,120).flatMap((d)=>[`+91${d}`,d,`91${d}`,`+${d}`])));
      const {data:accounts}=await admin.from("patient_accounts").select("id,pat_code,phone_e164,age,gender,pin_code,email").in("phone_e164",phoneVariants);
      const accountIds=(accounts??[]).map((a:any)=>String(a.id));
      if(accountIds.length>0){
        const [{data:vitals},{data:habits},{data:meds},{data:coins},{data:manualVisits},{data:familyMembers}]=await Promise.all([
          admin.from("patient_vitals_logs").select("account_id,bp_systolic,bp_diastolic,blood_sugar_mg_dl,weight_kg,recorded_at").in("account_id",accountIds).order("recorded_at",{ascending:false}).limit(500),
          admin.from("patient_habit_logs").select("account_id,habit_score,streak_count,water_glasses,alarm_time,alarm_enabled,completed_habits,log_date").in("account_id",accountIds).order("log_date",{ascending:false}).limit(300),
          admin.from("medicine_reminders").select("account_id,medicine_name,dosage,schedule_times,active").in("account_id",accountIds).eq("active",true).limit(400),
          admin.from("patient_care_coins").select("account_id,balance").in("account_id",accountIds),
          admin.from("patient_manual_appointments").select("id,account_id,clinic_name,doctor_name,department,starts_at,notes").in("account_id",accountIds).order("starts_at",{ascending:false}).limit(250),
          admin.from("patient_family_members").select("id,account_id,full_name,relation,age,gender").in("account_id",accountIds).order("created_at",{ascending:true}).limit(250),
        ]);
        const acctByLast10=new Map<string,{id:string;pat_code?:string|null;age?:number|null;gender?:string|null;pin_code?:string|null;email?:string|null}>();
        for(const a of (accounts??[]) as any[]){
          const d=String(a.phone_e164??"").replace(/\D/g,"").slice(-10);
          if(d)acctByLast10.set(d,{id:String(a.id),pat_code:a.pat_code??null,age:a.age??null,gender:a.gender??null,pin_code:a.pin_code??null,email:a.email??null});
        }
        for(const p of patients??[]){
          const p10=String(p.phone??"").replace(/\D/g,"").slice(-10);
          const acct=p10?acctByLast10.get(p10):undefined;
          if(!acct)continue;
          const pv=(vitals??[]).filter((v:any)=>String(v.account_id)===acct.id).slice(0,10);
          const ph=(habits??[]).find((h:any)=>String(h.account_id)===acct.id);
          const pm=(meds??[]).filter((m:any)=>String(m.account_id)===acct.id).slice(0,8);
          const pc=(coins??[]).find((c:any)=>String(c.account_id)===acct.id);
          const pmv=(manualVisits??[]).filter((mv:any)=>String(mv.account_id)===acct.id).slice(0,6);
          const pfm=(familyMembers??[]).filter((fm:any)=>String(fm.account_id)===acct.id).slice(0,8);
          const v0=pv[0] as any;
          carePassSummaries.push({
            patient_id:p.id,
            pat_code:acct.pat_code??null,
            profile:{gender:acct.gender??null,age:acct.age??null,pin_code:acct.pin_code??null,email:acct.email??null},
            latest_bp:v0?.bp_systolic?`${v0.bp_systolic}/${v0.bp_diastolic??80}`:null,
            latest_sugar:v0?.blood_sugar_mg_dl??null,
            latest_weight:v0?.weight_kg!=null?Number(v0.weight_kg):null,
            vitals_recorded_at:v0?.recorded_at??null,
            recent_vitals:pv.map((v:any)=>({bp_systolic:v.bp_systolic??null,bp_diastolic:v.bp_diastolic??null,blood_sugar_mg_dl:v.blood_sugar_mg_dl??null,weight_kg:v.weight_kg!=null?Number(v.weight_kg):null,recorded_at:String(v.recorded_at)})),
            habit_score:ph?.habit_score??null,
            streak_count:ph?.streak_count??null,
            water_glasses:ph?.water_glasses??null,
            alarm_time:ph?.alarm_time??null,
            alarm_enabled:ph?.alarm_enabled??null,
            completed_habits:Array.isArray(ph?.completed_habits)?ph.completed_habits.map(String):[],
            habit_date:ph?.log_date??null,
            active_medicines:pm.map((m:any)=>({medicine_name:String(m.medicine_name),dosage:String(m.dosage??""),schedule_times:Array.isArray(m.schedule_times)?m.schedule_times:[]})),
            manual_visits:pmv.map((mv:any)=>({id:String(mv.id),clinic_name:String(mv.clinic_name??""),doctor_name:String(mv.doctor_name??""),department:mv.department??null,starts_at:String(mv.starts_at),notes:mv.notes??null})),
            family_members:pfm.map((fm:any)=>({id:String(fm.id),full_name:String(fm.full_name??""),relation:String(fm.relation??"family"),age:fm.age??null,gender:fm.gender??null})),
            care_coins_balance:pc?.balance??null,
          });
        }
      }
    }
  }catch{
    // Non-blocking Care Pass summary enrichment
  }

  const { data: signedList } = await signAvatarsPromise;
  for (const item of signedList ?? []) {
    if (item.path && item.signedUrl) {
      avatarUrlMap.set(item.path, item.signedUrl);
    }
  }
  const patientRows = (patients ?? []).map((patient) => ({
    ...patient,
    avatar_url: patient.avatar_storage_path ? (avatarUrlMap.get(patient.avatar_storage_path) ?? null) : null,
  }));
  const accessRole=String(actor?.extra?.role??"member");
  const doctorRows=(doctors??[]).map((doc)=>{
    const raw=(doc as {provider_profiles?:{specialization?:string|null}|Array<{specialization?:string|null}>|null}).provider_profiles;
    const spec=Array.isArray(raw)?raw[0]?.specialization:raw?.specialization;
    return {id:doc.id,name:doc.name,specialization:spec??null};
  });
  const locationRows=(locations??[]).map((loc)=>({id:loc.id,name:loc.name}));
  return <PatientDirectory patients={patientRows} appointments={appointments as any ?? []} encounters={encounters??[]} prescriptions={prescriptions??[]} documents={documents??[]} consentEvents={consentEvents??[]} tasks={tasks??[]} carePlans={carePlans??[]} carePlanReminders={carePlanReminders??[]} staff={staff??[]} guardianLinks={guardianLinks??[]} doctors={doctorRows} locations={locationRows} carePassSummaries={carePassSummaries} canManageFamily={accessRole==="owner"||accessRole==="admin"} nowIso={new Date().toISOString()}/>;
}
