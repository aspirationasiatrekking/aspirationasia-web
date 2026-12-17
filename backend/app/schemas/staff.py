from uuid import UUID

from pydantic import BaseModel


class StaffMe(BaseModel):
    id: UUID
    display_name: str
    email: str
    permissions: list[str]
