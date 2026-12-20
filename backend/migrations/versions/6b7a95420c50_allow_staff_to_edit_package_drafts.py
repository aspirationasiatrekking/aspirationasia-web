"""allow staff to edit package drafts

Revision ID: 6b7a95420c50
Revises: b361e42da1a2
Create Date: 2026-12-17 16:06:26.601702

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "6b7a95420c50"
down_revision: str | Sequence[str] | None = "b361e42da1a2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Allow staff to update package drafts."""

    op.execute("""
        GRANT UPDATE (
            title,
            duration_value,
            updated_at
        )
        ON TABLE app.packages
        TO aspiration_staff
    """)

    op.execute("""
        CREATE POLICY packages_staff_update_draft
        ON app.packages
        FOR UPDATE
        TO aspiration_staff
        USING (
            status = 'draft'
        )
        WITH CHECK (
            status = 'draft'
            AND published_at IS NULL
            AND duration_unit = 'days'
        )
    """)


def downgrade() -> None:
    """Remove package draft update permissions."""

    op.execute("""
        DROP POLICY packages_staff_update_draft
        ON app.packages
    """)

    op.execute("""
        REVOKE UPDATE (
            title,
            duration_value,
            updated_at
        )
        ON TABLE app.packages
        FROM aspiration_staff
    """)
