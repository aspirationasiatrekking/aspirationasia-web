from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)

from app.schemas.package_content import TripFact
from app.schemas.package_gallery import (
    GalleryImageUpdate,
    GalleryReorder,
)
from app.schemas.rich_text import (
    validate_overview,
    validate_plain_text,
)

MAX_ITINERARY_DAYS = 365
MAX_ITINERARY_IMAGES = 3
MAX_ITINERARY_METRICS = 6


def empty_description() -> dict[str, Any]:
    return {
        "type": "doc",
        "content": [
            {"type": "paragraph"},
        ],
    }


class ItineraryDayUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        strict=True,
    )

    title: str = Field(
        min_length=1,
        max_length=200,
    )

    description: dict[str, Any]

    metrics: list[TripFact] = Field(
        max_length=MAX_ITINERARY_METRICS,
    )

    accommodation: str = Field(
        max_length=200,
    )

    meals: str = Field(
        max_length=300,
    )

    @field_validator(
        "title",
        "accommodation",
        "meals",
    )
    @classmethod
    def check_text(cls, value: str) -> str:
        return validate_plain_text(value)

    @field_validator("description")
    @classmethod
    def check_description(
        cls,
        value: dict[str, Any],
    ) -> dict[str, Any]:
        return validate_overview(value)


class ItineraryDayCreate(ItineraryDayUpdate):
    description: dict[str, Any] = Field(
        default_factory=empty_description,
    )

    metrics: list[TripFact] = Field(
        default_factory=list,
        max_length=MAX_ITINERARY_METRICS,
    )

    accommodation: str = Field(
        default="",
        max_length=200,
    )

    meals: str = Field(
        default="",
        max_length=300,
    )


class ItineraryDayReorder(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )

    day_ids: list[UUID] = Field(
        max_length=MAX_ITINERARY_DAYS,
    )

    @field_validator("day_ids")
    @classmethod
    def validate_unique_days(
        cls,
        value: list[UUID],
    ) -> list[UUID]:
        if len(value) != len(set(value)):
            raise ValueError("Duplicate itinerary day IDs are not allowed.")

        return value


class ItineraryImageUpdate(GalleryImageUpdate):
    pass


class ItineraryImageReorder(GalleryReorder):
    image_ids: list[UUID] = Field(
        max_length=MAX_ITINERARY_IMAGES,
    )


class ItineraryImageAdmin(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID
    itinerary_day_id: UUID

    position: int = Field(
        ge=0,
        lt=MAX_ITINERARY_IMAGES,
    )

    alt_text: str

    width: int
    height: int
    size_bytes: int

    created_at: datetime
    updated_at: datetime


class ItineraryDayAdmin(ItineraryDayUpdate):
    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID
    package_id: UUID

    day_number: int = Field(
        ge=1,
        le=MAX_ITINERARY_DAYS,
    )

    created_at: datetime
    updated_at: datetime

    images: list[ItineraryImageAdmin] = Field(
        max_length=MAX_ITINERARY_IMAGES,
    )


class ItineraryAdminList(BaseModel):
    package_id: UUID

    duration_value: int = Field(
        ge=1,
        le=MAX_ITINERARY_DAYS,
    )

    items: list[ItineraryDayAdmin]

    max_images_per_day: int = MAX_ITINERARY_IMAGES
    max_metrics_per_day: int = MAX_ITINERARY_METRICS
