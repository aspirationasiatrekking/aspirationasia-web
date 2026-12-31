import json
import re
from datetime import datetime
from typing import Annotated, Literal, Self
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

SectionKey = Literal[
    "hero",
    "featured",
    "promotion",
    "trust",
    "destinations",
    "groups",
    "latest",
    "arrangement",
    "moments",
    "inspiration",
    "faq",
    "affiliations",
]
SECTION_KEYS = {
    "hero",
    "featured",
    "promotion",
    "trust",
    "destinations",
    "groups",
    "latest",
    "arrangement",
    "moments",
    "inspiration",
    "faq",
    "affiliations",
}
GroupKey = Literal["nepal-trekking", "nepal-tours", "mt-kailash", "bhutan", "tibet"]
STATIC_IMAGES = {
    "/images/hero/homepage-hero.jpg",
    "/images/about/trekking-team.jpg",
    "/images/destinations/nepal.jfif",
    "/images/destinations/bhutan.jfif",
    "/images/destinations/tibet.jfif",
    "/images/destinations/india.jfif",
    "/images/destinations/kailas.jfif",
    "/images/destinations/china.jfif",
    "/images/trust/facebook.png",
    "/images/trust/google.png",
    "/images/affiliations/ntb.jpg",
    "/images/affiliations/taan.png",
    "/images/affiliations/nma.png",
}


def image_ref(value: str) -> str:
    if not value or value in STATIC_IMAGES:
        return value
    try:
        return str(UUID(value))
    except ValueError as exc:
        raise ValueError("Use a homepage image from the media library.") from exc


def safe_link(value: str) -> str:
    if not value:
        return value
    if re.search(r"[\x00-\x20\x7f\\]", value):
        raise ValueError("Invalid link.")
    if value.startswith("/") and not value.startswith("//"):
        if "%" in value.split("?", 1)[0] or ".." in value.split("?", 1)[0]:
            raise ValueError("Invalid local link.")
        return value
    try:
        parsed = urlsplit(value)
        if (
            parsed.scheme == "https"
            and parsed.hostname
            and not parsed.username
            and not parsed.password
        ):
            return value
    except ValueError:
        pass
    raise ValueError("Use a local path or HTTPS link.")


ImageRef = Annotated[str, Field(max_length=200), AfterValidator(image_ref)]
LinkRef = Annotated[str, Field(max_length=500), AfterValidator(safe_link)]
Title = Annotated[str, Field(min_length=1, max_length=150)]
Short = Annotated[str, Field(max_length=500)]
Long = Annotated[str, Field(max_length=3000)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Section(StrictModel):
    key: SectionKey
    enabled: bool = Field(strict=True)
    title: Title
    limit: int = Field(default=6, ge=1, le=24, strict=True)


class Hero(StrictModel):
    headline: Title
    description: Short
    image: ImageRef


class Promotion(StrictModel):
    title: Title
    description: Short
    image: ImageRef = ""
    button_label: Title = "Explore trips"
    href: LinkRef = "/trips"
    ends_at: datetime | None = None

    @model_validator(mode="after")
    def timezone_required(self) -> Self:
        if self.ends_at is not None and self.ends_at.utcoffset() is None:
            raise ValueError("Promotion end time must include a timezone.")
        return self


class Tile(StrictModel):
    title: Title
    description: Short = ""
    image: ImageRef = ""
    href: LinkRef = ""


class Destination(StrictModel):
    group_id: GroupKey
    title: Title
    image: ImageRef


class Arrangement(StrictModel):
    title: Title
    description: Short
    benefits: list[Title] = Field(max_length=8)
    trust_title: Short = ""
    trust_description: Short = ""
    image: ImageRef


class FAQ(StrictModel):
    question: Title
    answer: Long = Field(min_length=1)


class ReviewRating(StrictModel):
    platform: Literal["google", "facebook", "tripadvisor"]
    score: (
        Annotated[float, Field(ge=1, le=5, allow_inf_nan=False, strict=True)] | None
    ) = None
    review_count: int | None = Field(default=None, ge=0, le=100000000, strict=True)
    href: LinkRef = ""

    @model_validator(mode="after")
    def check_profile(self) -> Self:
        if self.href and not self.href.startswith("https://"):
            raise ValueError("Use an HTTPS review profile link.")
        return self


class ReviewSummary(StrictModel):
    enabled: bool = Field(default=True, strict=True)
    travellers: int | None = Field(default=None, ge=1, le=100000000, strict=True)
    countries: int | None = Field(default=None, ge=1, le=250, strict=True)
    platforms: list[ReviewRating] = Field(
        default_factory=lambda: [
            ReviewRating(platform="google"),
            ReviewRating(platform="facebook"),
            ReviewRating(platform="tripadvisor"),
        ],
        max_length=3,
    )

    @model_validator(mode="after")
    def unique_platforms(self) -> Self:
        if len({item.platform for item in self.platforms}) != len(self.platforms):
            raise ValueError("Each review platform must be unique.")
        return self


class HomepageConfig(StrictModel):
    sections: list[Section] = Field(min_length=12, max_length=12)
    hero: Hero
    promotion: Promotion
    trust: list[Tile] = Field(max_length=12)
    reviews: ReviewSummary = Field(default_factory=ReviewSummary)
    destinations: list[Destination] = Field(max_length=5)
    arrangement: Arrangement
    moments: list[Tile] = Field(max_length=24)
    inspiration: list[Tile] = Field(max_length=12)
    faqs: list[FAQ] = Field(max_length=50)
    affiliations: list[Tile] = Field(max_length=24)

    @model_validator(mode="after")
    def validate_structure(self) -> Self:
        if {section.key for section in self.sections} != SECTION_KEYS:
            raise ValueError("All twelve homepage sections must occur exactly once.")
        if self.sections[0].key != "hero" or not self.sections[0].enabled:
            raise ValueError("The hero must remain first and enabled.")
        if len({item.group_id for item in self.destinations}) != len(self.destinations):
            raise ValueError("Destination groups must be unique.")
        if (
            len(
                json.dumps(self.model_dump(mode="json"), ensure_ascii=False).encode(
                    "utf-8"
                )
            )
            > 240000
        ):
            raise ValueError("Homepage content is too large.")
        return self

    def media_ids(self) -> set[UUID]:
        images = [self.hero.image, self.promotion.image, self.arrangement.image]
        images.extend(
            item.image
            for item in [
                *self.trust,
                *self.destinations,
                *self.moments,
                *self.inspiration,
                *self.affiliations,
            ]
        )
        return {UUID(value) for value in images if value and value not in STATIC_IMAGES}


class HomepageSave(StrictModel):
    version: int = Field(ge=1, le=2147483646, strict=True)
    config: HomepageConfig


class HomepageAction(StrictModel):
    version: int = Field(ge=1, le=2147483646, strict=True)
