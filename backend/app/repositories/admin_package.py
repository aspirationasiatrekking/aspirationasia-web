from uuid import UUID

from sqlalchemy import func, or_, select, text
from sqlalchemy.engine import RowMapping
from sqlalchemy.orm import Session

from app.models import Package


class AdminPackageRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_packages(
        self,
        *,
        limit: int = 20,
        offset: int = 0,
        status: str | None = None,
        search: str | None = None,
    ) -> tuple[list[Package], int]:
        filters = []

        if status == "active":
            filters.append(Package.status.in_(("draft", "published")))
        elif status is not None:
            filters.append(Package.status == status)

        if search and search.strip():
            term = search.strip()

            filters.append(
                or_(
                    Package.title.icontains(
                        term,
                        autoescape=True,
                    ),
                    Package.slug.icontains(
                        term,
                        autoescape=True,
                    ),
                )
            )

        count_statement = select(func.count()).select_from(Package).where(*filters)

        total = self.db.execute(count_statement).scalar_one()

        statement = (
            select(Package)
            .where(*filters)
            .order_by(
                Package.updated_at.desc(),
                Package.id.desc(),
            )
            .limit(limit)
            .offset(offset)
        )

        packages = list(self.db.scalars(statement).all())

        return packages, total

    def get_by_id(
        self,
        package_id: UUID,
    ) -> Package | None:
        statement = select(Package).where(Package.id == package_id)

        return self.db.execute(statement).scalar_one_or_none()

    def create_draft(
        self,
        *,
        title: str,
        slug: str,
        duration_value: int,
    ) -> RowMapping:
        statement = text(
            """
            INSERT INTO app.packages (
                title,
                slug,
                duration_value
            )
            VALUES (
                :title,
                :slug,
                :duration_value
            )
            RETURNING
                id,
                title,
                slug,
                duration_value,
                duration_unit,
                status,
                created_at,
                updated_at,
                published_at
            """
        )

        return (
            self.db.execute(
                statement,
                {
                    "title": title,
                    "slug": slug,
                    "duration_value": duration_value,
                },
            )
            .mappings()
            .one()
        )

    def update_draft(
        self,
        *,
        package_id: UUID,
        title: str,
        duration_value: int,
    ) -> RowMapping | None:
        statement = text(
            """
            UPDATE app.packages
            SET
                title = :title,
                duration_value = :duration_value,
                updated_at = now()
            WHERE
                id = :package_id
                AND status = 'draft'
            RETURNING
                id,
                title,
                slug,
                duration_value,
                duration_unit,
                status,
                created_at,
                updated_at,
                published_at
            """
        )

        return (
            self.db.execute(
                statement,
                {
                    "package_id": package_id,
                    "title": title,
                    "duration_value": duration_value,
                },
            )
            .mappings()
            .one_or_none()
        )
