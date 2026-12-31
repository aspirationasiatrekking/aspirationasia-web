import logging
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.admin_package_gallery import read_gallery_upload
from app.api.v1.package_details import read_json
from app.db.session import get_db, get_staff_db
from app.models import Homepage, HomepageMedia
from app.schemas.homepage import HomepageAction, HomepageConfig, HomepageSave
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal
from app.services.image_processing import ImageProcessingError, process_image
from app.services.media_storage import (
    HomepageLocation,
    MediaNotFoundError,
    MediaStorageError,
    S3MediaStorage,
    get_media_storage,
)

router = APIRouter(prefix="/api/v1", tags=["Homepage CMS"])
Staff = Annotated[StaffPrincipal, Depends(get_current_staff)]
StaffDB = Annotated[Session, Depends(get_staff_db)]
PublicDB = Annotated[Session, Depends(get_db)]
Storage = Annotated[S3MediaStorage, Depends(get_media_storage)]
NO_STORE = {"Cache-Control": "private, no-store"}
MAX_MEDIA = 200
logger = logging.getLogger(__name__)


def fail(status: int, message: str) -> HTTPException:
    return HTTPException(status, message, headers=NO_STORE)


def require_read(staff: Staff) -> None:
    if "homepage.read" not in staff.permissions:
        raise fail(403, "Homepage read permission required.")


def require_manage(staff: Staff) -> None:
    require_read(staff)
    if "homepage.manage" not in staff.permissions:
        raise fail(403, "Homepage manage permission required.")


def require_publish(staff: Staff) -> None:
    require_read(staff)
    if "homepage.publish" not in staff.permissions:
        raise fail(403, "Homepage publish permission required.")


READ = [Depends(require_read)]
WRITE = [Depends(require_manage)]
PUBLISH = [Depends(require_publish)]


async def read_save(request: Request) -> HomepageSave:
    raw = await read_json(request)
    try:
        return HomepageSave.model_validate_json(raw)
    except ValidationError as exc:
        # Only field locations and messages, never reflect the submitted input.
        first = exc.errors(
            include_input=False, include_context=False, include_url=False
        )[0]
        location = ".".join(str(part) for part in first["loc"])
        raise fail(422, f"{location}: {first['msg']}") from exc


async def read_action(request: Request) -> HomepageAction:
    raw = await read_json(request)
    try:
        return HomepageAction.model_validate_json(raw)
    except ValidationError as exc:
        raise fail(422, "Invalid homepage revision.") from exc


def get_page(db: Session, *, lock: bool = False) -> Homepage:
    statement = select(Homepage).where(Homepage.id == 1)
    if lock:
        statement = statement.with_for_update()
    row = db.execute(statement).scalar_one_or_none()
    if row is None:
        raise fail(503, "Homepage is not initialized.")
    return row


def check_version(row: Homepage, version: int) -> None:
    if row.version != version:
        raise fail(409, "Homepage changed elsewhere. Reload before saving.")


def ensure_media(db: Session, config: HomepageConfig) -> None:
    ids = config.media_ids()
    if ids:
        found = set(
            db.scalars(select(HomepageMedia.id).where(HomepageMedia.id.in_(ids))).all()
        )
        if found != ids:
            raise fail(422, "A selected homepage image no longer exists.")


def state(row: Homepage) -> dict:
    return {
        "version": row.version,
        "published_version": row.published_version,
        "published_at": row.published_at,
        "config": row.draft,
        "has_unpublished_changes": row.draft != row.published,
    }


@router.get("/admin/homepage", dependencies=READ)
def admin_homepage(response: Response, db: StaffDB):
    response.headers.update(NO_STORE)
    return state(get_page(db))


@router.put("/admin/homepage", dependencies=WRITE)
def save_homepage(
    response: Response,
    db: StaffDB,
    payload: Annotated[HomepageSave, Depends(read_save)],
):
    response.headers.update(NO_STORE)
    row = get_page(db, lock=True)
    check_version(row, payload.version)
    ensure_media(db, payload.config)
    row.draft = payload.config.model_dump(mode="json")
    row.version += 1
    db.commit()
    return state(row)


@router.post("/admin/homepage/publish", dependencies=PUBLISH)
def publish_homepage(
    response: Response,
    db: StaffDB,
    payload: Annotated[HomepageAction, Depends(read_action)],
):
    response.headers.update(NO_STORE)
    row = get_page(db, lock=True)
    check_version(row, payload.version)
    config = HomepageConfig.model_validate(row.draft)
    ensure_media(db, config)
    row.published = config.model_dump(mode="json")
    row.published_version = row.version
    row.published_at = datetime.now(UTC)
    db.commit()
    return state(row)


