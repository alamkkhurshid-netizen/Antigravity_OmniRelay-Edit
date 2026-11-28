"""
OmniRelay 24/7 Automated Reminder and Doctor Queue Dispatcher Daemon
Continuously processes:
1. Patient 24-hour and 2-hour appointment reminders
2. Doctor upcoming shift queue notifications (1 hour before shift)
3. Immediate booking confirmations
"""
import os
import sys
import json
import time
import datetime
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://dwkwxrcuycsqiviozgtl.supabase.co")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR3a3d4cmN1eWNzcWl2aW96Z3RsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4OTg4NjQwNCwiZXhwIjoyMTA1NDYyNDA0fQ.TTsfPeBNcD-5mAIk9RLe0XiR_X80WHaFzKTpcmOYhXM")
WHATSAPP_PHONE_ID = os.environ.get("WHATSAPP_PHONE_ID", "1486286344562658")
WHATSAPP_TOKEN = os.environ.get("WHATSAPP_SYSTEM_TOKEN", "EAAN1nz22BFsBS4rWRx6Xv0xR39ken2D5zZC1IaJWvZAVsE9WcwSuLnwk0pLMbznJBeW5gPZCm5IWEidL2PaRZCZAYSL9y5ZBkimsjtHQcuhqPVs1CuLV0fqRoWp8SVE7sIr4OpFoagVQYuANDZBcf5MpZCFA0SfEtB1fcMco8ZBRjyaZBAgqqVHZBw1T44oskUvwKrtB9auW5frEkpl2ZCXQ59ntXVR3uu2qLE631FbiJO0MtLOfisa0O9aFtHZBTuZBRT5Do4PCA7tF3YdNGcF47VHmrnzIZAkN3BK4YmhUZCggxvNT7uhUhuKLLV6ojwzhMzoaP3MIg7uT8YX2XmIZD")

HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation"
}

def log(msg):
    ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
    print(f"[{ts}] {msg}", flush=True)

def api_call(url, method="GET", data=None):
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = Request(url, data=body, headers=HEADERS, method=method)
    try:
        with urlopen(req, timeout=15) as res:
            res_body = res.read().decode("utf-8")
            return json.loads(res_body) if res_body else None
    except HTTPError as e:
        err_msg = e.read().decode("utf-8") if e.fp else str(e)
        log(f"HTTPError {e.code} on {url}: {err_msg}")
        return None
    except Exception as e:
        log(f"API Call Error on {url}: {e}")
        return None

def send_whatsapp(recipient_phone, template_name, components):
    clean_phone = "".join(filter(str.isdigit, recipient_phone))
    if len(clean_phone) == 10:
        clean_phone = f"91{clean_phone}"
    elif len(clean_phone) == 12 and clean_phone.startswith("91"):
        pass

    url = f"https://graph.facebook.com/v21.0/{WHATSAPP_PHONE_ID}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": clean_phone,
        "type": "template",
        "template": {
            "name": template_name,
            "language": {"code": "en"},
            "components": components
        }
    }
    req = Request(url, data=json.dumps(payload).encode("utf-8"), headers={
        "Authorization": f"Bearer {WHATSAPP_TOKEN}",
        "Content-Type": "application/json"
    }, method="POST")

    try:
        with urlopen(req, timeout=15) as res:
            resp = json.loads(res.read().decode("utf-8"))
            wamid = resp.get("messages", [{}])[0].get("id")
            return True, wamid
    except HTTPError as e:
        err_text = e.read().decode("utf-8") if e.fp else str(e)
        log(f"Meta Send Error to {clean_phone}: {err_text}")
        return False, err_text
    except Exception as e:
        log(f"Meta Exception to {clean_phone}: {e}")
        return False, str(e)

