import asyncio
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session
from starlette.requests import ClientDisconnect

from app.api.v1.admin_package_gallery import require_gallery_read, require_gallery_write
from app.api.v1.public_package_gallery import Slug
from app.db.session import get_db, get_staff_db
from app.schemas.admin_package import PackageAdmin
from app.schemas.package_details import (
    PackageDetailsAdmin,
    PackageDetailsPublic,
    PackageDetailsUpdate,
    PackageTransition,
    transition_permission,
)
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal
from app.services.package_details import (
    DetailsConflictError,
    read_admin,
    read_public,
    save_admin,
    transition,
)
from app.services.package_update import PackageNotEditableError, PackageNotFoundError

admin_router = APIRouter(
    prefix="/api/v1/admin/packages", tags=["Admin Package Details"]
)
public_router = APIRouter(prefix="/api/v1/packages", tags=["Public Package Details"])
NO_STORE = {"Cache-Control": "private, no-store"}
MAX_BODY = 262144

StaffDB = Annotated[Session, Depends(get_staff_db)]
PublicDB = Annotated[Session, Depends(get_db)]
Staff = Annotated[StaffPrincipal, Depends(get_current_staff)]


async def read_json(request: Request) -> bytes:
    content_type = (
        request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    )
    if content_type != "application/json":
        raise HTTPException(415, "JSON request required.", headers=NO_STORE)
    if request.headers.get("content-encoding", "identity").lower() != "identity":
        raise HTTPException(
            415, "Encoded requests are not supported.", headers=NO_STORE
        )
    raw_length = request.headers.get("content-length")
    if raw_length is not None:
        if (
            not raw_length.isascii()
            or not raw_length.isdecimal()
            or len(raw_length) > 16
        ):
            raise HTTPException(400, "Invalid content length.", headers=NO_STORE)
        if int(raw_length) > MAX_BODY:
            raise HTTPException(413, "Content is too large.", headers=NO_STORE)
    data = bytearray()
    try:
        async with asyncio.timeout(20):
            async for chunk in request.stream():
                if len(data) + len(chunk) > MAX_BODY:
                    raise HTTPException(413, "Content is too large.", headers=NO_STORE)
                data.extend(chunk)
    except TimeoutError as exc:
        raise HTTPException(408, "Request timed out.", headers=NO_STORE) from exc
    except ClientDisconnect as exc:
        raise HTTPException(400, "Request interrupted.", headers=NO_STORE) from exc
    if raw_length is not None and len(data) != int(raw_length):
        raise HTTPException(400, "Incomplete request body.", headers=NO_STORE)
    return bytes(data)


def parse_json[Model: BaseModel](model: type[Model], data: bytes) -> Model:
    try:
        return model.model_validate_json(data)
    except ValidationError as exc:
        raise HTTPException(
            422,
            "Invalid details. Check prices, group ranges, dates and text.",
            headers=NO_STORE,
        ) from exc


async def read_update(request: Request) -> PackageDetailsUpdate:
    return parse_json(PackageDetailsUpdate, await read_json(request))


async def read_transition(request: Request) -> PackageTransition:
    return parse_json(PackageTransition, await read_json(request))


@admin_router.get(
    "/{package_id}/details",
    response_model=PackageDetailsAdmin,
    dependencies=[Depends(require_gallery_read)],
)
def get_admin(package_id: UUID, response: Response, db: StaffDB):
    response.headers.update(NO_STORE)
    try:
        return read_admin(db, package_id)
    except PackageNotFoundError as exc:
        raise HTTPException(404, str(exc), headers=NO_STORE) from exc


@admin_router.put(
    "/{package_id}/details",
    response_model=PackageDetailsAdmin,
    dependencies=[Depends(require_gallery_write)],
)
def update_admin(
    package_id: UUID,
    response: Response,
    db: StaffDB,
    payload: Annotated[PackageDetailsUpdate, Depends(read_update)],
):
    response.headers.update(NO_STORE)
    try:
        return save_admin(db, package_id, payload)
    except PackageNotFoundError as exc:
        raise HTTPException(404, str(exc), headers=NO_STORE) from exc
    except (PackageNotEditableError, DetailsConflictError) as exc:
        raise HTTPException(409, str(exc), headers=NO_STORE) from exc


@admin_router.put(
    "/{package_id}/status",
    response_model=PackageAdmin,
    dependencies=[Depends(require_gallery_read)],
)
def update_status(
    package_id: UUID,
    response: Response,
    db: StaffDB,
    staff: Staff,
    payload: Annotated[PackageTransition, Depends(read_transition)],
):
    response.headers.update(NO_STORE)
    permission = transition_permission(payload)
    if permission is None:
        raise HTTPException(409, "Invalid status transition.", headers=NO_STORE)
    if permission not in staff.permissions:
        raise HTTPException(
            403, "Package lifecycle permission required.", headers=NO_STORE
        )
    try:
        return transition(db, package_id, payload)
    except PackageNotFoundError as exc:
        raise HTTPException(404, str(exc), headers=NO_STORE) from exc
    except DetailsConflictError as exc:
        raise HTTPException(409, str(exc), headers=NO_STORE) from exc


@public_router.get("/{slug}/details", response_model=PackageDetailsPublic)
def get_public(slug: Slug, response: Response, db: PublicDB):
    response.headers["Cache-Control"] = "no-store"
    try:
        return read_public(db, slug)
    except PackageNotFoundError as exc:
        raise HTTPException(
            404, "Package not found.", headers={"Cache-Control": "no-store"}
        ) from exc
