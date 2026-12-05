-- Security Hardening: Restrict authenticated users from mutating attribution/redirect columns on patient_feedback
DROP POLICY IF EXISTS patient_feedback_org_read ON public.patient_feedback;

CREATE POLICY patient_feedback_org_select ON public.patient_feedback
  FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

CREATE POLICY patient_feedback_org_update_escalation ON public.patient_feedback
  FOR UPDATE TO authenticated
  USING (private.is_organization_member(organization_id, 'member'))
  WITH CHECK (private.is_organization_member(organization_id, 'member'));

CREATE OR REPLACE FUNCTION private.guard_patient_feedback_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.review_token IS DISTINCT FROM OLD.review_token
       OR NEW.google_review_url IS DISTINCT FROM OLD.google_review_url
       OR NEW.review_click_count IS DISTINCT FROM OLD.review_click_count
       OR NEW.review_link_clicked_at IS DISTINCT FROM OLD.review_link_clicked_at
       OR NEW.patient_phone IS DISTINCT FROM OLD.patient_phone THEN
      RAISE EXCEPTION 'Forbidden: immutable attribution or redirect columns cannot be modified by workspace users';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_patient_feedback_immutable ON public.patient_feedback;
CREATE TRIGGER trg_guard_patient_feedback_immutable
  BEFORE UPDATE ON public.patient_feedback
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_patient_feedback_immutable_fields();
