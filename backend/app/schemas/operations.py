import re
from datetime import date, datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from app.schemas.rich_text import validate_plain_text

RoleCode = Literal["employee", "manager", "sales_agent", "content_editor", "accountant"]
Name = Annotated[
    str, Field(min_length=1, max_length=120), AfterValidator(validate_plain_text)
]
Email = Annotated[
    str,
    Field(min_length=5, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"),
    AfterValidator(lambda v: validate_plain_text(v.lower())),
]
Phone = Annotated[str, Field(max_length=50), AfterValidator(validate_plain_text)]


def normalize_phone(value: str) -> str:
    if not re.fullmatch(r"[+0-9(). -]+", value):
        raise ValueError("Enter a valid phone number.")
    normalized = re.sub(r"[(). -]", "", value)
    if not re.fullmatch(r"\+?[0-9]{7,15}", normalized):
        raise ValueError("Enter 7–15 digits, including country code if possible.")
    return normalized


RequiredPhone = Annotated[
    str, Field(min_length=7, max_length=50), AfterValidator(normalize_phone)
]
RequiredCountry = Annotated[
    str, Field(min_length=2, max_length=100), AfterValidator(validate_plain_text)
]
Country = Annotated[str, Field(max_length=100), AfterValidator(validate_plain_text)]
Notes = Annotated[str, Field(max_length=4000), AfterValidator(validate_plain_text)]
Version = Annotated[int, Field(ge=1, le=2147483646, strict=True)]
People = Annotated[int, Field(ge=1, le=1000, strict=True)]
Price = Annotated[int, Field(ge=1, le=100000000, strict=True)]
Source = Literal["whatsapp", "email", "phone", "walk_in", "agency"]
BookingStatus = Literal["pending", "confirmed", "in_progress", "completed", "cancelled"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class EmployeeLink(Strict):
    auth_user_id: UUID
    name: Name
    email: Email
    role: RoleCode


class SuperAdminAssignment(Strict):
    auth_user_id: UUID
    name: Name
    email: Email


class EmployeeChange(Strict):
    expected_updated_at: datetime
    name: Name
    role: RoleCode
    status: Literal["active", "disabled"]


class CustomerCreate(Strict):
    name: Name
    email: Email
    phone: Phone = ""
    country: Country = ""
    notes: Notes = ""


class CustomerChange(CustomerCreate):
    version: Version


class ReservationRequest(Strict):
    submission_id: UUID
    slug: str = Field(min_length=1, max_length=200, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")
    name: Name
    email: Email
    phone: RequiredPhone
    country: RequiredCountry
    start_date: date
    people: People
    message: Annotated[
        str, Field(max_length=2000), AfterValidator(validate_plain_text)
    ] = ""
    turnstile_token: str | None = Field(default=None, max_length=2048)


class BookingCreate(Strict):
    customer_id: UUID
    package_id: UUID
    start_date: date
    people: People
    source: Source
    notes: Notes = ""
    custom_unit_minor: Price | None = None

    @model_validator(mode="after")
    def custom_reason(self) -> Self:
        if self.custom_unit_minor is not None and not self.notes:
            raise ValueError("A custom quote requires a reason in notes.")
        return self


class BookingChange(Strict):
    version: Version
    target: BookingStatus


class BookingQuote(Strict):
    version: Version
    unit_minor: Price
    notes: Notes = Field(min_length=1)


class CapacityChange(Strict):
    package_id: UUID
    start_date: date
    capacity: int = Field(ge=1, le=10000, strict=True)


class RequestDecision(Strict):
    accept: bool


class DepartureChange(CapacityChange):
    status: Literal["available", "guaranteed", "sold_out", "cancelled"] = "available"
    note: Annotated[str, Field(max_length=200), AfterValidator(validate_plain_text)] = (
        ""
    )


class CustomerProfile(Strict):
    name: Name
    phone: RequiredPhone
    country: RequiredCountry
