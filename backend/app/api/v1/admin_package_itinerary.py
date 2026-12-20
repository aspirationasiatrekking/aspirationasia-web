from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.api.v1.admin_package_gallery import (
    NO_STORE,
    read_gallery_upload,
    require_gallery_read,
    require_gallery_write,
)
from app.db.session import get_staff_db
from app.schemas.package_itinerary import (
    ItineraryAdminList,
    ItineraryDayAdmin,
    ItineraryDayCreate,
    ItineraryDayReorder,
    ItineraryDayUpdate,
    ItineraryImageAdmin,
    ItineraryImageReorder,
    ItineraryImageUpdate,
)
from app.services.image_processing import ImageProcessingError
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
    get_media_storage,
)
from app.services.package_itinerary import (
    ItineraryConflictError,
    ItineraryNotFoundError,
    PackageItineraryService,
)

router = APIRouter(
    prefix="/api/v1/admin/packages/{package_id}/itinerary",
    tags=["Admin Package Itinerary"],
)
READ = [Depends(require_gallery_read)]
WRITE = [Depends(require_gallery_write)]


def get_itinerary_service(
    db: Annotated[Session, Depends(get_staff_db)],
    storage: Annotated[S3MediaStorage, Depends(get_media_storage)],
) -> PackageItineraryService:
    return PackageItineraryService(db, storage)


Service = Annotated[PackageItineraryService, Depends(get_itinerary_service)]


@contextmanager
def itinerary_errors() -> Iterator[None]:
    try:
        yield
    except ItineraryNotFoundError as exc:
        raise HTTPException(404, str(exc), headers=NO_STORE) from exc
    except ItineraryConflictError as exc:
        raise HTTPException(409, str(exc), headers=NO_STORE) from exc
    except ImageProcessingError as exc:
        raise HTTPException(422, str(exc), headers=NO_STORE) from exc
    except MediaStorageError as exc:
        raise HTTPException(
            503, "Image storage is temporarily unavailable.", headers=NO_STORE
        ) from exc


@router.get("", response_model=ItineraryAdminList, dependencies=READ)
def list_itinerary(package_id: UUID, response: Response, service: Service):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.list_itinerary(package_id)


@router.post("", response_model=ItineraryDayAdmin, status_code=201, dependencies=WRITE)
def create_day(
    package_id: UUID, payload: ItineraryDayCreate, response: Response, service: Service
):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.create_day(package_id, payload)


@router.put("/order", response_model=ItineraryAdminList, dependencies=WRITE)
def reorder_days(
    package_id: UUID, payload: ItineraryDayReorder, response: Response, service: Service
):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.reorder_days(package_id, payload)


@router.put("/{day_id}", response_model=ItineraryDayAdmin, dependencies=WRITE)
def update_day(
    package_id: UUID,
    day_id: UUID,
    payload: ItineraryDayUpdate,
    response: Response,
    service: Service,
):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.update_day(package_id, day_id, payload)


@router.delete("/{day_id}", status_code=204, dependencies=WRITE)
def remove_day(package_id: UUID, day_id: UUID, service: Service):
    with itinerary_errors():
        service.remove_day(package_id, day_id)
    return Response(status_code=204, headers=NO_STORE)


@router.post(
    "/{day_id}/images",
    response_model=ItineraryImageAdmin,
    status_code=201,
    dependencies=WRITE,
)
def upload_image(
    package_id: UUID,
    day_id: UUID,
    response: Response,
    data: Annotated[bytes, Depends(read_gallery_upload)],
    service: Service,
):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.upload_image(package_id, day_id, data)


@router.put(
    "/{day_id}/images/order",
    response_model=list[ItineraryImageAdmin],
    dependencies=WRITE,
)
def reorder_images(
    package_id: UUID,
    day_id: UUID,
    payload: ItineraryImageReorder,
    response: Response,
    service: Service,
):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.reorder_images(package_id, day_id, payload)


@router.patch(
    "/{day_id}/images/{image_id}",
    response_model=ItineraryImageAdmin,
    dependencies=WRITE,
)
def update_image(
    package_id: UUID,
    day_id: UUID,
    image_id: UUID,
    payload: ItineraryImageUpdate,
    response: Response,
    service: Service,
):
    response.headers.update(NO_STORE)
    with itinerary_errors():
        return service.update_image(package_id, day_id, image_id, payload)


@router.delete("/{day_id}/images/{image_id}", status_code=204, dependencies=WRITE)
def remove_image(package_id: UUID, day_id: UUID, image_id: UUID, service: Service):
    with itinerary_errors():
        service.remove_image(package_id, day_id, image_id)
    return Response(status_code=204, headers=NO_STORE)


@router.get(
    "/{day_id}/images/{image_id}/file", dependencies=READ, response_class=Response
)
def image_file(package_id: UUID, day_id: UUID, image_id: UUID, service: Service):
    with itinerary_errors():
        data = service.get_image_file(package_id, day_id, image_id)
    return Response(
        data,
        media_type="image/webp",
        headers={
            **NO_STORE,
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )
