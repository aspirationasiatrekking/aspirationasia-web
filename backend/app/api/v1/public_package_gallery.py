from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Path,
    Response,
)
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.public_gallery import GalleryPublicList
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
    get_media_storage,
)
from app.services.public_gallery import (
    PublicGalleryNotFoundError,
    PublicGalleryService,
)

router = APIRouter(
    prefix="/api/v1/packages",
    tags=["Public Package Gallery"],
)

NO_STORE = {
    "Cache-Control": "no-store",
}

Slug = Annotated[
    str,
    Path(
        min_length=1,
        max_length=200,
        pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$",
    ),
]


def get_public_gallery_service(
    db: Annotated[
        Session,
        Depends(get_db),
    ],
    storage: Annotated[
        S3MediaStorage,
        Depends(get_media_storage),
    ],
) -> PublicGalleryService:
    return PublicGalleryService(
        db,
        storage,
    )


GalleryServiceDependency = Annotated[
    PublicGalleryService,
    Depends(get_public_gallery_service),
]


@router.get(
    "/{slug}/gallery",
    response_model=GalleryPublicList,
)
def get_public_gallery(
    slug: Slug,
    response: Response,
    service: GalleryServiceDependency,
) -> GalleryPublicList:
    response.headers.update(NO_STORE)

    try:
        return service.get_gallery(slug)

    except PublicGalleryNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
            headers=NO_STORE,
        ) from exc


@router.get(
    "/{slug}/gallery/{image_id}/file",
    response_class=Response,
)
def get_public_gallery_image(
    slug: Slug,
    image_id: UUID,
    service: GalleryServiceDependency,
) -> Response:
    try:
        data = service.get_image_file(
            slug,
            image_id,
        )

    except PublicGalleryNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
            headers=NO_STORE,
        ) from exc

    except MediaStorageError as exc:
        raise HTTPException(
            status_code=503,
            detail="Image temporarily unavailable.",
            headers=NO_STORE,
        ) from exc

    return Response(
        content=data,
        media_type="image/webp",
        headers={
            **NO_STORE,
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "inline",
        },
    )
