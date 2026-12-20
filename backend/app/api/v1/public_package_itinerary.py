from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.api.v1.public_package_gallery import NO_STORE, Slug
from app.db.session import get_db
from app.repositories.package import PackageRepository
from app.schemas.public_itinerary import PublicItinerary, PublicItineraryDay
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
    get_media_storage,
)
from app.services.package_itinerary import (
    ItineraryNotFoundError,
    PackageItineraryService,
)

router = APIRouter(prefix="/api/v1/packages", tags=["Public Package Itinerary"])
Database = Annotated[Session, Depends(get_db)]
Storage = Annotated[S3MediaStorage, Depends(get_media_storage)]


def published_id(db: Session, slug: str) -> UUID:
    package = PackageRepository(db).get_published_by_slug(slug)
    if package is None:
        raise HTTPException(404, "Package not found.", headers=NO_STORE)
    return package.id


@router.get("/{slug}/itinerary", response_model=PublicItinerary)
def get_itinerary(slug: Slug, response: Response, db: Database, storage: Storage):
    response.headers.update(NO_STORE)
    package_id = published_id(db, slug)
    try:
        itinerary = PackageItineraryService(db, storage).list_itinerary(package_id)
    except ItineraryNotFoundError as exc:
        raise HTTPException(404, "Package not found.", headers=NO_STORE) from exc
    return PublicItinerary(
        items=[PublicItineraryDay.model_validate(day) for day in itinerary.items]
    )


@router.get(
    "/{slug}/itinerary/{day_id}/images/{image_id}/file", response_class=Response
)
def get_image(slug: Slug, day_id: UUID, image_id: UUID, db: Database, storage: Storage):
    package_id = published_id(db, slug)
    try:
        data = PackageItineraryService(db, storage).get_image_file(
            package_id, day_id, image_id
        )
    except ItineraryNotFoundError as exc:
        raise HTTPException(404, "Image not found.", headers=NO_STORE) from exc
    except MediaStorageError as exc:
        raise HTTPException(
            503, "Image temporarily unavailable.", headers=NO_STORE
        ) from exc
    return Response(
        data,
        media_type="image/webp",
        headers={
            **NO_STORE,
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )
