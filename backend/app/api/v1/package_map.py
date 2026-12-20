from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.api.v1.admin_package_gallery import (
    read_gallery_upload,
    require_gallery_read,
    require_gallery_write,
)
from app.api.v1.public_package_gallery import Slug
from app.db.session import get_db, get_staff_db
from app.schemas.package_map import PackageMapAdmin, PackageMapPublic, PackageMapUpdate
from app.services.image_processing import ImageProcessingError
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
    get_media_storage,
)
from app.services.package_map import (
    MapConflictError,
    MapNotFoundError,
    PackageMapService,
)

admin_router = APIRouter(
    prefix="/api/v1/admin/packages/{package_id}/map", tags=["Admin Trip Map"]
)
public_router = APIRouter(
    prefix="/api/v1/packages/{slug}/map", tags=["Public Trip Map"]
)
NO_STORE = {"Cache-Control": "private, no-store"}
PUBLIC_NO_STORE = {"Cache-Control": "no-store"}
READ = [Depends(require_gallery_read)]
WRITE = [Depends(require_gallery_write)]
Storage = Annotated[S3MediaStorage, Depends(get_media_storage)]


def get_admin_service(db: Annotated[Session, Depends(get_staff_db)], storage: Storage):
    return PackageMapService(db, storage)


def get_public_service(db: Annotated[Session, Depends(get_db)], storage: Storage):
    return PackageMapService(db, storage)


AdminService = Annotated[PackageMapService, Depends(get_admin_service)]
PublicService = Annotated[PackageMapService, Depends(get_public_service)]


@contextmanager
def map_errors() -> Iterator[None]:
    try:
        yield
    except MapNotFoundError as exc:
        raise HTTPException(404, str(exc), headers=NO_STORE) from exc
    except MapConflictError as exc:
        raise HTTPException(409, str(exc), headers=NO_STORE) from exc
    except ImageProcessingError as exc:
        raise HTTPException(422, str(exc), headers=NO_STORE) from exc
    except MediaStorageError as exc:
        raise HTTPException(
            503, "Trip map storage temporarily unavailable.", headers=NO_STORE
        ) from exc


def image_response(data: bytes, cache: dict[str, str]) -> Response:
    return Response(
        data,
        media_type="image/webp",
        headers={
            **cache,
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )


@admin_router.get("", response_model=PackageMapAdmin | None, dependencies=READ)
def read_admin(package_id: UUID, response: Response, service: AdminService):
    response.headers.update(NO_STORE)
    with map_errors():
        return service.read_admin(package_id)


@admin_router.post(
    "", response_model=PackageMapAdmin, status_code=201, dependencies=WRITE
)
def save_map(
    package_id: UUID,
    response: Response,
    data: Annotated[bytes, Depends(read_gallery_upload)],
    service: AdminService,
    expected_id: UUID | None = None,
):
    response.headers.update(NO_STORE)
    with map_errors():
        return service.save_map(package_id, data, expected_id)


@admin_router.patch("/{image_id}", response_model=PackageMapAdmin, dependencies=WRITE)
def update_map(
    package_id: UUID,
    image_id: UUID,
    payload: PackageMapUpdate,
    response: Response,
    service: AdminService,
):
    response.headers.update(NO_STORE)
    with map_errors():
        return service.update_alt(package_id, image_id, payload)


@admin_router.delete("/{image_id}", status_code=204, dependencies=WRITE)
def remove_map(package_id: UUID, image_id: UUID, service: AdminService):
    with map_errors():
        service.remove_map(package_id, image_id)
    return Response(status_code=204, headers=NO_STORE)


@admin_router.get("/{image_id}/file", dependencies=READ, response_class=Response)
def read_file(package_id: UUID, image_id: UUID, service: AdminService):
    with map_errors():
        return image_response(service.get_file(package_id, image_id), NO_STORE)


@public_router.get("", response_model=PackageMapPublic | None)
def read_public(slug: Slug, response: Response, service: PublicService):
    response.headers.update(PUBLIC_NO_STORE)
    with map_errors():
        return service.read_public(slug)


@public_router.get("/{image_id}/file", response_class=Response)
def read_public_file(slug: Slug, image_id: UUID, service: PublicService):
    with map_errors():
        return image_response(
            service.get_file(service.published_package_id(slug), image_id),
            PUBLIC_NO_STORE,
        )
