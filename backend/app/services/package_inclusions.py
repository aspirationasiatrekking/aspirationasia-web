from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Package, PackageInclusions
from app.schemas.package_inclusions import (
    PackageInclusionsAdmin,
    PackageInclusionsPublic,
    PackageInclusionsUpdate,
)
from app.services.package_update import PackageNotEditableError, PackageNotFoundError


class InclusionsConflictError(Exception):
    pass


def get_content(db: Session, package_id: UUID) -> PackageInclusions | None:
    return db.get(PackageInclusions, package_id)


def read_admin(db: Session, package_id: UUID) -> PackageInclusionsAdmin:
    if db.get(Package, package_id) is None:
        raise PackageNotFoundError("Package not found.")
    content = get_content(db, package_id)
    if content is None:
        return PackageInclusionsAdmin(
            package_id=package_id,
            inclusions=[],
            exclusions=[],
            version=0,
            updated_at=None,
        )
    return PackageInclusionsAdmin.model_validate(content)


def read_public(db: Session, slug: str) -> PackageInclusionsPublic:
    package_id = db.scalars(
        select(Package.id).where(Package.slug == slug, Package.status == "published")
    ).one_or_none()
    if package_id is None:
        raise PackageNotFoundError("Package not found.")
    content = get_content(db, package_id)
    if content is None:
        return PackageInclusionsPublic(inclusions=[], exclusions=[])
    return PackageInclusionsPublic.model_validate(content)


def save_admin(
    db: Session,
    package_id: UUID,
    payload: PackageInclusionsUpdate,
) -> PackageInclusionsAdmin:
    try:
        package = db.scalars(
            select(Package)
            .where(
                Package.id == package_id,
                Package.status == "draft",
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        ).one_or_none()
        if package is None:
            if db.get(Package, package_id) is None:
                raise PackageNotFoundError("Package not found.")
            raise PackageNotEditableError("Only draft packages can be edited.")

        content = db.get(PackageInclusions, package_id, populate_existing=True)
        version = content.version if content is not None else 0
        if version != payload.version:
            raise InclusionsConflictError(
                "Inclusions changed elsewhere. Refresh before saving."
            )

        inclusions = [group.model_dump(mode="json") for group in payload.inclusions]
        exclusions = [group.model_dump(mode="json") for group in payload.exclusions]
        if content is None:
            content = PackageInclusions(
                package_id=package_id,
                inclusions=inclusions,
                exclusions=exclusions,
            )
            db.add(content)
        else:
            content.inclusions = inclusions
            content.exclusions = exclusions
            content.version += 1
        db.flush()
        db.refresh(content)
        result = PackageInclusionsAdmin.model_validate(content)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result
