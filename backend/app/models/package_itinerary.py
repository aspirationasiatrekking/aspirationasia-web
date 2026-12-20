from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PackageItineraryDay(Base):
    __tablename__ = "package_itinerary_days"

    __table_args__ = (
        CheckConstraint(
            "day_number BETWEEN 1 AND 365",
            name="valid_day_number",
        ),
        CheckConstraint(
            "char_length(btrim(title)) > 0",
            name="title_not_empty",
        ),
        CheckConstraint(
            "jsonb_typeof(description) = 'object'",
            name="description_object",
        ),
        CheckConstraint(
            "jsonb_typeof(metrics) = 'array'",
            name="metrics_array",
        ),
        UniqueConstraint(
            "package_id",
            "day_number",
            name="uq_package_itinerary_days_number",
            deferrable=True,
            initially="IMMEDIATE",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid,
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    package_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey(
            "app.packages.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    day_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    description: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text(
            """'{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb"""
        ),
    )

    metrics: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )

    accommodation: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
        server_default=text("''"),
    )

    meals: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        server_default=text("''"),
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class PackageItineraryImage(Base):
    __tablename__ = "package_itinerary_images"

    __table_args__ = (
        CheckConstraint(
            "position BETWEEN 0 AND 2",
            name="valid_position",
        ),
        CheckConstraint(
            "width > 0 AND height > 0",
            name="valid_dimensions",
        ),
        CheckConstraint(
            "size_bytes > 0",
            name="positive_file_size",
        ),
        UniqueConstraint(
            "itinerary_day_id",
            "position",
            name="uq_package_itinerary_images_position",
            deferrable=True,
            initially="IMMEDIATE",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid,
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    itinerary_day_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey(
            "app.package_itinerary_days.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    position: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    alt_text: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        server_default=text("''"),
    )

    width: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    height: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    size_bytes: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
