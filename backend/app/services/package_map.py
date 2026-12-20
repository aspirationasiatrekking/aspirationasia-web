import logging
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Package, PackageMap
from app.schemas.package_map import PackageMapAdmin, PackageMapPublic, PackageMapUpdate
from app.services.image_processing import process_image
from app.services.media_storage import (
    MediaKind,
    MediaLocation,
    MediaStorageError,
    S3MediaStorage,
)

logger = logging.getLogger(__name__)


class MapNotFoundError(Exception):
    pass


class MapConflictError(Exception):
    pass


class PackageMapService:
    def __init__(self, db: Session, storage: S3MediaStorage):
        self.db = db
        self.storage = storage

    def _package(self, package_id: UUID) -> Package:
        package = self.db.get(Package, package_id)
        if package is None:
            raise MapNotFoundError("Package not found.")
        return package

    def _lock_draft(self, package_id: UUID) -> None:
        package = self.db.scalars(
            select(Package)
            .where(
                Package.id == package_id,
                Package.status == "draft",
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        ).one_or_none()
        if package is None:
            self._package(package_id)
            raise MapConflictError("Only draft packages can be edited.")

    def _get_map(self, package_id: UUID) -> PackageMap | None:
        return self.db.scalars(
            select(PackageMap)
            .where(PackageMap.package_id == package_id)
            .execution_options(populate_existing=True)
        ).one_or_none()

    def _require_map(self, package_id: UUID, image_id: UUID) -> PackageMap:
        image = self._get_map(package_id)
        if image is None or image.id != image_id:
            raise MapNotFoundError("Trip map not found.")
        return image

    def published_package_id(self, slug: str) -> UUID:
        package_id = self.db.scalars(
            select(Package.id).where(
                Package.slug == slug, Package.status == "published"
            )
        ).one_or_none()
        if package_id is None:
            raise MapNotFoundError("Package not found.")
        return package_id

    @staticmethod
    def _location(package_id: UUID, image_id: UUID) -> MediaLocation:
        return MediaLocation(package_id, image_id, MediaKind.MAP)

    def _cleanup(self, location: MediaLocation) -> None:
        try:
            self.storage.delete(location)
        except MediaStorageError:
            logger.warning("Media cleanup required for object: %s", location.key)

    def read_admin(self, package_id: UUID) -> PackageMapAdmin | None:
        self._package(package_id)
        image = self._get_map(package_id)
        return PackageMapAdmin.model_validate(image) if image is not None else None

    def read_public(self, slug: str) -> PackageMapPublic | None:
        image = self._get_map(self.published_package_id(slug))
        return PackageMapPublic.model_validate(image) if image is not None else None

    def save_map(
        self,
        package_id: UUID,
        data: bytes,
        expected_id: UUID | None,
    ) -> PackageMapAdmin:
        location = self._location(package_id, uuid4())
        attempted = False
        previous_location = None
        try:
            if self._package(package_id).status != "draft":
                raise MapConflictError("Only draft packages can be edited.")
            processed = process_image(data)
            self._lock_draft(package_id)
            previous = self._get_map(package_id)
            current_id = previous.id if previous is not None else None
            if current_id != expected_id:
                raise MapConflictError(
                    "Trip map changed elsewhere. Refresh and try again."
                )
            if previous is not None:
                previous_location = self._location(package_id, previous.id)
                self.db.delete(previous)
                self.db.flush()

            image = PackageMap(
                id=location.image_id,
                package_id=package_id,
                alt_text="",
                width=processed.width,
                height=processed.height,
                size_bytes=processed.size_bytes,
            )
            self.db.add(image)
            self.db.flush()
            self.db.refresh(image)
            result = PackageMapAdmin.model_validate(image)
            attempted = True
            self.storage.upload(location, processed)
        except Exception:
            self.db.rollback()
            if attempted:
                self._cleanup(location)
            raise

        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            logger.error("Uncertain map commit for object: %s", location.key)
            # Keep both objects until database state can be reconciled.
            raise
        if previous_location is not None:
            self._cleanup(previous_location)
        return result

    def update_alt(
        self,
        package_id: UUID,
        image_id: UUID,
        payload: PackageMapUpdate,
    ) -> PackageMapAdmin:
        try:
            self._lock_draft(package_id)
            image = self._require_map(package_id, image_id)
            image.alt_text = payload.alt_text
            self.db.flush()
            self.db.refresh(image)
            result = PackageMapAdmin.model_validate(image)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        return result

    def remove_map(self, package_id: UUID, image_id: UUID) -> None:
        try:
            self._lock_draft(package_id)
            image = self._require_map(package_id, image_id)
            self.db.delete(image)
            self.db.flush()
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self._cleanup(self._location(package_id, image_id))

    def get_file(self, package_id: UUID, image_id: UUID) -> bytes:
        image = self._require_map(package_id, image_id)
        data = self.storage.download(self._location(package_id, image_id))
        if len(data) != image.size_bytes:
            raise MediaStorageError("Stored image does not match its metadata.")
        return data
