-- Composite & lookup indexes identified in Jan 1 release performance audit

CREATE INDEX IF NOT EXISTS idx_booking_payments_provider_order
  ON public.booking_payments (provider_order_id)
  WHERE provider_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_conversations_org_updated_at
  ON public.conversations (organization_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_org_service_contact_status
  ON public.conversations (organization_id, service, contact_address, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_org_timestamp
  ON public.messages (organization_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_messages_org_conv_incoming_ts
  ON public.messages (organization_id, conversation_id, timestamp DESC)
  WHERE direction = 'incoming';

CREATE INDEX IF NOT EXISTS idx_messages_org_incoming_contact_ts
  ON public.messages (organization_id, contact_address, timestamp DESC)
  WHERE direction = 'incoming';

CREATE INDEX IF NOT EXISTS idx_appointments_org_status_start
  ON public.appointments (organization_id, status, starts_at);

CREATE INDEX IF NOT EXISTS idx_appointments_org_location_start
  ON public.appointments (organization_id, location_id, starts_at);

CREATE INDEX IF NOT EXISTS idx_operational_events_org_source_unresolved
  ON public.operational_events (organization_id, event_source, created_at DESC)
  WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_patient_documents_org_created
  ON public.patient_documents (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_patient_documents_patient_created
  ON public.patient_documents (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_patient_profiles_verified_phone
  ON public.patient_profiles (normalized_phone)
  WHERE identity_status IN ('verified', 'staff_verified') AND normalized_phone IS NOT NULL;
