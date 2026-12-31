"""Centralize departures and add verified customer accounts."""

import sqlalchemy as sa
from alembic import op

revision = "f51a28bc902d"
down_revision = "d4c8f0e1a2b3"
branch_labels = None
depends_on = None


def function(sql: str, signature: str, role: str | None = None) -> None:
    op.execute(sa.DDL(sql))
    op.execute(
        f"REVOKE ALL ON FUNCTION {signature} FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff"
    )
    if role:
        op.execute(f"GRANT EXECUTE ON FUNCTION {signature} TO {role}")


def upgrade() -> None:
    op.create_table(
        "customer_portal_profiles",
        sa.Column("auth_user_id", sa.Uuid(), primary_key=True),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("phone", sa.String(50), nullable=False),
        sa.Column("country", sa.String(100), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        schema="app",
    )
    op.execute("ALTER TABLE app.customer_portal_profiles ENABLE ROW LEVEL SECURITY")
    op.execute(
        "REVOKE ALL ON app.customer_portal_profiles FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff"
    )
    # The auth guard runs as postgres; this policy exposes only auth identifiers
    # to that owner for preventing staff users becoming customer accounts.
    # Existing migration already granted those columns.

    function(
        """
        CREATE FUNCTION app.manage_departure(p_id uuid,p_date date,p_capacity integer,p_status text,p_note text)
        RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE doc jsonb; entries jsonb; used bigint;
        BEGIN
            IF p_date IS NULL OR p_date < (now() AT TIME ZONE 'Asia/Kathmandu')::date
                OR p_date > (now() AT TIME ZONE 'Asia/Kathmandu')::date+730
                OR p_capacity IS NULL OR p_capacity NOT BETWEEN 1 AND 10000
                OR p_status IS NULL OR p_status NOT IN ('available','guaranteed','sold_out','cancelled')
                OR p_note IS NULL OR char_length(p_note)>200 THEN RETURN false; END IF;
            PERFORM id FROM app.packages WHERE id=p_id AND status='published' FOR UPDATE;
            IF NOT FOUND THEN RETURN false; END IF;
            SELECT coalesce(sum(people),0) INTO used FROM app.bookings
                WHERE package_id=p_id AND start_date=p_date AND departure_kind='fixed'
                AND status IN ('confirmed','in_progress','completed');
            IF used>p_capacity OR (used>0 AND p_status='cancelled') OR EXISTS (
                SELECT 1 FROM app.bookings WHERE package_id=p_id AND start_date=p_date AND departure_kind='private'
                AND status IN ('confirmed','in_progress','completed')
            ) THEN RETURN false; END IF;
            SELECT details INTO doc FROM app.package_details WHERE package_id=p_id FOR UPDATE;
            doc=coalesce(doc,'{"currency":"USD","prices":[],"departures":[],"booking_notes":"","faqs":[]}'::jsonb);
            SELECT coalesce(jsonb_agg(d),'[]'::jsonb) INTO entries FROM jsonb_array_elements(coalesce(doc->'departures','[]'::jsonb)) d
                WHERE d->>'start_date'<>p_date::text;
            IF jsonb_array_length(entries)>=100 THEN RETURN false; END IF;
            entries=entries||jsonb_build_array(jsonb_build_object('start_date',p_date::text,'status',p_status,'note',p_note));
            doc=jsonb_set(doc,'{departures}',entries,true);
            IF octet_length(doc::text)>240000 THEN RETURN false; END IF;
            INSERT INTO app.package_details(package_id,details) VALUES(p_id,doc)
                ON CONFLICT(package_id) DO UPDATE SET details=excluded.details,version=app.package_details.version+1,updated_at=now();
            INSERT INTO app.departure_capacity(package_id,start_date,capacity) VALUES(p_id,p_date,p_capacity)
                ON CONFLICT(package_id,start_date) DO UPDATE SET capacity=excluded.capacity;
            RETURN true;
        END;
        $$;
    """,
        "app.manage_departure(uuid,date,integer,text,text)",
        "aspiration_staff",
    )
    # A draft edit must not remove a configured date or cancel a date with active seats.
    function(
        """
        CREATE FUNCTION app.protect_operational_departures() RETURNS trigger
        LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        BEGIN
            IF EXISTS (SELECT 1 FROM app.departure_capacity c WHERE c.package_id=OLD.package_id AND NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements(coalesce(NEW.details->'departures','[]'::jsonb)) d WHERE d->>'start_date'=c.start_date::text
            )) OR EXISTS (SELECT 1 FROM app.bookings b WHERE b.package_id=OLD.package_id
                AND b.departure_kind='fixed' AND b.status IN ('confirmed','in_progress','completed')
                AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(NEW.details->'departures','[]'::jsonb)) d
                    WHERE d->>'start_date'=b.start_date::text AND d->>'status'<>'cancelled')
            ) THEN RAISE EXCEPTION 'Managed departures cannot be removed or cancelled with confirmed bookings' USING ERRCODE='23514', CONSTRAINT='ck_managed_departures'; END IF;
            RETURN NEW;
        END;
        $$;
    """,
        "app.protect_operational_departures()",
    )
    op.execute(
        "CREATE TRIGGER protect_operational_departures BEFORE UPDATE OF details ON app.package_details FOR EACH ROW EXECUTE FUNCTION app.protect_operational_departures()"
    )

    function(
        """
        CREATE FUNCTION app.public_departures(p_slug text) RETURNS jsonb
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
            SELECT coalesce(jsonb_agg(jsonb_build_object(
                'start_date',d->>'start_date','status',CASE
                    WHEN d->>'status' NOT IN ('cancelled','sold_out') AND c.capacity IS NOT NULL AND coalesce(b.used,0)>=c.capacity THEN 'sold_out'
                    ELSE d->>'status' END,
                'note',coalesce(d->>'note',''),'remaining',CASE WHEN c.capacity IS NULL THEN NULL ELSE greatest(0,c.capacity-coalesce(b.used,0)) END
                ) ORDER BY d->>'start_date'),'[]'::jsonb)
            FROM app.packages p JOIN app.package_details pd ON pd.package_id=p.id
            CROSS JOIN LATERAL jsonb_array_elements(coalesce(pd.details->'departures','[]'::jsonb)) d
            LEFT JOIN app.departure_capacity c ON c.package_id=p.id AND c.start_date::text=d->>'start_date'
            LEFT JOIN LATERAL (SELECT sum(people) AS used FROM app.bookings b
                WHERE b.package_id=p.id AND b.start_date::text=d->>'start_date' AND b.departure_kind='fixed'
                AND b.status IN ('confirmed','in_progress','completed')) b ON true
            WHERE p.slug=p_slug AND p.status='published';
        $$;
    """,
        "app.public_departures(text)",
        "aspiration_app",
    )

    # New intake validates contacts, caps email AND normalized phone, prevents
    # duplicate pending requests for the same trip even if date/name changes.
    # Existing function stays installed for rollback and is no longer callable by public runtime.
    function(
        """
        CREATE FUNCTION app.submit_reservation_v2(
            p_submission uuid,p_slug text,p_name text,p_email text,p_phone text,p_country text,
            p_date date,p_people integer,p_message text
        ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE pkg uuid; normalized text; cap integer; used bigint;
        BEGIN
            IF p_phone IS NULL OR p_phone !~ '^[+]?[0-9]{7,15}$'
                OR p_country IS NULL OR char_length(btrim(p_country)) NOT BETWEEN 2 AND 100 THEN RETURN NULL; END IF;
            normalized=regexp_replace(p_phone,'[^0-9]','','g');
            SELECT id INTO pkg FROM app.packages WHERE slug=p_slug AND status='published' FOR SHARE;
            IF pkg IS NULL THEN RETURN NULL; END IF;
            PERFORM pg_catalog.pg_advisory_xact_lock(83241002);
            IF EXISTS (SELECT 1 FROM app.reservation_requests WHERE id=p_submission) THEN
                RETURN app.submit_reservation_request(p_submission,p_slug,p_name,p_email,p_phone,p_country,p_date,p_people,p_message);
            END IF;
            IF EXISTS (SELECT 1 FROM app.reservation_requests r WHERE r.package_id=pkg AND r.status='pending'
                AND (r.email=lower(p_email) OR regexp_replace(r.phone,'[^0-9]','','g')=normalized))
                OR (SELECT count(*) FROM app.reservation_requests r WHERE r.created_at>now()-interval '1 hour'
                    AND regexp_replace(r.phone,'[^0-9]','','g')=normalized)>=3 THEN RETURN NULL; END IF;
            SELECT capacity INTO cap FROM app.departure_capacity WHERE package_id=pkg AND start_date=p_date;
            IF cap IS NOT NULL THEN
                SELECT coalesce(sum(people),0) INTO used FROM app.bookings WHERE package_id=pkg AND start_date=p_date
                    AND departure_kind='fixed' AND status IN ('confirmed','in_progress','completed');
                IF used+p_people>cap THEN RETURN NULL; END IF;
            END IF;
            RETURN app.submit_reservation_request(p_submission,p_slug,p_name,p_email,p_phone,p_country,p_date,p_people,p_message);
        END;
        $$;
    """,
        "app.submit_reservation_v2(uuid,text,text,text,text,text,date,integer,text)",
        "aspiration_app",
    )
    op.execute(
        "REVOKE EXECUTE ON FUNCTION app.submit_reservation_request(uuid,text,text,text,text,text,date,integer,text) FROM aspiration_app"
    )
    function(
        """
        CREATE FUNCTION app.customer_portal_read(p_user uuid,p_email text) RETURNS jsonb
        LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
        DECLARE saved jsonb;
        BEGIN
            IF p_user IS NULL OR p_email IS NULL OR EXISTS (SELECT 1 FROM app.customer_portal_profiles WHERE auth_user_id=p_user AND email<>p_email)
                THEN RETURN NULL; END IF;
            SELECT jsonb_build_object('name',name,'phone',phone,'country',country) INTO saved
                FROM app.customer_portal_profiles WHERE auth_user_id=p_user AND email=p_email;
            RETURN jsonb_build_object('email',p_email,'profile',saved,
                'requests',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (
                    SELECT r.id,r.start_date,r.people,r.status,p.title AS package_title,r.created_at
                    FROM app.reservation_requests r JOIN app.packages p ON r.package_id=p.id
                    WHERE r.email=p_email ORDER BY r.created_at DESC LIMIT 100
                ) r),'[]'::jsonb),
                'bookings',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (
                    SELECT b.id,b.package_title,b.start_date,b.end_date,b.people,b.currency,b.unit_minor,b.status,b.created_at
                    FROM app.bookings b JOIN app.customers c ON c.id=b.customer_id
                    WHERE c.email=p_email ORDER BY b.created_at DESC LIMIT 100
                ) b),'[]'::jsonb));
        END;
        $$;
    """,
        "app.customer_portal_read(uuid,text)",
        "aspiration_app",
    )
    function(
        """
        CREATE FUNCTION app.customer_portal_save(p_user uuid,p_email text,p_name text,p_phone text,p_country text) RETURNS boolean
        LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
        BEGIN
            IF p_user IS NULL OR p_email IS NULL OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 120
                OR p_phone IS NULL OR p_phone !~ '^[+]?[0-9]{7,15}$'
                OR p_country IS NULL OR char_length(btrim(p_country)) NOT BETWEEN 2 AND 100 THEN RETURN false; END IF;
            INSERT INTO app.customer_portal_profiles(auth_user_id,email,name,phone,country)
                VALUES(p_user,p_email,btrim(p_name),p_phone,btrim(p_country))
                ON CONFLICT(auth_user_id) DO UPDATE SET name=excluded.name,phone=excluded.phone,country=excluded.country,updated_at=now()
                WHERE app.customer_portal_profiles.email=p_email;
            RETURN FOUND;
        END;
        $$;
    """,
        "app.customer_portal_save(uuid,text,text,text,text)",
        "aspiration_app",
    )


def downgrade() -> None:
    op.execute(
        "GRANT EXECUTE ON FUNCTION app.submit_reservation_request(uuid,text,text,text,text,text,date,integer,text) TO aspiration_app"
    )
    op.execute("DROP TRIGGER protect_operational_departures ON app.package_details")
    for signature in (
        "app.protect_operational_departures()",
        "app.manage_departure(uuid,date,integer,text,text)",
        "app.public_departures(text)",
        "app.submit_reservation_v2(uuid,text,text,text,text,text,date,integer,text)",
        "app.customer_portal_read(uuid,text)",
        "app.customer_portal_save(uuid,text,text,text,text)",
    ):
        op.execute("DROP FUNCTION " + signature)
    op.drop_table("customer_portal_profiles", schema="app")
