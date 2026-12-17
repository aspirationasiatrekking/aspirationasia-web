from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
)
from sqlalchemy.orm import Session

from app.db.session import get_staff_db
from app.schemas.package_content import (
    PackageContentAdmin,
    PackageContentUpdate,
)
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal
from app.services.package_content import (
    get_package_content,
    save_package_content,
)
from app.services.package_update import (
    PackageNotEditableError,
    PackageNotFoundError,
)

router = APIRouter(
    prefix="/api/v1/admin/packages",
    tags=["Admin Package Content"],
)

NO_CACHE = {
    "Cache-Control": "private, no-store",
}


@router.get(
    "/{package_id}/content",
    response_model=PackageContentAdmin,
)
def read_content(
    package_id: UUID,
    response: Response,
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
    db: Annotated[
        Session,
        Depends(get_staff_db),
    ],
) -> PackageContentAdmin:
    response.headers.update(NO_CACHE)

    if "packages.read" not in staff.permissions:
        raise HTTPException(
            status_code=403,
            detail="Package read permission required.",
            headers=NO_CACHE,
        )

    try:
        return get_package_content(
            db,
            package_id,
        )

    except PackageNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
            headers=NO_CACHE,
        ) from exc


@router.put(
    "/{package_id}/content",
    response_model=PackageContentAdmin,
)
def update_content(
    package_id: UUID,
    payload: PackageContentUpdate,
    response: Response,
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
    db: Annotated[
        Session,
        Depends(get_staff_db),
    ],
) -> PackageContentAdmin:
    response.headers.update(NO_CACHE)

    required_permissions = {
        "packages.read",
        "packages.update",
    }

    if not required_permissions.issubset(staff.permissions):
        raise HTTPException(
            status_code=403,
            detail="Package read and update permissions required.",
            headers=NO_CACHE,
        )

    try:
        return save_package_content(
            db,
            package_id,
            payload,
        )

    except PackageNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
            headers=NO_CACHE,
        ) from exc

    except PackageNotEditableError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc),
            headers=NO_CACHE,
        ) from exc
