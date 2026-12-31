"""Add a protected operation for assigning a separate Super Admin account."""

import sqlalchemy as sa
from alembic import op

revision = "e6f4a1b29d07"
down_revision = "f51a28bc902d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        sa.DDL(
            """
            CREATE FUNCTION app.assign_super_admin(
                actor uuid,
                auth_id uuid,
                email_value text,
                name_value text
            ) RETURNS uuid
            LANGUAGE plpgsql
            SECURITY DEFINER
            SET search_path = pg_catalog
            AS $$
            DECLARE
                result uuid;
                assigned_role uuid;
            BEGIN
                PERFORM pg_catalog.pg_advisory_xact_lock(83241001);

                IF NOT EXISTS (
                    SELECT 1
                    FROM app.staff_accounts s
                    JOIN app.staff_roles sr ON sr.staff_account_id = s.id
                    JOIN app.roles r ON r.id = sr.role_id
                    WHERE s.id = actor
                      AND s.status = 'active'
                      AND r.code = 'super_admin'
                      AND r.is_active
                      AND (
                          SELECT count(*)
                          FROM app.role_permissions rp
                          WHERE rp.role_id = r.id
                            AND rp.permission_code IN (
                                'staff.read',
                                'staff.manage',
                                'roles.manage'
                            )
                      ) = 3
                ) THEN
                    RAISE EXCEPTION 'Super Admin assignment denied'
                        USING ERRCODE = '42501';
                END IF;

                IF auth_id IS NULL
                   OR email_value IS NULL
                   OR name_value IS NULL
                   OR email_value <> lower(btrim(email_value))
                   OR char_length(btrim(email_value)) NOT BETWEEN 5 AND 254
                   OR char_length(btrim(name_value)) NOT BETWEEN 1 AND 120
                THEN
                    RAISE EXCEPTION 'Invalid Super Admin identity'
                        USING ERRCODE = '23514';
                END IF;

                IF NOT app_auth_guard.staff_identity_matches(auth_id, email_value)
                THEN
                    RAISE EXCEPTION 'Unverified Super Admin identity'
                        USING ERRCODE = '23514';
                END IF;

                IF EXISTS (
                    SELECT 1
                    FROM app.staff_accounts
                    WHERE auth_user_id = auth_id
                       OR lower(email) = email_value
                ) THEN
                    RAISE EXCEPTION 'Auth account already linked'
                        USING ERRCODE = '23505';
                END IF;

                SELECT id
                INTO assigned_role
                FROM app.roles
                WHERE code = 'super_admin'
                  AND is_active;

                IF assigned_role IS NULL THEN
                    RAISE EXCEPTION 'Super Admin role unavailable'
                        USING ERRCODE = '23514';
                END IF;

                INSERT INTO app.staff_accounts (
                    auth_user_id, display_name, email, status
                )
                VALUES (
                    auth_id, btrim(name_value), email_value, 'active'
                )
                RETURNING id INTO result;

                INSERT INTO app.staff_roles (staff_account_id, role_id)
                VALUES (result, assigned_role);

                INSERT INTO app.operations_audit (actor_id, action, entity_id)
                VALUES (actor, 'super_admin.assign', result);

                RETURN result;
            END;
            $$;
            """
        )
    )
    op.execute(
        """
        REVOKE ALL ON FUNCTION app.assign_super_admin(uuid,uuid,text,text)
        FROM PUBLIC, anon, authenticated, service_role,
             aspiration_app, aspiration_migrator, aspiration_staff
        """
    )
    op.execute(
        """
        GRANT EXECUTE ON FUNCTION app.assign_super_admin(uuid,uuid,text,text)
        TO aspiration_staff
        """
    )


def downgrade() -> None:
    op.execute("DROP FUNCTION app.assign_super_admin(uuid,uuid,text,text)")
