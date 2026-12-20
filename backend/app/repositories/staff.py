from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import (
    Permission,
    Role,
    RolePermission,
    StaffAccount,
    StaffRole,
)


class StaffRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_active_by_auth_user_id(
        self,
        auth_user_id: UUID,
    ) -> StaffAccount | None:
        statement = select(StaffAccount).where(
            StaffAccount.auth_user_id == auth_user_id,
            StaffAccount.status == "active",
        )

        return self.db.execute(statement).scalar_one_or_none()

    def get_effective_permissions(
        self,
        staff_account_id: UUID,
    ) -> frozenset[str]:
        statement = (
            select(Permission.code)
            .select_from(Permission)
            .join(
                RolePermission,
                RolePermission.permission_code == Permission.code,
            )
            .join(
                Role,
                Role.id == RolePermission.role_id,
            )
            .join(
                StaffRole,
                StaffRole.role_id == Role.id,
            )
            .join(
                StaffAccount,
                StaffAccount.id == StaffRole.staff_account_id,
            )
            .where(
                StaffAccount.id == staff_account_id,
                StaffAccount.status == "active",
                Role.is_active.is_(True),
            )
            .distinct()
        )

        return frozenset(self.db.scalars(statement).all())

    def is_session_active(
        self,
        session_id: UUID,
        auth_user_id: UUID,
    ) -> bool:
        statement = text(
            """
            SELECT app_auth_guard.is_staff_session_active(
                :session_id,
                :user_id
            )
            """
        )

        result = self.db.execute(
            statement,
            {
                "session_id": session_id,
                "user_id": auth_user_id,
            },
        ).scalar_one()

        return result is True
