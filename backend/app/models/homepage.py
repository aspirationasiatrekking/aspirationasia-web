from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, Integer, Uuid, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Homepage(Base):
    __tablename__ = "homepage"
    __table_args__ = (
        CheckConstraint("id = 1", name="singleton"),
        CheckConstraint(
            "version >= 1 AND published_version BETWEEN 1 AND version", name="version"
        ),
        CheckConstraint(
            "jsonb_typeof(draft) = 'object' AND jsonb_typeof(published) = 'object'",
            name="objects",
        ),
        CheckConstraint(
            "octet_length(draft::text) <= 262144 AND octet_length(published::text) <= 262144",
            name="size",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    published_version: Mapped[int] = mapped_column(Integer, nullable=False)
    draft: Mapped[dict] = mapped_column(JSONB, nullable=False)
    published: Mapped[dict] = mapped_column(JSONB, nullable=False)
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class HomepageMedia(Base):
    __tablename__ = "homepage_media"
    __table_args__ = (
        CheckConstraint("width > 0 AND height > 0", name="dimensions"),
        CheckConstraint("size_bytes BETWEEN 1 AND 4194304", name="size"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid, primary_key=True, server_default=text("gen_random_uuid()")
    )
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
