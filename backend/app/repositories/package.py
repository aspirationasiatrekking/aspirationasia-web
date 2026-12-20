from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Package, PackageContent


class PackageRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_published(
        self,
        limit: int = 20,
        offset: int = 0,
    ) -> list[Package]:
        statement = (
            select(Package)
            .where(Package.status == "published")
            .order_by(
                Package.published_at.desc(),
                Package.id.asc(),
            )
            .limit(limit)
            .offset(offset)
        )

        return list(self.db.scalars(statement).all())

    def get_published_by_slug(
        self,
        slug: str,
    ) -> Package | None:
        statement = select(Package).where(
            Package.slug == slug,
            Package.status == "published",
        )

        return self.db.execute(statement).scalar_one_or_none()

    def get_published_detail_by_slug(
        self,
        slug: str,
    ) -> tuple[Package, PackageContent | None] | None:
        statement = (
            select(Package, PackageContent)
            .outerjoin(
                PackageContent,
                PackageContent.package_id == Package.id,
            )
            .where(
                Package.slug == slug,
                Package.status == "published",
            )
        )

        row = self.db.execute(statement).one_or_none()

        if row is None:
            return None

        return row[0], row[1]
