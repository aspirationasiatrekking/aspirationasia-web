from uuid import UUID

from sqlalchemy.orm import Session

from app.models import Package
from app.repositories.package import PackageRepository
from app.repositories.package_gallery import (
    PackageGalleryRepository,
)
from app.schemas.public_gallery import (
    GalleryImagePublic,
    GalleryPublicList,
)
from app.services.media_storage import (
    MediaLocation,
    MediaStorageError,
    S3MediaStorage,
)


class PublicGalleryNotFoundError(Exception):
    pass


class PublicGalleryService:
    def __init__(
        self,
        db: Session,
        storage: S3MediaStorage,
    ):
        self.package_repository = PackageRepository(db)

        self.gallery_repository = PackageGalleryRepository(db)

        self.storage = storage

    def _get_published_package(
        self,
        slug: str,
    ) -> Package:
        package = self.package_repository.get_published_by_slug(slug)

        if package is None:
            raise PublicGalleryNotFoundError("Package not found.")

        return package

    def get_gallery(
        self,
        slug: str,
    ) -> GalleryPublicList:
        package = self._get_published_package(slug)

        images = self.gallery_repository.list_images(package.id)

        return GalleryPublicList(
            items=[GalleryImagePublic.model_validate(image) for image in images]
        )

    def get_image_file(
        self,
        slug: str,
        image_id: UUID,
    ) -> bytes:
        package = self._get_published_package(slug)

        image = self.gallery_repository.get_image(
            package.id,
            image_id,
        )

        if image is None:
            raise PublicGalleryNotFoundError("Gallery image not found.")

        location = MediaLocation(
            package_id=package.id,
            image_id=image.id,
        )

        data = self.storage.download(location)

        if len(data) != image.size_bytes:
            raise MediaStorageError("Stored image metadata mismatch.")

        return data
