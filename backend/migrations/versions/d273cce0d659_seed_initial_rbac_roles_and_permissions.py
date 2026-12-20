"""seed initial rbac roles and permissions

Revision ID: d273cce0d659
Revises: b3554cd2f656
Create Date: 2026-12-16 16:37:29.293261

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d273cce0d659"
down_revision: str | Sequence[str] | None = "b3554cd2f656"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    permissions = sa.table(
        "permissions",
        sa.column("code", sa.String),
        sa.column("name", sa.String),
        sa.column("description", sa.Text),
        schema="app",
    )

    roles = sa.table(
        "roles",
        sa.column("code", sa.String),
        sa.column("name", sa.String),
        sa.column("description", sa.Text),
        sa.column("is_system", sa.Boolean),
        schema="app",
    )

    op.bulk_insert(
        permissions,
        [
            {
                "code": "admin.access",
                "name": "Access admin dashboard",
                "description": "Access the staff administration area.",
            },
            {
                "code": "packages.read",
                "name": "View packages",
                "description": "View administrative package information.",
            },
            {
                "code": "packages.create",
                "name": "Create packages",
                "description": "Create new package drafts.",
            },
            {
                "code": "packages.update",
                "name": "Edit packages",
                "description": "Modify package information.",
            },
            {
                "code": "packages.publish",
                "name": "Publish packages",
                "description": "Publish completed packages.",
            },
            {
                "code": "packages.archive",
                "name": "Archive packages",
                "description": "Archive existing packages.",
            },
            {
                "code": "staff.read",
                "name": "View staff",
                "description": "View staff account information.",
            },
            {
                "code": "staff.manage",
                "name": "Manage staff",
                "description": "Manage staff account lifecycle.",
            },
            {
                "code": "roles.read",
                "name": "View roles",
                "description": "View roles and permission definitions.",
            },
            {
                "code": "roles.manage",
                "name": "Manage roles",
                "description": "Manage custom roles and assignments.",
            },
        ],
    )

    op.bulk_insert(
        roles,
        [
            {
                "code": "super_admin",
                "name": "Super Admin",
                "description": "Protected administrative role.",
                "is_system": True,
            },
            {
                "code": "employee",
                "name": "Employee",
                "description": "Default restricted staff role.",
                "is_system": True,
            },
        ],
    )

    # Assign the initial permissions to Super Admin.
    op.execute(
        """
        INSERT INTO app.role_permissions (
            role_id,
            permission_code
        )
        SELECT r.id, p.code
        FROM app.roles AS r
        CROSS JOIN app.permissions AS p
        WHERE r.code = 'super_admin'
        AND p.code IN (
            'admin.access',
            'packages.read',
            'packages.create',
            'packages.update',
            'packages.publish',
            'packages.archive',
            'staff.read',
            'staff.manage',
            'roles.read',
            'roles.manage'
        )
        """
    )

    # Assign only basic permissions to Employee.
    op.execute(
        """
        INSERT INTO app.role_permissions (
            role_id,
            permission_code
        )
        SELECT r.id, p.code
        FROM app.roles AS r
        CROSS JOIN app.permissions AS p
        WHERE r.code = 'employee'
        AND p.code IN (
            'admin.access',
            'packages.read'
        )
        """
    )


def downgrade() -> None:
    op.execute(
        """
        DELETE FROM app.role_permissions
        WHERE role_id IN (
            SELECT id
            FROM app.roles
            WHERE code IN ('super_admin', 'employee')
        )
        AND permission_code IN (
            'admin.access',
            'packages.read',
            'packages.create',
            'packages.update',
            'packages.publish',
            'packages.archive',
            'staff.read',
            'staff.manage',
            'roles.read',
            'roles.manage'
        )
        """
    )

    op.execute(
        """
        DELETE FROM app.roles
        WHERE code IN ('super_admin', 'employee')
        """
    )

    op.execute(
        """
        DELETE FROM app.permissions
        WHERE code IN (
            'admin.access',
            'packages.read',
            'packages.create',
            'packages.update',
            'packages.publish',
            'packages.archive',
            'staff.read',
            'staff.manage',
            'roles.read',
            'roles.manage'
        )
        """
    )
