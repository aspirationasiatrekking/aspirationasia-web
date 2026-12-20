import re
import unicodedata

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.repositories.admin_package import AdminPackageRepository
from app.schemas.admin_package import PackageAdmin, PackageCreate


class DuplicatePackageSlugError(Exception):
    pass


class InvalidPackageTitleError(Exception):
    pass


def generate_slug(title: str) -> str:
    normalized = unicodedata.normalize(
        "NFKD",
        title.lower(),
    )

    ascii_title = normalized.encode("ascii", errors="ignore").decode("ascii")

    slug = re.sub(
        r"[^a-z0-9]+",
        "-",
        ascii_title,
    ).strip("-")

    slug = slug[:200].rstrip("-")

    if not slug:
        raise InvalidPackageTitleError("Package title cannot produce a valid URL slug.")

    return slug


def create_package_draft(
    db: Session,
    payload: PackageCreate,
) -> PackageAdmin:
    repository = AdminPackageRepository(db)

    slug = generate_slug(payload.title)

    try:
        package = repository.create_draft(
            title=payload.title,
            slug=slug,
            duration_value=payload.duration_value,
        )

        result = PackageAdmin.model_validate(dict(package))

        db.commit()

        return result

    except IntegrityError as exc:
        db.rollback()

        diagnostic = getattr(
            exc.orig,
            "diag",
            None,
        )

        if (
            getattr(exc.orig, "sqlstate", None) == "23505"
            and getattr(
                diagnostic,
                "constraint_name",
                None,
            )
            == "uq_packages_slug"
        ):
            raise DuplicatePackageSlugError(
                "A package with this URL slug already exists."
            ) from exc

        raise
