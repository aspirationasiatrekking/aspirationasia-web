from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.schemas.rich_text import validate_plain_text

MAX_GROUPS = 100
MAX_ITEMS_PER_GROUP = 100
MAX_TOTAL_ITEMS = 1000
MAX_TEXT_CHARS = 100_000

ItemText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class InclusionGroup(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    items: list[ItemText] = Field(min_length=1, max_length=MAX_ITEMS_PER_GROUP)

    @field_validator("title")
    @classmethod
    def check_title(cls, value: str) -> str:
        return validate_plain_text(value)

    @field_validator("items")
    @classmethod
    def check_items(cls, value: list[str]) -> list[str]:
        return [validate_plain_text(item) for item in value]


class PackageInclusionsPublic(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, from_attributes=True)

    inclusions: list[InclusionGroup] = Field(max_length=MAX_GROUPS)
    exclusions: list[InclusionGroup] = Field(max_length=MAX_GROUPS)

    @model_validator(mode="after")
    def check_total_size(self) -> Self:
        groups = self.inclusions + self.exclusions
        count = sum(len(group.items) for group in groups)
        if count > MAX_TOTAL_ITEMS:
            raise ValueError("Inclusions and exclusions contain too many items.")
        size = sum(len(group.title) + sum(map(len, group.items)) for group in groups)
        if size > MAX_TEXT_CHARS:
            raise ValueError("Inclusions and exclusions contain too much text.")
        return self


class PackageInclusionsUpdate(PackageInclusionsPublic):
    version: int = Field(ge=0, le=2147483646)


class PackageInclusionsAdmin(PackageInclusionsUpdate):
    package_id: UUID
    updated_at: datetime | None
