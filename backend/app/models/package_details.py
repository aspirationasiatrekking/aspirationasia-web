from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, Uuid, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PackageDetails(Base):
    """Versioned optional commercial and practical information."""

    __tablename__ = "package_details"
    __table_args__ = (
        CheckConstraint("jsonb_typeof(details) = 'object'", name="object"),
        CheckConstraint("octet_length(CAST(details AS text)) <= 262144", name="size"),
        CheckConstraint("version >= 1", name="version"),
    )

    package_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("app.packages.id", ondelete="RESTRICT"), primary_key=True
    )
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    version: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
