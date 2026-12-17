from uuid import UUID

from sqlalchemy.orm import Session

from app.repositories.admin_package import AdminPackageRepository
from app.repositories.package_content import PackageContentRepository
from app.schemas.package_content import (
    PackageContentAdmin,
    PackageContentUpdate,
)
from app.services.package_update import (
    PackageNotEditableError,
    PackageNotFoundError,
)


def get_package_content(
    db: Session,
    package_id: UUID,
) -> PackageContentAdmin:
    package_repository = AdminPackageRepository(db)

    package = package_repository.get_by_id(package_id)

    if package is None:
        raise PackageNotFoundError("Package not found.")

    repository = PackageContentRepository(db)

    content = repository.get_by_package_id(package_id)

    if content is None:
        return PackageContentAdmin(
            package_id=package_id,
            short_description="",
            trip_facts=[],
            overview={
                "type": "doc",
                "content": [
                    {
                        "type": "paragraph",
                    }
                ],
            },
            created_at=None,
            updated_at=None,
        )

    return PackageContentAdmin.model_validate(content)


def save_package_content(
    db: Session,
    package_id: UUID,
    payload: PackageContentUpdate,
) -> PackageContentAdmin:
    package_repository = AdminPackageRepository(db)
    repository = PackageContentRepository(db)

    try:
        package = package_repository.get_by_id(package_id)

        if package is None:
            raise PackageNotFoundError("Package not found.")

        if package.status != "draft":
            raise PackageNotEditableError("Only draft packages can be edited.")

        row = repository.upsert(
            package_id=package_id,
            payload=payload,
        )

        result = PackageContentAdmin.model_validate(dict(row))

        db.commit()

        return result

    except Exception:
        db.rollback()
        raise
