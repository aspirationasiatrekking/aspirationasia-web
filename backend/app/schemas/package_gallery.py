from datetime import datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)

MAX_GALLERY_IMAGES = 20


class GalleryImageAdmin(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    package_id: UUID
    position: int
    alt_text: str
    width: int
    height: int
    size_bytes: int
    created_at: datetime
    updated_at: datetime


class GalleryImageList(BaseModel):
    items: list[GalleryImageAdmin]
    max_images: int = MAX_GALLERY_IMAGES


class GalleryImageUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    alt_text: str = Field(
        max_length=300,
        strict=True,
    )

    @field_validator("alt_text")
    @classmethod
    def validate_alt_text(
        cls,
        value: str,
    ) -> str:
        if "\x00" in value:
            raise ValueError("Alternative text contains invalid characters.")

        try:
            value.encode("utf-8")

        except UnicodeEncodeError as exc:
            raise ValueError("Alternative text contains invalid characters.") from exc

        return value


class GalleryReorder(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )

    image_ids: list[UUID] = Field(
        max_length=MAX_GALLERY_IMAGES,
    )

    @field_validator("image_ids")
    @classmethod
    def validate_unique_images(
        cls,
        value: list[UUID],
    ) -> list[UUID]:
        if len(value) != len(set(value)):
            raise ValueError("Duplicate image IDs are not allowed.")

        return value
