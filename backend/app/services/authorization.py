from dataclasses import dataclass
from uuid import UUID

from app.repositories.staff import StaffRepository


@dataclass(frozen=True, slots=True)
class StaffPrincipal:
    staff_id: UUID
    auth_user_id: UUID
    display_name: str
    email: str
    permissions: frozenset[str]

    def has_permission(self, permission: str) -> bool:
        return permission in self.permissions


class AuthorizationService:
    def __init__(self, repository: StaffRepository):
        self.repository = repository

    def resolve_staff(
        self,
        auth_user_id: UUID,
    ) -> StaffPrincipal | None:
        staff = self.repository.get_active_by_auth_user_id(auth_user_id)

        if staff is None:
            return None

        permissions = self.repository.get_effective_permissions(staff.id)

        if "admin.access" not in permissions:
            return None

        return StaffPrincipal(
            staff_id=staff.id,
            auth_user_id=staff.auth_user_id,
            display_name=staff.display_name,
            email=staff.email,
            permissions=permissions,
        )
