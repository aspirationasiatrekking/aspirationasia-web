from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Package, PackageDetails
from app.schemas.admin_package import PackageAdmin
from app.schemas.package_details import (
    PackageDetailsAdmin,
    PackageDetailsPublic,
    PackageDetailsUpdate,
    PackageTransition,
)
from app.services.package_update import PackageNotEditableError, PackageNotFoundError


class DetailsConflictError(Exception):
    pass


def read_admin(db: Session, package_id: UUID) -> PackageDetailsAdmin:
    if db.get(Package, package_id) is None:
        raise PackageNotFoundError("Package not found.")
    row = db.get(PackageDetails, package_id)
    return admin_result(package_id, row)


def admin_result(package_id: UUID, row: PackageDetails | None) -> PackageDetailsAdmin:
    details = (
        PackageDetailsPublic.model_validate(row.details)
        if row
        else PackageDetailsPublic()
    )
    return PackageDetailsAdmin(
        **details.model_dump(),
        package_id=package_id,
        version=row.version if row else 0,
        updated_at=row.updated_at if row else None,
    )


def read_public(db: Session, slug: str) -> PackageDetailsPublic:
    package_id = db.scalars(
        select(Package.id).where(Package.slug == slug, Package.status == "published")
    ).one_or_none()
    if package_id is None:
        raise PackageNotFoundError("Package not found.")
    row = db.get(PackageDetails, package_id)
    return (
        PackageDetailsPublic.model_validate(row.details)
        if row
        else PackageDetailsPublic()
    )


def save_admin(
    db: Session, package_id: UUID, payload: PackageDetailsUpdate
) -> PackageDetailsAdmin:
    try:
        package = db.scalars(
            select(Package)
            .where(Package.id == package_id, Package.status == "draft")
            .with_for_update()
            .execution_options(populate_existing=True)
        ).one_or_none()
        if package is None:
            if db.get(Package, package_id) is None:
                raise PackageNotFoundError("Package not found.")
            raise PackageNotEditableError("Only draft packages can be edited.")
        row = db.get(PackageDetails, package_id, populate_existing=True)
        version = row.version if row else 0
        if payload.version != version:
            raise DetailsConflictError(
                "Details changed elsewhere. Refresh before saving."
            )
        details = payload.model_dump(mode="json", exclude={"version"})
        today = datetime.now(ZoneInfo("Asia/Kathmandu")).date().isoformat()
        existing_dates = (
            {
                departure.start_date
                for departure in PackageDetailsPublic.model_validate(
                    row.details
                ).departures
            }
            if row
            else set()
        )
        if any(
            departure.start_date < today and departure.start_date not in existing_dates
            for departure in payload.departures
        ):
            raise DetailsConflictError(
                "New departures cannot start before today (Nepal time)."
            )
        if row is None:
            row = PackageDetails(package_id=package_id, details=details)
            db.add(row)
        else:
            row.details = details
            row.version += 1
        db.flush()
        db.refresh(row)
        result = admin_result(package_id, row)
        db.commit()
        return result
    except IntegrityError as exc:
        db.rollback()
        if (
            getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
            == "ck_managed_departures"
        ):
            raise DetailsConflictError(
                "Managed departures must stay listed. Manage them in Bookings & reservations."
            ) from exc
        raise
    except Exception:
        db.rollback()
        raise


def transition(
    db: Session, package_id: UUID, payload: PackageTransition
) -> PackageAdmin:
    try:
        changed = db.execute(
            text("SELECT app.transition_package(:id, :expected, :target)"),
            {"id": package_id, "expected": payload.expected, "target": payload.target},
        ).scalar_one()
        if not changed:
            if db.get(Package, package_id) is None:
                raise PackageNotFoundError("Package not found.")
            raise DetailsConflictError(
                "Package status changed. Refresh before trying again."
            )
        package = db.get(Package, package_id, populate_existing=True)
        result = PackageAdmin.model_validate(package)
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise
