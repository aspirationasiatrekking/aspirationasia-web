"""Staff lifecycle, CRM and reservation foundation."""

import sqlalchemy as sa
from alembic import op

revision = "d4c8f0e1a2b3"
down_revision = "9b7f32e61c04"
branch_labels = None
depends_on = None


def install_function(sql: str) -> None:
    # psycopg may reject multiple commands in a prepared statement.
    function, grants = sql.split("$$;", 1)
    op.execute(sa.DDL(function + "$$;"))
    for statement in grants.split(";"):
        if statement.strip():
            op.execute(statement.strip())


def upgrade() -> None:
    op.create_table(
        "customers",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(254), nullable=False, unique=True),
        sa.Column("phone", sa.String(50), nullable=False, server_default=sa.text("''")),
        sa.Column(
            "country", sa.String(100), nullable=False, server_default=sa.text("''")
        ),
        sa.Column("notes", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("char_length(btrim(name)) > 0", name="name"),
        sa.CheckConstraint(
            "email = lower(btrim(email)) AND char_length(email) > 3", name="email"
        ),
        sa.CheckConstraint("char_length(notes) <= 4000", name="notes"),
        sa.CheckConstraint("version >= 1", name="version"),
        schema="app",
    )
    op.create_table(
        "reservation_requests",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "package_id",
            sa.Uuid(),
            sa.ForeignKey("app.packages.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("phone", sa.String(50), nullable=False),
        sa.Column("country", sa.String(100), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("people", sa.Integer(), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column(
            "status", sa.String(20), nullable=False, server_default=sa.text("'pending'")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("people BETWEEN 1 AND 1000", name="people"),
        sa.CheckConstraint(
            "status IN ('pending','accepted','declined')", name="status"
        ),
        sa.CheckConstraint("char_length(message) <= 2000", name="message"),
        sa.CheckConstraint(
            "email = lower(btrim(email)) AND char_length(email) > 3", name="email"
        ),
        schema="app",
    )
    op.create_index(
        "ix_reservation_requests_created_at",
        "reservation_requests",
        ["created_at"],
        schema="app",
    )
    op.create_index(
        "ix_reservation_requests_email_created_at",
        "reservation_requests",
        ["email", "created_at"],
        schema="app",
    )
    op.create_table(
        "bookings",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "customer_id",
            sa.Uuid(),
            sa.ForeignKey("app.customers.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "package_id",
            sa.Uuid(),
            sa.ForeignKey("app.packages.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "request_id",
            sa.Uuid(),
            sa.ForeignKey("app.reservation_requests.id", ondelete="RESTRICT"),
            unique=True,
        ),
        sa.Column("package_title", sa.String(200), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("people", sa.Integer(), nullable=False),
        sa.Column("departure_kind", sa.String(12), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("unit_minor", sa.BigInteger(), nullable=True),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column(
            "status", sa.String(20), nullable=False, server_default=sa.text("'pending'")
        ),
        sa.Column("notes", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("people BETWEEN 1 AND 1000", name="people"),
        sa.CheckConstraint("end_date >= start_date", name="date"),
        sa.CheckConstraint(
            "departure_kind IN ('fixed','private')", name="departure_kind"
        ),
        sa.CheckConstraint(
            "currency IN ('USD','NPR','EUR','GBP','AUD','CAD','INR')", name="currency"
        ),
        sa.CheckConstraint(
            "unit_minor IS NULL OR unit_minor BETWEEN 1 AND 100000000", name="price"
        ),
        sa.CheckConstraint(
            "source IN ('website','whatsapp','email','phone','walk_in','agency')",
            name="source",
        ),
        sa.CheckConstraint(
            "status IN ('pending','confirmed','in_progress','completed','cancelled')",
            name="status",
        ),
        sa.CheckConstraint("version >= 1", name="version"),
        sa.CheckConstraint("char_length(notes) <= 4000", name="notes"),
        schema="app",
    )
    op.create_index(
        "ix_bookings_package_id_start_date_status",
        "bookings",
        ["package_id", "start_date", "status"],
        schema="app",
    )
    op.create_index(
        "ix_bookings_customer_id", "bookings", ["customer_id"], schema="app"
    )
    op.create_index("ix_bookings_status", "bookings", ["status"], schema="app")
    op.create_table(
        "departure_capacity",
        sa.Column(
            "package_id",
            sa.Uuid(),
            sa.ForeignKey("app.packages.id", ondelete="RESTRICT"),
            primary_key=True,
        ),
        sa.Column("start_date", sa.Date(), primary_key=True),
        sa.Column("capacity", sa.Integer(), nullable=False),
        sa.CheckConstraint("capacity BETWEEN 1 AND 10000", name="capacity"),
        schema="app",
    )
    op.create_table(
        "staff_access_cutoffs",
        sa.Column(
            "staff_id",
            sa.Uuid(),
            sa.ForeignKey("app.staff_accounts.id", ondelete="RESTRICT"),
            primary_key=True,
        ),
        sa.Column("not_before", sa.DateTime(timezone=True), nullable=False),
        schema="app",
    )
    op.create_table(
        "operations_audit",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "actor_id",
            sa.Uuid(),
            sa.ForeignKey("app.staff_accounts.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("action", sa.String(60), nullable=False),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        schema="app",
    )
    op.create_index(
        "ix_operations_audit_created_at",
        "operations_audit",
        ["created_at"],
        schema="app",
    )
    # All records are private. Runtime permissions are deliberately column scoped.
    for table in (
        "customers",
        "reservation_requests",
        "bookings",
        "departure_capacity",
        "staff_access_cutoffs",
        "operations_audit",
    ):
        op.execute(f"ALTER TABLE app.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"REVOKE ALL ON app.{table} FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff"
        )
        op.execute(f"GRANT SELECT ON app.{table} TO aspiration_staff")
        op.execute(
            f"CREATE POLICY {table}_staff_read ON app.{table} FOR SELECT TO aspiration_staff USING (true)"
        )
    for table, columns in (
        ("customers", "name,email,phone,country,notes"),
        (
            "bookings",
            "customer_id,package_id,request_id,package_title,start_date,end_date,people,departure_kind,currency,unit_minor,source,notes",
        ),
        ("departure_capacity", "package_id,start_date,capacity"),
        ("operations_audit", "actor_id,action,entity_id"),
    ):
        op.execute(f"GRANT INSERT ({columns}) ON app.{table} TO aspiration_staff")
        op.execute(
            f"CREATE POLICY {table}_staff_insert ON app.{table} FOR INSERT TO aspiration_staff WITH CHECK (true)"
        )
    for table, columns in (
        ("customers", "name,email,phone,country,notes,version,updated_at"),
        ("bookings", "status,version,updated_at,unit_minor,notes"),
        ("reservation_requests", "status"),
        ("departure_capacity", "capacity"),
    ):
        op.execute(f"GRANT UPDATE ({columns}) ON app.{table} TO aspiration_staff")
        op.execute(
            f"CREATE POLICY {table}_staff_update ON app.{table} FOR UPDATE TO aspiration_staff USING (true) WITH CHECK (true)"
        )

    op.execute("""
        INSERT INTO app.permissions(code,name) VALUES
        ('customers.read','View customers'),('customers.manage','Manage customers'),
        ('bookings.read','View reservations'),('bookings.manage','Manage reservations')
    """)
    op.execute("""
        INSERT INTO app.roles(code,name,is_system) VALUES
        ('manager','Operations Manager',true),('sales_agent','Sales Agent',true),
        ('content_editor','Content Editor',true),('accountant','Accountant (read only)',true)
    """)
    op.execute("""
        INSERT INTO app.role_permissions(role_id,permission_code)
        SELECT r.id,p.code FROM app.roles r CROSS JOIN app.permissions p
        WHERE (r.code='super_admin' AND p.code IN ('customers.read','customers.manage','bookings.read','bookings.manage'))
        OR (r.code IN ('manager','sales_agent') AND p.code IN ('admin.access','packages.read','customers.read','customers.manage','bookings.read','bookings.manage'))
        OR (r.code='accountant' AND p.code IN ('admin.access','customers.read','bookings.read'))
        OR (r.code='content_editor' AND p.code IN ('admin.access','packages.read','packages.create','packages.update','homepage.read','homepage.manage','navigation.read','navigation.manage'))
    """)
    # The auth guard is owned by postgres, not the app migration role.
    op.execute("GRANT USAGE ON SCHEMA app TO postgres")
    op.execute("GRANT SELECT (id, auth_user_id) ON app.staff_accounts TO postgres")
    op.execute("GRANT SELECT ON app.staff_access_cutoffs TO postgres")
    op.execute(
        "CREATE POLICY staff_accounts_operations_guard_read ON app.staff_accounts FOR SELECT TO postgres USING (true)"
    )
    op.execute(
        "CREATE POLICY staff_access_cutoffs_guard_read ON app.staff_access_cutoffs FOR SELECT TO postgres USING (true)"
    )

    # Existing staff/account and role tables remain read-only for the API role.
    # This function accepts only fixed lower-privilege roles; super admins cannot
    # change their own access or edit any protected super-admin account.
    install_function("""
        CREATE FUNCTION app.manage_employee(
            actor uuid, target uuid, auth_id uuid, name_value text,
            email_value text, role_code text, status_value text, expected_at timestamptz
        ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
        SET search_path = pg_catalog AS $$
        DECLARE assigned_role uuid; result uuid;
        BEGIN
            PERFORM pg_catalog.pg_advisory_xact_lock(83241001);
            IF NOT EXISTS (
                SELECT 1 FROM app.staff_accounts s JOIN app.staff_roles sr ON sr.staff_account_id=s.id
                JOIN app.roles r ON r.id=sr.role_id
                WHERE s.id=actor AND s.status='active' AND r.code='super_admin' AND r.is_active
            ) THEN RAISE EXCEPTION 'Staff management denied' USING ERRCODE='42501'; END IF;
            IF role_code NOT IN ('employee','manager','sales_agent','content_editor','accountant')
                OR status_value NOT IN ('active','disabled') OR role_code IS NULL OR status_value IS NULL
                THEN RAISE EXCEPTION 'Invalid staff values' USING ERRCODE='23514'; END IF;
            SELECT id INTO assigned_role FROM app.roles WHERE code=role_code AND is_active;
            IF assigned_role IS NULL OR EXISTS (
                SELECT 1 FROM app.role_permissions WHERE role_id=assigned_role AND permission_code IN ('staff.manage','roles.manage')
            ) THEN RAISE EXCEPTION 'Role unavailable' USING ERRCODE='23514'; END IF;
            IF target IS NULL THEN
                IF EXISTS (SELECT 1 FROM app.staff_accounts WHERE lower(email)=lower(email_value)) THEN
                    RAISE EXCEPTION 'Email already linked' USING ERRCODE='23505'; END IF;
                INSERT INTO app.staff_accounts(auth_user_id,display_name,email,status)
                VALUES(auth_id,name_value,lower(email_value),status_value) RETURNING id INTO result;
            ELSE
                IF target=actor OR EXISTS (
                    SELECT 1 FROM app.staff_roles sr JOIN app.roles r ON r.id=sr.role_id
                    WHERE sr.staff_account_id=target AND r.code='super_admin'
                ) THEN RAISE EXCEPTION 'Protected account' USING ERRCODE='42501'; END IF;
                UPDATE app.staff_accounts SET status=status_value,display_name=name_value,
                    updated_at=clock_timestamp() WHERE id=target AND updated_at=expected_at RETURNING id INTO result;
                IF result IS NULL THEN RETURN NULL; END IF;
                DELETE FROM app.staff_roles WHERE staff_account_id=result;
            END IF;
            INSERT INTO app.staff_roles(staff_account_id,role_id) VALUES(result,assigned_role);
            INSERT INTO app.staff_access_cutoffs(staff_id,not_before) VALUES(result,clock_timestamp())
            ON CONFLICT(staff_id) DO UPDATE SET not_before=excluded.not_before;
            INSERT INTO app.operations_audit(actor_id,action,entity_id)
                VALUES(actor,CASE WHEN target IS NULL THEN 'employee.link' ELSE 'employee.change' END,result);
            RETURN result;
        END;
        $$;
        REVOKE ALL ON FUNCTION app.manage_employee(uuid,uuid,uuid,text,text,text,text,timestamptz)
            FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff;
        GRANT EXECUTE ON FUNCTION app.manage_employee(uuid,uuid,uuid,text,text,text,text,timestamptz) TO aspiration_staff;
    """)
    # Serialize against existing package publication and edit operations.
    install_function("""
        CREATE FUNCTION app.lock_booking_package(p_id uuid) RETURNS boolean
        LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        BEGIN
            PERFORM id FROM app.packages WHERE id=p_id AND status='published' FOR UPDATE;
            RETURN FOUND;
        END;
        $$;
        REVOKE ALL ON FUNCTION app.lock_booking_package(uuid) FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff;
        GRANT EXECUTE ON FUNCTION app.lock_booking_package(uuid) TO aspiration_staff;
    """)
    install_function("""
        CREATE FUNCTION app.check_booking_transition() RETURNS trigger
        LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE cap integer; used bigint; current_kind text; dep_status text;
        BEGIN
            IF NEW.status=OLD.status THEN
                IF OLD.status<>'pending' AND NEW.unit_minor IS DISTINCT FROM OLD.unit_minor THEN
                    RAISE EXCEPTION 'Only pending quotes can change' USING ERRCODE='23514';
                END IF;
                RETURN NEW;
            END IF;
            IF NOT ((OLD.status='pending' AND NEW.status IN ('confirmed','cancelled'))
                OR (OLD.status='confirmed' AND NEW.status IN ('in_progress','cancelled'))
                OR (OLD.status='in_progress' AND NEW.status='completed')) THEN
                RAISE EXCEPTION 'Invalid booking transition' USING ERRCODE='23514';
            END IF;
            IF NEW.status='confirmed' THEN
                PERFORM id FROM app.packages WHERE id=NEW.package_id AND status='published' FOR UPDATE;
                IF NOT FOUND OR NEW.unit_minor IS NULL OR NEW.start_date<(now() AT TIME ZONE 'Asia/Kathmandu')::date THEN
                    RAISE EXCEPTION 'Booking unavailable' USING ERRCODE='23514';
                END IF;
                SELECT dep->>'status' INTO dep_status FROM app.package_details d,
                    LATERAL jsonb_array_elements(d.details->'departures') dep
                    WHERE d.package_id=NEW.package_id AND dep->>'start_date'=NEW.start_date::text;
                current_kind=CASE WHEN dep_status IS NULL THEN 'private' ELSE 'fixed' END;
                IF current_kind<>NEW.departure_kind OR coalesce(dep_status,'') IN ('sold_out','cancelled') THEN
                    RAISE EXCEPTION 'Departure unavailable' USING ERRCODE='23514';
                END IF;
                IF current_kind='fixed' THEN
                    SELECT capacity INTO cap FROM app.departure_capacity WHERE package_id=NEW.package_id AND start_date=NEW.start_date;
                    SELECT coalesce(sum(people),0) INTO used FROM app.bookings WHERE package_id=NEW.package_id
                        AND start_date=NEW.start_date AND departure_kind='fixed' AND status IN ('confirmed','in_progress','completed');
                    IF cap IS NULL OR used+NEW.people>cap THEN
                        RAISE EXCEPTION 'Insufficient departure capacity' USING ERRCODE='23514';
                    END IF;
                END IF;
            END IF;
            IF (NEW.status='in_progress' AND NEW.start_date>(now() AT TIME ZONE 'Asia/Kathmandu')::date)
               OR (NEW.status='completed' AND NEW.end_date>(now() AT TIME ZONE 'Asia/Kathmandu')::date) THEN
                RAISE EXCEPTION 'Trip dates do not permit transition' USING ERRCODE='23514';
            END IF;
            RETURN NEW;
        END;
        $$;
        REVOKE ALL ON FUNCTION app.check_booking_transition() FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff;
        CREATE TRIGGER booking_transition_guard BEFORE UPDATE ON app.bookings
            FOR EACH ROW EXECUTE FUNCTION app.check_booking_transition();
    """)
    install_function("""
        CREATE FUNCTION app.check_departure_capacity() RETURNS trigger
        LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE used bigint;
        BEGIN
            PERFORM id FROM app.packages WHERE id=NEW.package_id AND status='published' FOR UPDATE;
            IF NOT FOUND OR NOT EXISTS (
                SELECT 1 FROM app.package_details d,LATERAL jsonb_array_elements(d.details->'departures') dep
                WHERE d.package_id=NEW.package_id AND dep->>'start_date'=NEW.start_date::text
            ) THEN RAISE EXCEPTION 'Invalid fixed departure' USING ERRCODE='23514'; END IF;
            SELECT coalesce(sum(people),0) INTO used FROM app.bookings WHERE package_id=NEW.package_id
                AND start_date=NEW.start_date AND departure_kind='fixed' AND status IN ('confirmed','in_progress','completed');
            IF used>NEW.capacity THEN RAISE EXCEPTION 'Capacity below confirmed seats' USING ERRCODE='23514'; END IF;
            RETURN NEW;
        END;
        $$;
        REVOKE ALL ON FUNCTION app.check_departure_capacity() FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff;
        CREATE TRIGGER departure_capacity_guard BEFORE INSERT OR UPDATE ON app.departure_capacity
            FOR EACH ROW EXECUTE FUNCTION app.check_departure_capacity();
    """)
    # Public role can submit only a bounded request; it cannot read or modify PII.
    # Throttle global and email submissions atomically, including concurrent calls.
    install_function("""
        CREATE FUNCTION app.submit_reservation_request(
            p_submission uuid,p_slug text,p_name text,p_email text,p_phone text,p_country text,
            p_date date,p_people integer,p_message text
        ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE pkg uuid; result uuid;
        BEGIN
            IF p_submission IS NULL OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 120
                OR p_email IS NULL OR char_length(p_email) NOT BETWEEN 5 AND 254
                OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
                OR p_phone IS NULL OR char_length(p_phone)>50 OR p_country IS NULL OR char_length(p_country)>100
                OR p_message IS NULL OR char_length(p_message)>2000
                OR p_people IS NULL OR p_people NOT BETWEEN 1 AND 1000
                OR p_date IS NULL OR p_date < (now() AT TIME ZONE 'Asia/Kathmandu')::date
                OR p_date > (now() AT TIME ZONE 'Asia/Kathmandu')::date+730
                THEN RETURN NULL; END IF;
            SELECT id INTO pkg FROM app.packages WHERE slug=p_slug AND status='published' FOR SHARE;
            IF pkg IS NULL OR EXISTS (
                SELECT 1 FROM app.package_details d,
                LATERAL jsonb_array_elements(d.details->'departures') dep
                WHERE d.package_id=pkg AND dep->>'start_date'=p_date::text
                AND dep->>'status' IN ('sold_out','cancelled')
            ) THEN RETURN NULL; END IF;
            PERFORM pg_catalog.pg_advisory_xact_lock(83241002);
            IF EXISTS (SELECT 1 FROM app.reservation_requests WHERE id=p_submission) THEN
                SELECT id INTO result FROM app.reservation_requests WHERE id=p_submission
                    AND package_id=pkg AND name=btrim(p_name) AND email=lower(p_email)
                    AND phone=p_phone AND country=p_country AND start_date=p_date AND people=p_people AND message=p_message;
                RETURN result;
            END IF;
            IF (SELECT count(*) FROM app.reservation_requests WHERE created_at>now()-interval '1 hour')>=100
                OR (SELECT count(*) FROM app.reservation_requests WHERE email=lower(p_email)
                    AND created_at>now()-interval '1 hour')>=3
                THEN RETURN NULL; END IF;
            INSERT INTO app.reservation_requests(id,package_id,name,email,phone,country,start_date,people,message)
                VALUES(p_submission,pkg,btrim(p_name),lower(p_email),p_phone,p_country,p_date,p_people,p_message)
                RETURNING id INTO result;
            RETURN result;
        END;
        $$;
        REVOKE ALL ON FUNCTION app.submit_reservation_request(uuid,text,text,text,text,text,date,integer,text)
            FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff;
        GRANT EXECUTE ON FUNCTION app.submit_reservation_request(uuid,text,text,text,text,text,date,integer,text) TO aspiration_app;
    """)


def downgrade() -> None:
    op.execute("DROP POLICY staff_accounts_operations_guard_read ON app.staff_accounts")
    # Destructive: do not downgrade with real customer/booking data.
    op.execute("DROP TRIGGER booking_transition_guard ON app.bookings")
    op.execute("DROP TRIGGER departure_capacity_guard ON app.departure_capacity")
    op.execute("DROP FUNCTION app.check_booking_transition()")
    op.execute("DROP FUNCTION app.check_departure_capacity()")
    op.execute(
        "DROP FUNCTION app.submit_reservation_request(uuid,text,text,text,text,text,date,integer,text)"
    )
    op.execute("DROP FUNCTION app.lock_booking_package(uuid)")
    op.execute(
        "DROP FUNCTION app.manage_employee(uuid,uuid,uuid,text,text,text,text,timestamptz)"
    )
    op.execute(
        "DELETE FROM app.staff_roles WHERE role_id IN (SELECT id FROM app.roles WHERE code IN ('manager','sales_agent','content_editor','accountant'))"
    )
    op.execute(
        "DELETE FROM app.role_permissions WHERE role_id IN (SELECT id FROM app.roles WHERE code IN ('manager','sales_agent','content_editor','accountant')) OR permission_code IN ('customers.read','customers.manage','bookings.read','bookings.manage')"
    )
    op.execute(
        "DELETE FROM app.roles WHERE code IN ('manager','sales_agent','content_editor','accountant')"
    )
    op.execute(
        "DELETE FROM app.permissions WHERE code IN ('customers.read','customers.manage','bookings.read','bookings.manage')"
    )
    for table in (
        "operations_audit",
        "staff_access_cutoffs",
        "departure_capacity",
        "bookings",
        "reservation_requests",
        "customers",
    ):
        op.drop_table(table, schema="app")
