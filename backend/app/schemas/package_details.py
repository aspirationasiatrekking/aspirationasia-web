import json
from datetime import date, datetime
from itertools import pairwise
from typing import Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.rich_text import validate_plain_text

Currency = Literal["USD", "NPR", "EUR", "GBP", "AUD", "CAD", "INR"]
DepartureStatus = Literal["available", "guaranteed", "sold_out", "cancelled"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class PriceTier(StrictModel):
    min_people: int = Field(ge=1, le=1000)
    max_people: int = Field(ge=1, le=1000)
    price_minor: int = Field(gt=0, le=100_000_000)
    sale_minor: int | None = Field(default=None, gt=0, le=100_000_000)

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        if self.max_people < self.min_people:
            raise ValueError("Invalid group size range.")
        if self.sale_minor is not None and self.sale_minor >= self.price_minor:
            raise ValueError("Discounted price must be lower than regular price.")
        return self


class Departure(StrictModel):
    start_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    status: DepartureStatus = "available"
    note: str = Field(default="", max_length=200)

    @field_validator("start_date")
    @classmethod
    def calendar_date(cls, value: str) -> str:
        date.fromisoformat(value)
        return value

    @field_validator("note")
    @classmethod
    def plain_note(cls, value: str) -> str:
        return validate_plain_text(value)


class FAQ(StrictModel):
    question: str = Field(min_length=1, max_length=200)
    answer: str = Field(min_length=1, max_length=3000)

    @field_validator("question", "answer")
    @classmethod
    def plain_text(cls, value: str) -> str:
        return validate_plain_text(value)


class PackageDetailsPublic(StrictModel):
    currency: Currency = "USD"
    prices: list[PriceTier] = Field(default_factory=list, max_length=50)
    departures: list[Departure] = Field(default_factory=list, max_length=100)
    booking_notes: str = Field(default="", max_length=4000)
    faqs: list[FAQ] = Field(default_factory=list, max_length=50)

    @field_validator("booking_notes")
    @classmethod
    def plain_notes(cls, value: str) -> str:
        return validate_plain_text(value)

    @model_validator(mode="after")
    def validate_lists(self) -> Self:
        self.prices.sort(key=lambda tier: tier.min_people)
        for first, second in pairwise(self.prices):
            if first.max_people >= second.min_people:
                raise ValueError("Group size ranges must not overlap.")
        self.departures.sort(key=lambda item: item.start_date)
        if len({item.start_date for item in self.departures}) != len(self.departures):
            raise ValueError("Departure dates must be unique.")
        if (
            len(
                json.dumps(self.model_dump(mode="json"), ensure_ascii=False).encode(
                    "utf-8"
                )
            )
            > 240000
        ):
            raise ValueError("Package details exceed the total content limit.")
        return self


class PackageDetailsUpdate(PackageDetailsPublic):
    version: int = Field(ge=0, le=2147483646)


class PackageDetailsAdmin(PackageDetailsUpdate):
    package_id: UUID
    updated_at: datetime | None


class PackageTransition(StrictModel):
    expected: Literal["draft", "published", "archived"]
    target: Literal["draft", "published", "archived"]


def transition_permission(payload: PackageTransition) -> str | None:
    if payload.target == "archived" and payload.expected in {"draft", "published"}:
        return "packages.archive"
    if payload.expected == "archived" and payload.target == "draft":
        return "packages.archive"
    if (payload.expected, payload.target) in {
        ("draft", "published"),
        ("published", "draft"),
    }:
        return "packages.publish"
    return None
