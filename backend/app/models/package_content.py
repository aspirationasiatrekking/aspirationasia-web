from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PackageContent(Base):
    __tablename__ = "package_contents"

    __table_args__ = (
        CheckConstraint(
            "char_length(short_description) <= 2000",
            name="short_description_length",
        ),
        CheckConstraint(
            "jsonb_typeof(trip_facts) = 'array'",
            name="trip_facts_array",
        ),
        CheckConstraint(
            "jsonb_typeof(overview) = 'object'",
            name="overview_object",
        ),
    )

    package_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey(
            "app.packages.id",
            ondelete="RESTRICT",
        ),
        primary_key=True,
    )

    short_description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        server_default=text("''"),
    )

    trip_facts: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )

    overview: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text(
            """'{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb"""
        ),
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
    )
