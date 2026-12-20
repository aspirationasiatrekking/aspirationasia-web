from datetime import datetime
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
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PackageMap(Base):
    __tablename__ = "package_maps"

    __table_args__ = (
        CheckConstraint("width > 0 AND height > 0", name="valid_dimensions"),
        CheckConstraint("size_bytes > 0 AND size_bytes <= 4194304", name="valid_size"),
        UniqueConstraint("package_id", name="uq_package_maps_package_id"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid,
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    package_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey("app.packages.id", ondelete="RESTRICT"),
        nullable=False,
    )
    alt_text: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        server_default=text("''"),
    )
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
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
