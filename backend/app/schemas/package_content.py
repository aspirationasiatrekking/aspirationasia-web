from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.rich_text import (
    validate_overview,
    validate_plain_text,
)

TripFactIcon = Literal[
    "globe",
    "map-pin",
    "mountain",
    "gauge",
    "bed",
    "utensils",
    "route",
    "sun",
    "calendar-days",
    "clock",
    "footprints",
    "users",
    "plane",
    "backpack",
    "compass",
    "wallet",
    "shield-check",
    "info",
    "camera",
    "tent",
]


class TripFact(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        strict=True,
    )

    icon: TripFactIcon

    label: str = Field(
        min_length=1,
        max_length=80,
    )

    value: str = Field(
        min_length=1,
        max_length=300,
    )

    @field_validator("label", "value")
    @classmethod
    def check_text(cls, value: str) -> str:
        return validate_plain_text(value)


class PackageContentUpdate(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        strict=True,
    )

    short_description: str = Field(
        max_length=2000,
    )

    trip_facts: list[TripFact] = Field(
        max_length=40,
    )

    overview: dict[str, Any]

    @field_validator("short_description")
    @classmethod
    def check_description(cls, value: str) -> str:
        validate_plain_text(value)

        if len(value.split()) > 80:
            raise ValueError("Short description cannot exceed 80 words.")

        return value

    @field_validator("overview")
    @classmethod
    def check_overview(
        cls,
        value: dict[str, Any],
    ) -> dict[str, Any]:
        return validate_overview(value)


class PackageContentAdmin(PackageContentUpdate):
    model_config = ConfigDict(
        from_attributes=True,
    )

    package_id: UUID

    created_at: datetime | None = None
    updated_at: datetime | None = None
