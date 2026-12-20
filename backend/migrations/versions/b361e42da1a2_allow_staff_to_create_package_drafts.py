"""allow staff to create package drafts

Revision ID: b361e42da1a2
Revises: af0518992a0e
Create Date: 2026-12-17 15:42:06.989522

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b361e42da1a2"
down_revision: str | Sequence[str] | None = "af0518992a0e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        GRANT INSERT (
            title,
            slug,
            duration_value
        )
        ON TABLE app.packages
        TO aspiration_staff;
        """
    )

    op.execute(
        """
        CREATE POLICY packages_staff_create_draft
        ON app.packages
        FOR INSERT
        TO aspiration_staff
        WITH CHECK (
            status = 'draft'
            AND published_at IS NULL
            AND duration_unit = 'days'
        );
        """
    )


def downgrade() -> None:
    op.execute(
        """
        DROP POLICY packages_staff_create_draft
        ON app.packages;
        """
    )

    op.execute(
        """
        REVOKE INSERT (
            title,
            slug,
            duration_value
        )
        ON TABLE app.packages
        FROM aspiration_staff;
        """
    )
