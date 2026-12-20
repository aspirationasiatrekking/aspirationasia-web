from sqlalchemy import CheckConstraint, Integer
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SiteNavigation(Base):
    __tablename__ = "site_navigation"
    __table_args__ = (
        CheckConstraint("id = 1", name="singleton"),
        CheckConstraint("version >= 1", name="version"),
        CheckConstraint("jsonb_typeof(config) = 'object'", name="object"),
        CheckConstraint("octet_length(config::text) <= 262144", name="size"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    config: Mapped[dict] = mapped_column(JSONB, nullable=False)
