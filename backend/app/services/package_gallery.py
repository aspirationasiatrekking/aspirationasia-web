import logging
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.models import PackageGalleryImage
from app.repositories.package_gallery import (
    PackageGalleryRepository,
)
from app.schemas.package_gallery import (
    MAX_GALLERY_IMAGES,
    GalleryImageAdmin,
    GalleryImageList,
    GalleryImageUpdate,
    GalleryReorder,
)
from app.services.image_processing import process_image
from app.services.media_storage import (
    MediaLocation,
    MediaStorageError,
    S3MediaStorage,
)

logger = logging.getLogger(__name__)


class GalleryPackageNotFoundError(Exception):
    pass


class GalleryImageNotFoundError(Exception):
    pass


class GalleryReadOnlyError(Exception):
    pass


class GalleryLimitError(Exception):
    pass


class PackageGalleryService:
    def __init__(
        self,
        db: Session,
        storage: S3MediaStorage,
    ):
        self.db = db
        self.storage = storage
        self.repository = PackageGalleryRepository(db)

    def _require_package(
        self,
        package_id: UUID,
    ) -> str:
        status = self.repository.get_package_status(package_id)

        if status is None:
            raise GalleryPackageNotFoundError("Package not found.")

        return status

    def _require_draft(
        self,
        package_id: UUID,
    ) -> None:
        status = self._require_package(package_id)

        if status != "draft":
            raise GalleryReadOnlyError("Only draft package galleries can be modified.")

    def _lock_draft(
        self,
        package_id: UUID,
    ) -> None:
        self._require_draft(package_id)

        if not self.repository.lock_draft(package_id):
            raise GalleryReadOnlyError("Package is no longer editable.")

    def _delete_best_effort(
        self,
        location: MediaLocation,
    ) -> None:
        try:
            self.storage.delete(location)

        except MediaStorageError:
            logger.warning(
                "Media cleanup required for object: %s",
                location.key,
            )

    def list_gallery(
        self,
        package_id: UUID,
    ) -> GalleryImageList:
        self._require_package(package_id)

        images = self.repository.list_images(package_id)

        return GalleryImageList(
            items=[GalleryImageAdmin.model_validate(image) for image in images]
        )

    def upload_image(
        self,
        package_id: UUID,
        data: bytes,
        payload: GalleryImageUpdate,
    ) -> GalleryImageAdmin:
        location = MediaLocation(
            package_id=package_id,
            image_id=uuid4(),
        )

        upload_attempted = False

        try:
            self._require_draft(package_id)

            processed = process_image(data)

            self._lock_draft(package_id)

            images = self.repository.list_images(package_id)

            if len(images) >= MAX_GALLERY_IMAGES:
                raise GalleryLimitError("Maximum gallery image count reached.")

            position = (
                max(
                    (image.position for image in images),
                    default=-1,
                )
                + 1
            )

            image = PackageGalleryImage(
                id=location.image_id,
                package_id=package_id,
                position=position,
                alt_text=payload.alt_text,
                width=processed.width,
                height=processed.height,
                size_bytes=processed.size_bytes,
            )

            image = self.repository.add_image(image)

            result = GalleryImageAdmin.model_validate(image)

            upload_attempted = True

            self.storage.upload(
                location,
                processed,
            )

        except Exception:
            self.db.rollback()

            if upload_attempted:
                self._delete_best_effort(location)

            raise

        try:
            self.db.commit()

        except Exception:
            self.db.rollback()

            # A failed commit response does not always prove
            # that the database transaction was not committed.
            # Preserve the object for later reconciliation.
            logger.error(
                "Uncertain gallery commit for object: %s",
                location.key,
            )

            raise

        return result

    def update_image(
        self,
        package_id: UUID,
        image_id: UUID,
        payload: GalleryImageUpdate,
    ) -> GalleryImageAdmin:
        try:
            self._lock_draft(package_id)

            image = self.repository.update_alt_text(
                package_id,
                image_id,
                payload.alt_text,
            )

            if image is None:
                raise GalleryImageNotFoundError("Gallery image not found.")

            result = GalleryImageAdmin.model_validate(image)

            self.db.commit()

        except Exception:
            self.db.rollback()
            raise

        return result

    def reorder_gallery(
        self,
        package_id: UUID,
        payload: GalleryReorder,
    ) -> GalleryImageList:
        try:
            self._lock_draft(package_id)

            images = self.repository.reorder_images(
                package_id,
                payload.image_ids,
            )

            result = GalleryImageList(
                items=[GalleryImageAdmin.model_validate(image) for image in images]
            )

            self.db.commit()

        except Exception:
            self.db.rollback()
            raise

        return result

    def remove_image(
        self,
        package_id: UUID,
        image_id: UUID,
    ) -> None:
        location = MediaLocation(
            package_id=package_id,
            image_id=image_id,
        )

        try:
            self._lock_draft(package_id)

            removed = self.repository.remove_image(
                package_id,
                image_id,
            )

            if not removed:
                raise GalleryImageNotFoundError("Gallery image not found.")

            remaining = self.repository.list_images(package_id)

            self.repository.reorder_images(
                package_id,
                [image.id for image in remaining],
            )

            self.db.commit()

        except Exception:
            self.db.rollback()
            raise

        # The database no longer references the image.
        self._delete_best_effort(location)

    def get_image_file(
        self,
        package_id: UUID,
        image_id: UUID,
    ) -> bytes:
        image = self.repository.get_image(
            package_id,
            image_id,
        )

        if image is None:
            raise GalleryImageNotFoundError("Gallery image not found.")

        location = MediaLocation(
            package_id=package_id,
            image_id=image_id,
        )

        data = self.storage.download(location)

        if len(data) != image.size_bytes:
            raise MediaStorageError("Stored image does not match its metadata.")

        return data