@router.post("/admin/homepage/discard", dependencies=WRITE)
def discard_homepage(
    response: Response,
    db: StaffDB,
    payload: Annotated[HomepageAction, Depends(read_action)],
):
    response.headers.update(NO_STORE)
    row = get_page(db, lock=True)
    check_version(row, payload.version)
    row.draft = row.published
    row.version += 1
    db.commit()
    return state(row)


@router.get("/homepage")
def public_homepage(response: Response, db: PublicDB):
    response.headers["Cache-Control"] = "no-store"
    # Column-level public grants prevent reading draft, version or other internal data.
    result = db.execute(
        select(Homepage.published).where(Homepage.id == 1)
    ).scalar_one_or_none()
    if result is None:
        raise fail(503, "Homepage is not initialized.")
    return HomepageConfig.model_validate(result)


def media_result(row: HomepageMedia) -> dict:
    return {
        "id": str(row.id),
        "width": row.width,
        "height": row.height,
        "size_bytes": row.size_bytes,
        "created_at": row.created_at,
    }


@router.get("/admin/homepage/media", dependencies=READ)
def list_media(response: Response, db: StaffDB):
    response.headers.update(NO_STORE)
    rows = db.scalars(
        select(HomepageMedia).order_by(
            HomepageMedia.created_at.desc(), HomepageMedia.id
        )
    ).all()
    return {"items": [media_result(row) for row in rows]}


@contextmanager
def media_errors() -> Iterator[None]:
    try:
        yield
    except ImageProcessingError as exc:
        raise fail(422, str(exc)) from exc
    except MediaNotFoundError as exc:
        raise fail(404, "Image not found.") from exc
    except MediaStorageError as exc:
        raise fail(503, "Homepage media storage unavailable.") from exc


@router.post("/admin/homepage/media", status_code=201, dependencies=WRITE)
def upload_media(
    response: Response,
    db: StaffDB,
    storage: Storage,
    data: Annotated[bytes, Depends(read_gallery_upload)],
):
    response.headers.update(NO_STORE)
    with media_errors():
        image = process_image(data)
        get_page(db, lock=True)
        count = db.scalar(select(func.count()).select_from(HomepageMedia))
        if count is not None and count >= MAX_MEDIA:
            raise fail(409, "Media library is full. Remove unused images first.")
        image_id = uuid4()
        location = HomepageLocation(image_id)
        row = HomepageMedia(
            id=image_id,
            width=image.width,
            height=image.height,
            size_bytes=image.size_bytes,
        )
        db.add(row)
        # Flush before object upload. If commit is uncertain, preserve object.
        db.flush()
        storage.upload(location, image)
        db.commit()
        return media_result(row)


@router.delete("/admin/homepage/media/{image_id}", status_code=204, dependencies=WRITE)
def delete_media(image_id: UUID, db: StaffDB, storage: Storage):
    row = get_page(db, lock=True)
    refs = (
        HomepageConfig.model_validate(row.draft).media_ids()
        | HomepageConfig.model_validate(row.published).media_ids()
    )
    if image_id in refs:
        raise fail(
            409,
            "Image is used in the saved draft or published homepage. Remove its references first.",
        )
    media = db.get(HomepageMedia, image_id)
    if media is None:
        raise fail(404, "Image not found.")
    db.delete(media)
    db.commit()
    # Delete after metadata commit: if storage fails, the object is no longer served.
    try:
        storage.delete(HomepageLocation(image_id))
    except MediaStorageError:
        logger.warning("Homepage object cleanup failed for %s", image_id)
    return Response(status_code=204, headers=NO_STORE)


def get_file(image_id: UUID, db: Session, storage: S3MediaStorage) -> Response:
    # Public RLS only exposes images referenced in the published configuration.
    row = db.get(HomepageMedia, image_id)
    if row is None:
        raise fail(404, "Image not found.")
    with media_errors():
        data = storage.download(HomepageLocation(image_id))
        if len(data) != row.size_bytes:
            raise fail(503, "Image size mismatch.")
        return Response(
            data,
            media_type="image/webp",
            headers={
                **NO_STORE,
                "Content-Disposition": "inline",
                "X-Content-Type-Options": "nosniff",
            },
        )


@router.get("/admin/homepage/media/{image_id}/file", dependencies=READ)
def admin_file(image_id: UUID, db: StaffDB, storage: Storage):
    return get_file(image_id, db, storage)


@router.get("/homepage/media/{image_id}/file")
def public_file(image_id: UUID, db: PublicDB, storage: Storage):
    return get_file(image_id, db, storage)
