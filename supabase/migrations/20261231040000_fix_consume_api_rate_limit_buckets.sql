-- Restore 'billing_order' and 'conversation_start' buckets into public.consume_api_rate_limit
-- (inadvertently omitted in 20260824150000_suppress_historical_reminder_alerts.sql).

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  window_start timestamptz;
  current_hits integer;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  IF p_bucket NOT IN (
    'team_invite',
    'team_role_change',
    'team_deactivate',
    'team_reactivate',
    'incident_create',
    'incident_update',
    'data_request_update',
    'doctor_bulk_import',
    'doctor_queue_setting',
    'doctor_queue_manual',
    'deposit_acceptance_prepare',
    'mobile_alert_test',
    'billing_order',
    'conversation_start'
  )
  OR p_limit < 1 OR p_limit > 100
  OR p_window_seconds < 60 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'invalid rate limit configuration';
  END IF;

  window_start := to_timestamp(
    floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds
  );

  INSERT INTO private.api_rate_limits (actor_user_id, bucket, window_started_at)
  VALUES (actor, p_bucket, window_start)
  ON CONFLICT (actor_user_id, bucket, window_started_at)
  DO UPDATE SET hit_count = private.api_rate_limits.hit_count + 1, updated_at = now()
  RETURNING hit_count INTO current_hits;

  RETURN current_hits <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(text, integer, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(text, integer, integer) TO authenticated;
