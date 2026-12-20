from uuid import UUID

from pydantic import BaseModel, ConfigDict


class GalleryImagePublic(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID
    position: int
    alt_text: str
    width: int
    height: int


class GalleryPublicList(BaseModel):
    items: list[GalleryImagePublic]