def process_reminders():
    # 1. Claim due reminders
    url = f"{SUPABASE_URL}/rest/v1/rpc/claim_due_appointment_reminders"
    claimed = api_call(url, method="POST", data={"p_limit": 20})
    if not claimed or not isinstance(claimed, list):
        return 0

    sent_count = 0
    for item in claimed:
        item_id = item.get("id")
        appt_id = item.get("appointment_id")
        event_type = item.get("event_type")
        recipient = item.get("recipient")

        # Fetch appointment details
        appt_url = f"{SUPABASE_URL}/rest/v1/appointments?id=eq.{appt_id}&select=id,organization_id,customer_name,customer_phone,starts_at,status,resource:booking_resources(name),location:business_locations(name),organization:organizations(name),service:organization_services(name)"
        appts = api_call(appt_url)
        if not appts:
            api_call(f"{SUPABASE_URL}/rest/v1/reminder_events?id=eq.{item_id}", method="PATCH", data={
                "status": "cancelled", "failure_reason": "Appointment missing"
            })
            continue

        appt = appts[0]
        status = appt.get("status")
        if status in ["cancelled", "completed", "no_show"] and event_type != "cancellation":
            api_call(f"{SUPABASE_URL}/rest/v1/reminder_events?id=eq.{item_id}", method="PATCH", data={
                "status": "cancelled", "failure_reason": f"Appointment status is {status}"
            })
            continue

        patient_name = appt.get("customer_name") or "Patient"
        raw_doc = (appt.get("resource") or {}).get("name") or "Khurshid Alam"
        doc_name = raw_doc.replace("Dr. ", "").replace("Dr ", "")
        clinic_name = (appt.get("organization") or {}).get("name") or "Dr Alam Clinic"
        chamber_name = (appt.get("location") or {}).get("name") or "Ranikuthi Chamber"
        service_name = (appt.get("service") or {}).get("name") or "OPD Consultation"
        ref_code = f"OR-{appt_id.replace('-', '')[:6].upper()}"

        try:
            dt = datetime.datetime.fromisoformat(appt.get("starts_at").replace("Z", "+00:00"))
            # Convert to IST (UTC + 5:30)
            ist = dt + datetime.timedelta(hours=5, minutes=30)
            date_str = ist.strftime("%d %B %Y")
            time_str = ist.strftime("%I:%M %p").lstrip("0")
        except Exception:
            date_str = "Today"
            time_str = "Scheduled Time"

        if event_type == "confirmation":
            tpl_name = "omnirelay_booking_confirmation"
            components = [{
                "type": "body",
                "parameters": [
                    {"type": "text", "text": patient_name},
                    {"type": "text", "text": doc_name},
                    {"type": "text", "text": clinic_name},
                    {"type": "text", "text": service_name},
                    {"type": "text", "text": date_str},
                    {"type": "text", "text": time_str},
                    {"type": "text", "text": chamber_name},
                    {"type": "text", "text": ref_code}
                ]
            }]
        elif event_type in ["reminder_24h", "reminder_2h"]:
            tpl_name = "omnirelay_appointment_reminder"
            components = [{
                "type": "body",
                "parameters": [
                    {"type": "text", "text": patient_name},
                    {"type": "text", "text": doc_name},
                    {"type": "text", "text": date_str},
                    {"type": "text", "text": time_str},
                    {"type": "text", "text": chamber_name},
                    {"type": "text", "text": ref_code}
                ]
            }]
        else:
            api_call(f"{SUPABASE_URL}/rest/v1/reminder_events?id=eq.{item_id}", method="PATCH", data={
                "status": "cancelled", "failure_reason": f"Unhandled type {event_type}"
            })
            continue

        phone = recipient or appt.get("customer_phone")
        success, res = send_whatsapp(phone, tpl_name, components)
        now_ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
        if success:
            api_call(f"{SUPABASE_URL}/rest/v1/reminder_events?id=eq.{item_id}", method="PATCH", data={
                "status": "sent", "sent_at": now_ts, "provider_message_id": res
            })
            sent_count += 1
            log(f"Sent {event_type} to {phone} (wamid: {res})")
        else:
            api_call(f"{SUPABASE_URL}/rest/v1/reminder_events?id=eq.{item_id}", method="PATCH", data={
                "status": "failed", "failure_reason": str(res)
            })
    return sent_count

