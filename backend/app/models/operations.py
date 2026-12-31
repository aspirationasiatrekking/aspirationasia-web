"""Operational records (no public PII grants)."""

import sqlalchemy as sa

from app.db.base import Base

customers = sa.Table(
    "customers",
    Base.metadata,
    sa.Column(
        "id", sa.Uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")
    ),
    sa.Column("name", sa.String(120), nullable=False),
    sa.Column("email", sa.String(254), nullable=False, unique=True),
    sa.Column("phone", sa.String(50), nullable=False, server_default=sa.text("''")),
    sa.Column("country", sa.String(100), nullable=False, server_default=sa.text("''")),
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
)

reservation_requests = sa.Table(
    "reservation_requests",
    Base.metadata,
    sa.Column(
        "id", sa.Uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")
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
    sa.CheckConstraint("status IN ('pending','accepted','declined')", name="status"),
    sa.CheckConstraint("char_length(message) <= 2000", name="message"),
    sa.CheckConstraint(
        "email = lower(btrim(email)) AND char_length(email) > 3", name="email"
    ),
    sa.Index("ix_reservation_requests_created_at", "created_at"),
    sa.Index("ix_reservation_requests_email_created_at", "email", "created_at"),
)

bookings = sa.Table(
    "bookings",
    Base.metadata,
    sa.Column(
        "id", sa.Uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")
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
    sa.CheckConstraint("departure_kind IN ('fixed','private')", name="departure_kind"),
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
    sa.Index(
        "ix_bookings_package_id_start_date_status", "package_id", "start_date", "status"
    ),
    sa.Index("ix_bookings_customer_id", "customer_id"),
    sa.Index("ix_bookings_status", "status"),
)

departure_capacity = sa.Table(
    "departure_capacity",
    Base.metadata,
    sa.Column(
        "package_id",
        sa.Uuid(),
        sa.ForeignKey("app.packages.id", ondelete="RESTRICT"),
        primary_key=True,
    ),
    sa.Column("start_date", sa.Date(), primary_key=True),
    sa.Column("capacity", sa.Integer(), nullable=False),
    sa.CheckConstraint("capacity BETWEEN 1 AND 10000", name="capacity"),
)

staff_access_cutoffs = sa.Table(
    "staff_access_cutoffs",
    Base.metadata,
    sa.Column(
        "staff_id",
        sa.Uuid(),
        sa.ForeignKey("app.staff_accounts.id", ondelete="RESTRICT"),
        primary_key=True,
    ),
    sa.Column("not_before", sa.DateTime(timezone=True), nullable=False),
)

operations_audit = sa.Table(
    "operations_audit",
    Base.metadata,
    sa.Column(
        "id", sa.Uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")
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
    sa.Index("ix_operations_audit_created_at", "created_at"),
)

customer_portal_profiles = sa.Table(
    "customer_portal_profiles",
    Base.metadata,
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
)
