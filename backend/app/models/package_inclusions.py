from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PackageInclusions(Base):
    __tablename__ = "package_inclusions"

    __table_args__ = (
        CheckConstraint(
            "CASE WHEN jsonb_typeof(inclusions) = 'array' "
            "THEN jsonb_array_length(inclusions) <= 100 ELSE false END",
            name="inclusions_array",
        ),
        CheckConstraint(
            "CASE WHEN jsonb_typeof(exclusions) = 'array' "
            "THEN jsonb_array_length(exclusions) <= 100 ELSE false END",
            name="exclusions_array",
        ),
        CheckConstraint(
            "octet_length(CAST(inclusions AS text)) + "
            "octet_length(CAST(exclusions AS text)) <= 1048576",
            name="content_size",
        ),
        CheckConstraint("version >= 1", name="positive_version"),
    )

    package_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey("app.packages.id", ondelete="RESTRICT"),
        primary_key=True,
    )
    inclusions: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    exclusions: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default=text("1"),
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
