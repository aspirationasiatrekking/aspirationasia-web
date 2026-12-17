from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.repositories.package import PackageRepository
from app.schemas.package import PackagePublic, PackagePublicDetail
from app.services.package import PackageService

router = APIRouter(
    prefix="/packages",
    tags=["Packages"],
)


def get_package_service(
    db: Annotated[Session, Depends(get_db)],
) -> PackageService:
    repository = PackageRepository(db)
    return PackageService(repository)


@router.get(
    "",
    response_model=list[PackagePublic],
)
def list_packages(
    service: Annotated[
        PackageService,
        Depends(get_package_service),
    ],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[PackagePublic]:
    return service.list_published(
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{slug}",
    response_model=PackagePublic,
)
def get_package(
    slug: Annotated[
        str,
        Path(
            min_length=1,
            max_length=200,
            pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$",
        ),
    ],
    service: Annotated[
        PackageService,
        Depends(get_package_service),
    ],
) -> PackagePublic:
    package = service.get_published_by_slug(slug)

    if package is None:
        raise HTTPException(
            status_code=404,
            detail="Package not found.",
        )

    return package


@router.get(
    "/{slug}/detail",
    response_model=PackagePublicDetail,
)
def get_package_detail(
    slug: Annotated[
        str,
        Path(
            min_length=1,
            max_length=200,
            pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$",
        ),
    ],
    service: Annotated[
        PackageService,
        Depends(get_package_service),
    ],
) -> PackagePublicDetail:
    package = service.get_published_detail_by_slug(slug)

    if package is None:
        raise HTTPException(
            status_code=404,
            detail="Package not found.",
        )

    return package
