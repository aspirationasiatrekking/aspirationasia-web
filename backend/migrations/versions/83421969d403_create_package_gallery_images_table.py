"""Create package gallery images table.

Revision ID: 83421969d403
Revises: 00e9f5b6ae98
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "83421969d403"
down_revision: str | Sequence[str] | None = "00e9f5b6ae98"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "package_gallery_images",
        sa.Column(
            "id",
            sa.Uuid(),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "package_id",
            sa.Uuid(),
            nullable=False,
        ),
        sa.Column(
            "position",
            sa.Integer(),
            nullable=False,
        ),
        sa.Column(
            "alt_text",
            sa.String(length=300),
            server_default=sa.text("''"),
            nullable=False,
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
            "position >= 0",
            name=op.f("ck_package_gallery_images_valid_position"),
        ),
        sa.CheckConstraint(
            "size_bytes > 0",
            name=op.f("ck_package_gallery_images_positive_file_size"),
        ),
        sa.CheckConstraint(
            "width > 0 AND height > 0",
            name=op.f("ck_package_gallery_images_valid_dimensions"),
        ),
        sa.ForeignKeyConstraint(
            ["package_id"],
            ["app.packages.id"],
            name=op.f("fk_package_gallery_images_package_id_packages"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_package_gallery_images"),
        ),
        sa.UniqueConstraint(
            "package_id",
            "position",
            deferrable=True,
            initially="IMMEDIATE",
            name="uq_package_gallery_images_position",
        ),
        schema="app",
    )

    op.execute(
        """
        ALTER TABLE app.package_gallery_images
        ENABLE ROW LEVEL SECURITY
        """
    )

    op.execute(
        """
        REVOKE ALL PRIVILEGES
        ON TABLE app.package_gallery_images
        FROM PUBLIC, anon, authenticated, service_role,
             aspiration_app, aspiration_staff
        """
    )

    op.execute(
        """
        GRANT SELECT
        ON TABLE app.package_gallery_images
        TO aspiration_app, aspiration_staff
        """
    )

    op.execute(
        """
        GRANT INSERT (
            id,
            package_id,
            position,
            alt_text,
            width,
            height,
            size_bytes
        )
        ON TABLE app.package_gallery_images
        TO aspiration_staff
        """
    )

    op.execute(
        """
        GRANT UPDATE (
            position,
            alt_text,
            updated_at
        )
        ON TABLE app.package_gallery_images
        TO aspiration_staff
        """
    )

    op.execute(
        """
        GRANT DELETE
        ON TABLE app.package_gallery_images
        TO aspiration_staff
        """
    )

    # Public: published packages only.
    op.execute(
        """
        CREATE POLICY package_gallery_read_published
        ON app.package_gallery_images
        FOR SELECT
        TO aspiration_app
        USING (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_gallery_images.package_id
                  AND p.status = 'published'
            )
        )
        """
    )

    # Staff backend: read all gallery records.
    op.execute(
        """
        CREATE POLICY package_gallery_staff_read
        ON app.package_gallery_images
        FOR SELECT
        TO aspiration_staff
        USING (true)
        """
    )

    # Staff backend: upload to draft packages only.
    op.execute(
        """
        CREATE POLICY package_gallery_staff_insert_draft
        ON app.package_gallery_images
        FOR INSERT
        TO aspiration_staff
        WITH CHECK (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_gallery_images.package_id
                  AND p.status = 'draft'
            )
        )
        """
    )

    # Staff backend: edit draft galleries only.
    op.execute(
        """
        CREATE POLICY package_gallery_staff_update_draft
        ON app.package_gallery_images
        FOR UPDATE
        TO aspiration_staff
        USING (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_gallery_images.package_id
                  AND p.status = 'draft'
            )
        )
        WITH CHECK (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_gallery_images.package_id
                  AND p.status = 'draft'
            )
        )
        """
    )

    # Staff backend: remove images from drafts only.
    op.execute(
        """
        CREATE POLICY package_gallery_staff_delete_draft
        ON app.package_gallery_images
        FOR DELETE
        TO aspiration_staff
        USING (
            EXISTS (
                SELECT 1
                FROM app.packages AS p
                WHERE p.id = package_gallery_images.package_id
                  AND p.status = 'draft'
            )
        )
        """
    )


def downgrade() -> None:
    op.drop_table(
        "package_gallery_images",
        schema="app",
    )
