import asyncio
from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager
from threading import BoundedSemaphore
from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
)
from sqlalchemy.orm import Session
from starlette.requests import ClientDisconnect

from app.db.session import get_staff_db
from app.repositories.package_gallery import (
    InvalidGalleryOrderError,
)
from app.schemas.package_gallery import (
    GalleryImageAdmin,
    GalleryImageList,
    GalleryImageUpdate,
    GalleryReorder,
)
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal
from app.services.image_processing import (
    MAX_UPLOAD_BYTES,
    ImageProcessingError,
)
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
    get_media_storage,
)
from app.services.package_gallery import (
    GalleryImageNotFoundError,
    GalleryLimitError,
    GalleryPackageNotFoundError,
    GalleryReadOnlyError,
    PackageGalleryService,
)

router = APIRouter(
    prefix="/api/v1/admin/packages/{package_id}/gallery",
    tags=["Admin Package Gallery"],
)

NO_STORE = {
    "Cache-Control": "private, no-store",
}

ALLOWED_UPLOAD_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/octet-stream",
}

UPLOAD_TIMEOUT_SECONDS = 60

upload_slots = BoundedSemaphore(2)


def require_gallery_read(
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
) -> None:
    if "packages.read" not in staff.permissions:
        raise HTTPException(
            status_code=403,
            detail="Package read permission required.",
            headers=NO_STORE,
        )


def require_gallery_write(
    staff: Annotated[
        StaffPrincipal,
        Depends(get_current_staff),
    ],
) -> None:
    required = {
        "packages.read",
        "packages.update",
    }

    if not required.issubset(staff.permissions):
        raise HTTPException(
            status_code=403,
            detail="Package update permission required.",
            headers=NO_STORE,
        )


def get_gallery_service(
    db: Annotated[
        Session,
        Depends(get_staff_db),
    ],
    storage: Annotated[
        S3MediaStorage,
        Depends(get_media_storage),
    ],
) -> PackageGalleryService:
    return PackageGalleryService(
        db,
        storage,
    )


GalleryServiceDependency = Annotated[
    PackageGalleryService,
    Depends(get_gallery_service),
]


@contextmanager
def gallery_errors() -> Iterator[None]:
    try:
        yield

    except (
        GalleryPackageNotFoundError,
        GalleryImageNotFoundError,
    ) as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
            headers=NO_STORE,
        ) from exc

    except (
        GalleryReadOnlyError,
        GalleryLimitError,
        InvalidGalleryOrderError,
    ) as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc),
            headers=NO_STORE,
        ) from exc

    except ImageProcessingError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
            headers=NO_STORE,
        ) from exc

    except MediaStorageError as exc:
        raise HTTPException(
            status_code=503,
            detail="Image storage is temporarily unavailable.",
            headers=NO_STORE,
        ) from exc


async def read_gallery_upload(
    request: Request,
) -> AsyncIterator[bytes]:
    content_type = (
        request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    )

    if content_type not in ALLOWED_UPLOAD_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Unsupported image content type.",
            headers=NO_STORE,
        )

    encoding = request.headers.get("content-encoding", "identity").lower()

    if encoding != "identity":
        raise HTTPException(
            status_code=415,
            detail="Encoded request bodies are not supported.",
            headers=NO_STORE,
        )

    content_length = request.headers.get("content-length")

    if content_length is not None:
        if (
            not content_length.isascii()
            or not content_length.isdecimal()
            or len(content_length) > 20
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid content length.",
                headers=NO_STORE,
            )

        if int(content_length) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Image exceeds maximum upload size.",
                headers=NO_STORE,
            )

    if not upload_slots.acquire(blocking=False):
        raise HTTPException(
            status_code=503,
            detail="Image processor is busy. Try again shortly.",
            headers={
                **NO_STORE,
                "Retry-After": "3",
            },
        )

    try:
        data = bytearray()

        try:
            async with asyncio.timeout(UPLOAD_TIMEOUT_SECONDS):
                async for chunk in request.stream():
                    if len(data) + len(chunk) > MAX_UPLOAD_BYTES:
                        raise HTTPException(
                            status_code=413,
                            detail="Image exceeds maximum upload size.",
                            headers=NO_STORE,
                        )

                    data.extend(chunk)

        except TimeoutError as exc:
            raise HTTPException(
                status_code=408,
                detail="Image upload timed out.",
                headers=NO_STORE,
            ) from exc

        except ClientDisconnect as exc:
            raise HTTPException(
                status_code=400,
                detail="Image upload interrupted.",
                headers=NO_STORE,
            ) from exc

        if not data:
            raise HTTPException(
                status_code=422,
                detail="Image file is empty.",
                headers=NO_STORE,
            )

        yield bytes(data)

    finally:
        upload_slots.release()


@router.get(
    "",
    response_model=GalleryImageList,
    dependencies=[Depends(require_gallery_read)],
)
def list_gallery(
    package_id: UUID,
    response: Response,
    service: GalleryServiceDependency,
) -> GalleryImageList:
    response.headers.update(NO_STORE)

    with gallery_errors():
        return service.list_gallery(package_id)


@router.post(
    "",
    response_model=GalleryImageAdmin,
    status_code=201,
    dependencies=[Depends(require_gallery_write)],
)
def upload_gallery_image(
    package_id: UUID,
    response: Response,
    data: Annotated[
        bytes,
        Depends(read_gallery_upload),
    ],
    service: GalleryServiceDependency,
) -> GalleryImageAdmin:
    response.headers.update(NO_STORE)

    with gallery_errors():
        return service.upload_image(
            package_id,
            data,
            GalleryImageUpdate(alt_text=""),
        )


@router.put(
    "/order",
    response_model=GalleryImageList,
    dependencies=[Depends(require_gallery_write)],
)
def reorder_gallery(
    package_id: UUID,
    payload: GalleryReorder,
    response: Response,
    service: GalleryServiceDependency,
) -> GalleryImageList:
    response.headers.update(NO_STORE)

    with gallery_errors():
        return service.reorder_gallery(
            package_id,
            payload,
        )


@router.patch(
    "/{image_id}",
    response_model=GalleryImageAdmin,
    dependencies=[Depends(require_gallery_write)],
)
def update_gallery_image(
    package_id: UUID,
    image_id: UUID,
    payload: GalleryImageUpdate,
    response: Response,
    service: GalleryServiceDependency,
) -> GalleryImageAdmin:
    response.headers.update(NO_STORE)

    with gallery_errors():
        return service.update_image(
            package_id,
            image_id,
            payload,
        )


@router.delete(
    "/{image_id}",
    status_code=204,
    dependencies=[Depends(require_gallery_write)],
)
def delete_gallery_image(
    package_id: UUID,
    image_id: UUID,
    service: GalleryServiceDependency,
) -> Response:
    with gallery_errors():
        service.remove_image(
            package_id,
            image_id,
        )

    return Response(
        status_code=204,
        headers=NO_STORE,
    )


@router.get(
    "/{image_id}/file",
    dependencies=[Depends(require_gallery_read)],
    response_class=Response,
)
def get_gallery_image_file(
    package_id: UUID,
    image_id: UUID,
    service: GalleryServiceDependency,
) -> Response:
    with gallery_errors():
        data = service.get_image_file(
            package_id,
            image_id,
        )

    return Response(
        content=data,
        media_type="image/webp",
        headers={
            **NO_STORE,
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )
