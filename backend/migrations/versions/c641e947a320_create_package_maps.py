"""Create package maps.

Revision ID: c641e947a320
Revises: 4d7205b1a831
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c641e947a320"
down_revision: str | Sequence[str] | None = "4d7205b1a831"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "package_maps",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("package_id", sa.Uuid(), nullable=False),
        sa.Column(
            "alt_text", sa.String(300), server_default=sa.text("''"), nullable=False
        ),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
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
            "width > 0 AND height > 0", name=op.f("ck_package_maps_valid_dimensions")
        ),
        sa.CheckConstraint(
            "size_bytes > 0 AND size_bytes <= 4194304",
            name=op.f("ck_package_maps_valid_size"),
        ),
        sa.ForeignKeyConstraint(
            ["package_id"],
            ["app.packages.id"],
            name=op.f("fk_package_maps_package_id_packages"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_package_maps")),
        sa.UniqueConstraint("package_id", name="uq_package_maps_package_id"),
        schema="app",
    )
    op.execute("ALTER TABLE app.package_maps ENABLE ROW LEVEL SECURITY")
    op.execute("""
        REVOKE ALL PRIVILEGES ON TABLE app.package_maps
        FROM PUBLIC, anon, authenticated, service_role,
             aspiration_app, aspiration_staff
    """)
    op.execute(
        "GRANT SELECT ON TABLE app.package_maps TO aspiration_app, aspiration_staff"
    )
    op.execute("""
        GRANT INSERT (id, package_id, alt_text, width, height, size_bytes)
        ON TABLE app.package_maps TO aspiration_staff
    """)
    op.execute(
        "GRANT UPDATE (alt_text, updated_at) ON TABLE app.package_maps TO aspiration_staff"
    )
    op.execute("GRANT DELETE ON TABLE app.package_maps TO aspiration_staff")
    op.execute("""
        CREATE POLICY package_maps_read_published
        ON app.package_maps FOR SELECT TO aspiration_app
        USING (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_maps.package_id AND p.status = 'published'
        ))
    """)
    op.execute("""
        CREATE POLICY package_maps_staff_read
        ON app.package_maps FOR SELECT TO aspiration_staff USING (true)
    """)
    op.execute("""
        CREATE POLICY package_maps_staff_insert_draft
        ON app.package_maps FOR INSERT TO aspiration_staff
        WITH CHECK (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_maps.package_id AND p.status = 'draft'
        ))
    """)
    op.execute("""
        CREATE POLICY package_maps_staff_update_draft
        ON app.package_maps FOR UPDATE TO aspiration_staff
        USING (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_maps.package_id AND p.status = 'draft'
        ))
        WITH CHECK (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_maps.package_id AND p.status = 'draft'
        ))
    """)
    op.execute("""
        CREATE POLICY package_maps_staff_delete_draft
        ON app.package_maps FOR DELETE TO aspiration_staff
        USING (EXISTS (
            SELECT 1 FROM app.packages AS p
            WHERE p.id = package_maps.package_id AND p.status = 'draft'
        ))
    """)


def downgrade() -> None:
    op.drop_table("package_maps", schema="app")
