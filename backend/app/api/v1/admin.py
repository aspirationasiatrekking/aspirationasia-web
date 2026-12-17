from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.schemas.staff import StaffMe
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal

router = APIRouter(
    prefix="/admin",
    tags=["Administration"],
)


@router.get("/me", response_model=StaffMe)
def get_me(
    response: Response,
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
) -> StaffMe:
    response.headers["Cache-Control"] = "no-store"

    return StaffMe(
        id=staff.staff_id,
        display_name=staff.display_name,
        email=staff.email,
        permissions=sorted(staff.permissions),
    )
