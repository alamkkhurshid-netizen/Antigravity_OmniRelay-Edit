-- Allow 'voice' and 'Voice' in appointments_source_check so AI Receptionist bookings persist cleanly
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_source_check;
ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_source_check
  CHECK (source = ANY (ARRAY['dashboard'::text, 'whatsapp'::text, 'instagram'::text, 'web'::text, 'import'::text, 'voice'::text, 'Voice'::text]));
