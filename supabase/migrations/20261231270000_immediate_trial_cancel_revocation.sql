-- ============================================================================
-- Trial Cancellation Immediate Revocation vs Paid Period-End Grace:
-- - TRIALING: cancelling during a 7-day trial immediately sets entitlements.status
--   to 'cancelled', sets trial_ends_at = now(), deactivates voice_agent_configs,
--   and disables live/connected WhatsApp channel_connections.
-- - ACTIVE (Paid Plan): keeps period-end grace (cancel_at_period_end = true,
--   mandate_status = 'cancelled', access remains active until current_period_end).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cancel_trial_or_subscription(
  p_organization_id uuid,
  p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent public.entitlements%rowtype;
  v_now timestamptz := now();
  v_is_trial boolean;
  v_effective_until timestamptz;
BEGIN
  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id FOR UPDATE;
  IF v_ent.organization_id IS NULL THEN
    RAISE EXCEPTION 'Entitlement record not found';
  END IF;

  v_is_trial := (v_ent.status = 'trialing');
  v_effective_until := CASE
    WHEN v_is_trial THEN v_now
    ELSE coalesce(v_ent.current_period_end, v_now)
  END;

  IF v_is_trial THEN
    UPDATE public.entitlements
    SET status = 'cancelled',
        trial_ends_at = v_now,
        mandate_status = CASE WHEN mandate_subscription_id IS NOT NULL THEN 'cancelled' ELSE mandate_status END,
        cancel_at_period_end = false,
        extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object(
          'cancelled_at', v_now,
          'cancel_reason', nullif(trim(coalesce(p_reason, '')), ''),
          'cancelled_during_trial', true,
          'revoked_immediately', true
        ),
        updated_at = v_now
    WHERE organization_id = p_organization_id;

    UPDATE public.voice_agent_configs
    SET is_active = false,
        updated_at = v_now
    WHERE org_id = p_organization_id;

    UPDATE public.channel_connections
    SET status = 'disabled',
        updated_at = v_now
    WHERE organization_id = p_organization_id
      AND channel = 'whatsapp'
      AND status IN ('live', 'connected');
  ELSE
    UPDATE public.entitlements
    SET mandate_status = CASE WHEN mandate_subscription_id IS NOT NULL THEN 'cancelled' ELSE mandate_status END,
        cancel_at_period_end = true,
        extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object(
          'cancelled_at', v_now,
          'cancel_reason', nullif(trim(coalesce(p_reason, '')), ''),
          'cancelled_during_trial', false
        ),
        updated_at = v_now
    WHERE organization_id = p_organization_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'was_trial', v_is_trial,
    'revoked_immediately', v_is_trial,
    'mandate_status', CASE WHEN v_ent.mandate_subscription_id IS NOT NULL THEN 'cancelled' ELSE v_ent.mandate_status END,
    'access_until', v_effective_until,
    'cancel_at_period_end', NOT v_is_trial
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_trial_or_subscription(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_trial_or_subscription(uuid, text) TO service_role;
