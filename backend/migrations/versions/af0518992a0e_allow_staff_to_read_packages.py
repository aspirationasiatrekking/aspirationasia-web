"""allow staff to read packages

Revision ID: af0518992a0e
Revises: d273cce0d659
Create Date: 2026-12-17 13:59:10.952989

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "af0518992a0e"
down_revision: str | Sequence[str] | None = "d273cce0d659"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        GRANT SELECT ON TABLE app.packages
        TO aspiration_staff;
        """
    )

    op.execute(
        """
        CREATE POLICY packages_staff_read
        ON app.packages
        FOR SELECT
        TO aspiration_staff
        USING (true);
        """
    )


def downgrade() -> None:
    op.execute(
        """
        DROP POLICY packages_staff_read
        ON app.packages;
        """
    )

    op.execute(
        """
        REVOKE SELECT ON TABLE app.packages
        FROM aspiration_staff;
        """
    )
