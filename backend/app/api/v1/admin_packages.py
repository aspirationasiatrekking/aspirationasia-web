from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
)
from sqlalchemy.orm import Session

from app.db.session import get_staff_db
from app.repositories.admin_package import AdminPackageRepository
from app.schemas.admin_package import (
    PackageAdmin,
    PackageAdminList,
    PackageCreate,
    PackageStatus,
)
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal
from app.services.package_creation import (
    DuplicatePackageSlugError,
    InvalidPackageTitleError,
    create_package_draft,
)

router = APIRouter(
    prefix="/api/v1/admin/packages",
    tags=["Admin Packages"],
)


@router.get(
    "",
    response_model=PackageAdminList,
)
def list_admin_packages(
    response: Response,
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
    db: Annotated[
        Session,
        Depends(get_staff_db),
    ],
    limit: Annotated[
        int,
        Query(ge=1, le=100),
    ] = 20,
    offset: Annotated[
        int,
        Query(ge=0),
    ] = 0,
    status: Annotated[
        PackageStatus | None,
        Query(),
    ] = None,
    search: Annotated[
        str | None,
        Query(max_length=200),
    ] = None,
) -> PackageAdminList:
    if "packages.read" not in staff.permissions:
        raise HTTPException(
            status_code=403,
            detail="Package read permission required.",
            headers={"Cache-Control": "private, no-store"},
        )

    response.headers["Cache-Control"] = "private, no-store"

    repository = AdminPackageRepository(db)

    packages, total = repository.list_packages(
        limit=limit,
        offset=offset,
        status=status,
        search=search,
    )

    return PackageAdminList(
        items=[PackageAdmin.model_validate(package) for package in packages],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "",
    response_model=PackageAdmin,
    status_code=201,
)
def create_admin_package(
    payload: PackageCreate,
    response: Response,
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
    db: Annotated[
        Session,
        Depends(get_staff_db),
    ],
) -> PackageAdmin:
    response.headers["Cache-Control"] = "private, no-store"

    if "packages.create" not in staff.permissions:
        raise HTTPException(
            status_code=403,
            detail="Package create permission required.",
        )

    try:
        return create_package_draft(
            db,
            payload,
        )

    except DuplicatePackageSlugError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc),
        ) from exc

    except InvalidPackageTitleError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc
