from uuid import UUID

from sqlalchemy.orm import Session

from app.repositories.admin_package import AdminPackageRepository
from app.schemas.admin_package import PackageAdmin, PackageUpdate


class PackageNotFoundError(Exception):
    pass


class PackageNotEditableError(Exception):
    pass


def update_package_draft(
    db: Session,
    package_id: UUID,
    payload: PackageUpdate,
) -> PackageAdmin:
    repository = AdminPackageRepository(db)

    try:
        row = repository.update_draft(
            package_id=package_id,
            title=payload.title,
            duration_value=payload.duration_value,
        )

        if row is None:
            package = repository.get_by_id(package_id)

            if package is None:
                raise PackageNotFoundError("Package not found.")

            raise PackageNotEditableError("Only draft packages can be edited.")

        result = PackageAdmin.model_validate(dict(row))

        db.commit()

        return result

    except Exception:
        db.rollback()
        raise
