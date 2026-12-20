from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.package_content import PackageContentUpdate


class PackagePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    slug: str
    duration_value: int
    duration_unit: Literal["days"]
    published_at: datetime


class PackageContentPublic(PackageContentUpdate):
    model_config = ConfigDict(from_attributes=True)


class PackagePublicDetail(PackagePublic):
    content: PackageContentPublic | None = None
