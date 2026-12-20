from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import RowMapping
from sqlalchemy.orm import Session

from app.models import PackageContent
from app.schemas.package_content import PackageContentUpdate


class PackageContentRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_package_id(
        self,
        package_id: UUID,
    ) -> PackageContent | None:
        statement = select(PackageContent).where(
            PackageContent.package_id == package_id
        )

        return self.db.execute(statement).scalar_one_or_none()

    def upsert(
        self,
        *,
        package_id: UUID,
        payload: PackageContentUpdate,
    ) -> RowMapping:
        table = PackageContent.__table__

        statement = insert(table).values(
            package_id=package_id,
            short_description=payload.short_description,
            trip_facts=[fact.model_dump(mode="json") for fact in payload.trip_facts],
            overview=payload.overview,
        )

        statement = statement.on_conflict_do_update(
            index_elements=[table.c.package_id],
            set_={
                "short_description": (statement.excluded.short_description),
                "trip_facts": statement.excluded.trip_facts,
                "overview": statement.excluded.overview,
                "updated_at": func.now(),
            },
        )

        statement = statement.returning(*table.c)

        return self.db.execute(statement).mappings().one()
