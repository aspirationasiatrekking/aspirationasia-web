"""Complete package commercial details and lifecycle.

Revision ID: 67ca30f18b92
Revises: c641e947a320
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "67ca30f18b92"
down_revision: str | Sequence[str] | None = "c641e947a320"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "package_details",
        sa.Column("package_id", sa.Uuid(), nullable=False),
        sa.Column("details", postgresql.JSONB(), nullable=False),
        sa.Column("version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "jsonb_typeof(details) = 'object'", name=op.f("ck_package_details_object")
        ),
        sa.CheckConstraint(
            "octet_length(CAST(details AS text)) <= 262144",
            name=op.f("ck_package_details_size"),
        ),
        sa.CheckConstraint("version >= 1", name=op.f("ck_package_details_version")),
        sa.ForeignKeyConstraint(
            ["package_id"],
            ["app.packages.id"],
            ondelete="RESTRICT",
            name=op.f("fk_package_details_package_id_packages"),
        ),
        sa.PrimaryKeyConstraint("package_id", name=op.f("pk_package_details")),
        schema="app",
    )
    op.execute("ALTER TABLE app.package_details ENABLE ROW LEVEL SECURITY")
    op.execute("""
        REVOKE ALL ON app.package_details FROM PUBLIC, anon, authenticated,
        service_role, aspiration_app, aspiration_staff
    """)
    op.execute(
        "GRANT SELECT ON app.package_details TO aspiration_app, aspiration_staff"
    )
    op.execute(
        "GRANT INSERT (package_id, details) ON app.package_details TO aspiration_staff"
    )
    op.execute(
        "GRANT UPDATE (details, version, updated_at) ON app.package_details TO aspiration_staff"
    )
    op.execute("""
        CREATE POLICY package_details_public_read ON app.package_details
        FOR SELECT TO aspiration_app USING (
            EXISTS (SELECT 1 FROM app.packages p
                WHERE p.id = package_details.package_id AND p.status = 'published')
        )
    """)
    op.execute("""
        CREATE POLICY package_details_staff_read ON app.package_details
        FOR SELECT TO aspiration_staff USING (true)
    """)
    op.execute("""
        CREATE POLICY package_details_staff_create ON app.package_details
        FOR INSERT TO aspiration_staff WITH CHECK (
            EXISTS (SELECT 1 FROM app.packages p
                WHERE p.id = package_details.package_id AND p.status = 'draft')
        )
    """)
    op.execute("""
        CREATE POLICY package_details_staff_update ON app.package_details
        FOR UPDATE TO aspiration_staff USING (
            EXISTS (SELECT 1 FROM app.packages p
                WHERE p.id = package_details.package_id AND p.status = 'draft')
        ) WITH CHECK (
            EXISTS (SELECT 1 FROM app.packages p
                WHERE p.id = package_details.package_id AND p.status = 'draft')
        )
    """)
    # A narrowly scoped lifecycle routine avoids giving the runtime role arbitrary
    # status/published_at UPDATE privileges. Staff RBAC is checked by FastAPI.
    op.execute("""
        CREATE FUNCTION app.transition_package(
            p_id uuid, p_expected text, p_target text
        ) RETURNS boolean
        LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
        AS $$
        BEGIN
            IF NOT COALESCE((
                (p_expected = 'draft' AND p_target IN ('published', 'archived'))
                OR (p_expected = 'published' AND p_target IN ('draft', 'archived'))
                OR (p_expected = 'archived' AND p_target = 'draft')
            ), false) THEN
                RETURN false;
            END IF;

            UPDATE app.packages
            SET status = p_target, updated_at = pg_catalog.now(),
                published_at = CASE
                    WHEN p_target = 'published' THEN pg_catalog.now()
                    WHEN p_target = 'draft' THEN NULL
                    ELSE published_at
                END
            WHERE id = p_id AND status = p_expected;
            RETURN FOUND;
        END;
        $$
    """)
    op.execute("""
        REVOKE ALL ON FUNCTION app.transition_package(uuid, text, text)
        FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff
    """)
    op.execute(
        "GRANT EXECUTE ON FUNCTION app.transition_package(uuid, text, text) TO aspiration_staff"
    )


def downgrade() -> None:
    op.execute("DROP FUNCTION app.transition_package(uuid, text, text)")
    op.drop_table("package_details", schema="app")