def process_doctor_queues():
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    # 1. Materialize upcoming shifts (1 hour ahead)
    api_call(f"{SUPABASE_URL}/rest/v1/rpc/materialize_due_doctor_queue_dispatches", method="POST", data={"p_now": now_iso})

    # 2. Claim due dispatches
    claimed = api_call(f"{SUPABASE_URL}/rest/v1/rpc/claim_due_doctor_queue_dispatches", method="POST", data={"p_limit": 20})
    if not claimed or not isinstance(claimed, list):
        return 0

    sent_count = 0
    for item in claimed:
        item_id = item.get("id")
        res_id = item.get("resource_id")
        rule_id = item.get("availability_rule_id")
        org_id = item.get("organization_id")
        shift_starts_at = item.get("shift_starts_at")
        shift_date = item.get("shift_date")

        # Fetch Doctor Profile & Rule
        res_url = f"{SUPABASE_URL}/rest/v1/booking_resources?id=eq.{res_id}&select=name,provider_profiles(contact_phone,queue_notifications_enabled,whatsapp_queue_consent_at)"
        rule_url = f"{SUPABASE_URL}/rest/v1/availability_rules?id=eq.{rule_id}&select=start_time,end_time,location:business_locations(name)"
        org_url = f"{SUPABASE_URL}/rest/v1/organizations?id=eq.{org_id}&select=name"

        res_data = api_call(res_url)
        rule_data = api_call(rule_url)
        org_data = api_call(org_url)

        if not res_data or not rule_data:
            continue

        res_row = res_data[0]
        profiles = res_row.get("provider_profiles") or []
        profile = profiles[0] if isinstance(profiles, list) and len(profiles) > 0 else (profiles if isinstance(profiles, dict) else {})

        if not profile.get("queue_notifications_enabled") or not profile.get("whatsapp_queue_consent_at"):
            api_call(f"{SUPABASE_URL}/rest/v1/doctor_queue_dispatches?id=eq.{item_id}", method="PATCH", data={
                "status": "cancelled", "failure_reason": "Consent or notifications disabled"
            })
            continue

        # Count live appointments for this shift
        rule = rule_data[0]
        chamber_name = (rule.get("location") or {}).get("name") or "Ranikuthi Chamber"
        clinic_name = (org_data[0].get("name") if org_data else None) or "Dr Alam Clinic"
        raw_doc = res_row.get("name") or "Khurshid Alam"
        doc_name = raw_doc.replace("Dr. ", "").replace("Dr ", "")

        end_time_str = rule.get("end_time")
        shift_end_iso = f"{shift_date}T{end_time_str}+05:30"

        # Count
        count_url = f"{SUPABASE_URL}/rest/v1/appointments?organization_id=eq.{org_id}&resource_id=eq.{res_id}&starts_at=gte.{shift_starts_at}&starts_at=lt.{shift_end_iso}&status=neq.cancelled&select=id"
        appts = api_call(count_url)
        live_count = len(appts) if isinstance(appts, list) else 0

        try:
            dt = datetime.datetime.fromisoformat(shift_starts_at.replace("Z", "+00:00"))
            ist = dt + datetime.timedelta(hours=5, minutes=30)
            shift_formatted = ist.strftime("%d %b %Y, %I:%M %p").lstrip("0")
        except Exception:
            shift_formatted = shift_starts_at

        shift_str = f"{shift_formatted} · {chamber_name}"
        components = [{
            "type": "body",
            "parameters": [
                {"type": "text", "text": doc_name},
                {"type": "text", "text": clinic_name},
                {"type": "text", "text": shift_str},
                {"type": "text", "text": str(live_count)}
            ]
        }]

        doctor_phone = profile.get("contact_phone") or item.get("recipient_phone")
        success, res = send_whatsapp(doctor_phone, "omnirelay_doctor_queue", components)
        now_ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
        if success:
            api_call(f"{SUPABASE_URL}/rest/v1/doctor_queue_dispatches?id=eq.{item_id}", method="PATCH", data={
                "status": "sent", "booking_count": live_count, "provider_response": {"wamid": res, "live_count": live_count}
            })
            sent_count += 1
            log(f"Sent Doctor Queue to Dr {doc_name} ({doctor_phone}) for shift {shift_str} [count: {live_count}] (wamid: {res})")
        else:
            api_call(f"{SUPABASE_URL}/rest/v1/doctor_queue_dispatches?id=eq.{item_id}", method="PATCH", data={
                "status": "failed", "failure_reason": str(res)
            })

    return sent_count

def run_once():
    r_count = process_reminders()
    q_count = process_doctor_queues()
    if r_count > 0 or q_count > 0:
        log(f"Processed: {r_count} appointment reminders, {q_count} doctor queues.")

def main():
    log("OmniRelay 24/7 Automated Reminder Daemon started.")
    loop_mode = "--daemon" in sys.argv or "-d" in sys.argv
    if not loop_mode:
        run_once()
        return

    log("Running in continuous daemon mode (60s tick interval).")
    while True:
        try:
            run_once()
        except Exception as e:
            log(f"Daemon Loop Exception: {e}")
        time.sleep(60)

if __name__ == "__main__":
    main()
