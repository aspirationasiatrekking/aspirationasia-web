-- Run as postgres AFTER the refinement migration.
BEGIN;
GRANT USAGE ON SCHEMA app_auth_guard TO aspiration_app;
CREATE OR REPLACE FUNCTION app_auth_guard.customer_session_email(p_session uuid,p_user uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    SELECT lower(u.email) FROM auth.users u
    JOIN auth.sessions s ON s.user_id=u.id
    WHERE u.id=p_user AND s.id=p_session AND u.email_confirmed_at IS NOT NULL
        AND NOT coalesce(u.is_anonymous,false)
        AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
        AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
        AND NOT EXISTS (SELECT 1 FROM app.staff_accounts a WHERE a.auth_user_id=u.id)
$$;
REVOKE ALL ON FUNCTION app_auth_guard.customer_session_email(uuid,uuid)
FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_migrator, aspiration_staff;
GRANT EXECUTE ON FUNCTION app_auth_guard.customer_session_email(uuid,uuid) TO aspiration_app;
COMMIT;
