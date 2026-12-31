BEGIN;
CREATE OR REPLACE FUNCTION app_auth_guard.is_staff_session_active(
    p_session_id UUID,
    p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM auth.sessions AS s
        WHERE s.id = p_session_id
        AND s.user_id = p_user_id
        AND (
            s.not_after IS NULL
            OR s.not_after > pg_catalog.statement_timestamp()
        )
    );
$$;

DROP FUNCTION IF EXISTS app_auth_guard.staff_identity_matches(uuid,text);
COMMIT;
