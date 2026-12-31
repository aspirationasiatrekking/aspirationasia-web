-- Run as postgres in Supabase SQL Editor AFTER the operations migration.
-- No Supabase service role key is needed by the application.
BEGIN;
CREATE OR REPLACE FUNCTION app_auth_guard.staff_identity_matches(p_user_id uuid,p_email text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM auth.users u
        WHERE u.id=p_user_id AND lower(u.email)=lower(p_email)
        AND u.email_confirmed_at IS NOT NULL AND NOT coalesce(u.is_anonymous,false));
$$;
REVOKE ALL ON FUNCTION app_auth_guard.staff_identity_matches(uuid,text)
FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_migrator, aspiration_staff;
GRANT USAGE ON SCHEMA app_auth_guard TO aspiration_migrator;
GRANT EXECUTE ON FUNCTION app_auth_guard.staff_identity_matches(uuid,text)
TO aspiration_staff, aspiration_migrator;
CREATE OR REPLACE FUNCTION app_auth_guard.is_staff_session_active(p_session_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
    SELECT EXISTS (
        SELECT 1 FROM auth.sessions s WHERE s.id=p_session_id AND s.user_id=p_user_id
        AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
        AND NOT EXISTS (
            SELECT 1 FROM app.staff_accounts a JOIN app.staff_access_cutoffs c ON c.staff_id=a.id
            WHERE a.auth_user_id=p_user_id AND s.created_at<=c.not_before
        )
    );
$$;
-- Used by employee management to fail closed until the session cutoff guard is installed.
COMMIT;
