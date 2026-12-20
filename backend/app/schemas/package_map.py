from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.package_gallery import GalleryImageUpdate


class PackageMapPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    alt_text: str
    width: int
    height: int


class PackageMapAdmin(PackageMapPublic):
    package_id: UUID
    size_bytes: int
    created_at: datetime
    updated_at: datetime


class PackageMapUpdate(GalleryImageUpdate):
    pass
