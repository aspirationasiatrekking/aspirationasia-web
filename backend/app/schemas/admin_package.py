from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

PackageStatus = Literal["draft", "published", "archived"]
PackageListStatus = Literal["draft", "published", "archived", "active"]


class PackageCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    title: str = Field(
        min_length=1,
        max_length=200,
    )

    duration_value: int = Field(
        ge=1,
        le=365,
        strict=True,
    )


class PackageUpdate(PackageCreate):
    """Validated editable package fields."""


class PackageAdmin(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    slug: str
    duration_value: int
    duration_unit: str
    status: PackageStatus
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None


class PackageAdminList(BaseModel):
    items: list[PackageAdmin]
    total: int
    limit: int
    offset: int
