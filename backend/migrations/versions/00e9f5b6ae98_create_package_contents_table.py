"""Create package contents table.

Revision ID: 00e9f5b6ae98
Revises: 6b7a95420c50
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "00e9f5b6ae98"
down_revision: str | Sequence[str] | None = "6b7a95420c50"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create and secure package contents."""

    op.create_table(
        "package_contents",
        sa.Column(
            "package_id",
            sa.Uuid(),
            nullable=False,
        ),
        sa.Column(
            "short_description",
            sa.Text(),
            server_default=sa.text("''"),
            nullable=False,
        ),
        sa.Column(
            "trip_facts",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "overview",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text(
                '\'{"type":"doc","content":[{"type":"paragraph"}]}\'::jsonb'
            ),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "jsonb_typeof(overview) = 'object'",
            name=op.f("ck_package_contents_overview_object"),
        ),
        sa.CheckConstraint(
            "jsonb_typeof(trip_facts) = 'array'",
            name=op.f("ck_package_contents_trip_facts_array"),
        ),
        sa.CheckConstraint(
            "char_length(short_description) <= 2000",
            name=op.f("ck_package_contents_short_description_length"),
        ),
        sa.ForeignKeyConstraint(
            ["package_id"],
            ["app.packages.id"],
            name=op.f("fk_package_contents_package_id_packages"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint(
            "package_id",
            name=op.f("pk_package_contents"),
        ),
        schema="app",
    )

    op.execute("""
        ALTER TABLE app.package_contents
        ENABLE ROW LEVEL SECURITY
    """)

    op.execute("""
        REVOKE ALL PRIVILEGES
        ON TABLE app.package_contents
        FROM PUBLIC, anon, authenticated, service_role,
             aspiration_app, aspiration_staff
    """)

    op.execute("""
        GRANT SELECT
        ON TABLE app.package_contents
        TO aspiration_app, aspiration_staff
    """)

    op.execute("""
        GRANT INSERT (
            package_id,
            short_description,
            trip_facts,
            overview
        )
        ON TABLE app.package_contents
        TO aspiration_staff
    """)

    op.execute("""
        GRANT UPDATE (
            short_description,
            trip_facts,
            overview,
            updated_at
        )
        ON TABLE app.package_contents
        TO aspiration_staff
    """)

    op.execute("""
        CREATE POLICY package_contents_read_published
        ON app.package_contents
        FOR SELECT
        TO aspiration_app
        USING (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_contents.package_id
                  AND p.status = 'published'
            )
        )
    """)

    op.execute("""
        CREATE POLICY package_contents_staff_read
        ON app.package_contents
        FOR SELECT
        TO aspiration_staff
        USING (true)
    """)

    op.execute("""
        CREATE POLICY package_contents_staff_insert_draft
        ON app.package_contents
        FOR INSERT
        TO aspiration_staff
        WITH CHECK (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_contents.package_id
                  AND p.status = 'draft'
            )
        )
    """)

    op.execute("""
        CREATE POLICY package_contents_staff_update_draft
        ON app.package_contents
        FOR UPDATE
        TO aspiration_staff
        USING (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_contents.package_id
                  AND p.status = 'draft'
            )
        )
        WITH CHECK (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_contents.package_id
                  AND p.status = 'draft'
            )
        )
    """)


def downgrade() -> None:
    """Remove package contents."""

    op.drop_table(
        "package_contents",
        schema="app",
    )
