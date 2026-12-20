"""Create package inclusions and exclusions.

Revision ID: 4d7205b1a831
Revises: e5e1580dd993
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "4d7205b1a831"
down_revision: str | Sequence[str] | None = "e5e1580dd993"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "package_inclusions",
        sa.Column("package_id", sa.Uuid(), nullable=False),
        sa.Column(
            "inclusions",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "exclusions",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("version", sa.Integer(), server_default=sa.text("1"), nullable=False),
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
            "CASE WHEN jsonb_typeof(inclusions) = 'array' "
            "THEN jsonb_array_length(inclusions) <= 100 ELSE false END",
            name=op.f("ck_package_inclusions_inclusions_array"),
        ),
        sa.CheckConstraint(
            "CASE WHEN jsonb_typeof(exclusions) = 'array' "
            "THEN jsonb_array_length(exclusions) <= 100 ELSE false END",
            name=op.f("ck_package_inclusions_exclusions_array"),
        ),
        sa.CheckConstraint(
            "octet_length(CAST(inclusions AS text)) + "
            "octet_length(CAST(exclusions AS text)) <= 1048576",
            name=op.f("ck_package_inclusions_content_size"),
        ),
        sa.CheckConstraint(
            "version >= 1", name=op.f("ck_package_inclusions_positive_version")
        ),
        sa.ForeignKeyConstraint(
            ["package_id"],
            ["app.packages.id"],
            name=op.f("fk_package_inclusions_package_id_packages"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("package_id", name=op.f("pk_package_inclusions")),
        schema="app",
    )
    op.execute("ALTER TABLE app.package_inclusions ENABLE ROW LEVEL SECURITY")
    op.execute("""
        REVOKE ALL PRIVILEGES ON TABLE app.package_inclusions
        FROM PUBLIC, anon, authenticated, service_role,
             aspiration_app, aspiration_staff
    """)
    op.execute(
        "GRANT SELECT ON TABLE app.package_inclusions TO aspiration_app, aspiration_staff"
    )
    op.execute("""
        GRANT INSERT (package_id, inclusions, exclusions)
        ON TABLE app.package_inclusions TO aspiration_staff
    """)
    op.execute("""
        GRANT UPDATE (inclusions, exclusions, version, updated_at)
        ON TABLE app.package_inclusions TO aspiration_staff
    """)
    op.execute("""
        CREATE POLICY package_inclusions_read_published
        ON app.package_inclusions FOR SELECT TO aspiration_app
        USING (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_inclusions.package_id AND p.status = 'published'
        ))
    """)
    op.execute("""
        CREATE POLICY package_inclusions_staff_read
        ON app.package_inclusions FOR SELECT TO aspiration_staff USING (true)
    """)
    op.execute("""
        CREATE POLICY package_inclusions_staff_insert_draft
        ON app.package_inclusions FOR INSERT TO aspiration_staff
        WITH CHECK (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_inclusions.package_id AND p.status = 'draft'
        ))
    """)
    op.execute("""
        CREATE POLICY package_inclusions_staff_update_draft
        ON app.package_inclusions FOR UPDATE TO aspiration_staff
        USING (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_inclusions.package_id AND p.status = 'draft'
        ))
        WITH CHECK (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_inclusions.package_id AND p.status = 'draft'
        ))
    """)


def downgrade() -> None:
    op.drop_table("package_inclusions", schema="app")
