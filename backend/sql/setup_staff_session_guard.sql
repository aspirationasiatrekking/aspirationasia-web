BEGIN;

CREATE SCHEMA app_auth_guard
    AUTHORIZATION postgres;

REVOKE ALL ON SCHEMA app_auth_guard
FROM PUBLIC, anon, authenticated, service_role,
     aspiration_app, aspiration_migrator, aspiration_staff;

GRANT USAGE ON SCHEMA app_auth_guard
TO aspiration_staff;

CREATE FUNCTION app_auth_guard.is_staff_session_active(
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

REVOKE ALL ON FUNCTION
app_auth_guard.is_staff_session_active(UUID, UUID)
FROM PUBLIC, anon, authenticated, service_role,
     aspiration_app, aspiration_migrator, aspiration_staff;

GRANT EXECUTE ON FUNCTION
app_auth_guard.is_staff_session_active(UUID, UUID)
TO aspiration_staff;

COMMIT;