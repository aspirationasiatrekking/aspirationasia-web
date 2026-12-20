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


class PackageGalleryImage(Base):
    __tablename__ = "package_gallery_images"

    __table_args__ = (
        CheckConstraint(
            "position >= 0",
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
            "package_id",
            "position",
            name="uq_package_gallery_images_position",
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
