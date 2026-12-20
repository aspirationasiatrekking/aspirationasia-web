import logging
from collections import defaultdict
from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.models import Package, PackageItineraryDay, PackageItineraryImage
from app.repositories.package_itinerary import PackageItineraryRepository
from app.schemas.package_itinerary import (
    MAX_ITINERARY_IMAGES,
    ItineraryAdminList,
    ItineraryDayAdmin,
    ItineraryDayCreate,
    ItineraryDayReorder,
    ItineraryDayUpdate,
    ItineraryImageAdmin,
    ItineraryImageReorder,
    ItineraryImageUpdate,
)
from app.services.image_processing import process_image
from app.services.media_storage import (
    MediaKind,
    MediaLocation,
    MediaStorageError,
    S3MediaStorage,
)

logger = logging.getLogger(__name__)


class ItineraryNotFoundError(Exception):
    pass


class ItineraryConflictError(Exception):
    pass


def serialize_day(
    day: PackageItineraryDay,
    images: list[PackageItineraryImage],
) -> ItineraryDayAdmin:
    return ItineraryDayAdmin(
        id=day.id,
        package_id=day.package_id,
        day_number=day.day_number,
        title=day.title,
        description=day.description,
        metrics=day.metrics,
        accommodation=day.accommodation,
        meals=day.meals,
        created_at=day.created_at,
        updated_at=day.updated_at,
        images=[ItineraryImageAdmin.model_validate(image) for image in images],
    )


class PackageItineraryService:
    def __init__(self, db: Session, storage: S3MediaStorage):
        self.db = db
        self.storage = storage
        self.repository = PackageItineraryRepository(db)

    def _require_package(self, package_id: UUID) -> Package:
        package = self.repository.get_package(package_id)
        if package is None:
            raise ItineraryNotFoundError("Package not found.")
        return package

    def _lock_draft(self, package_id: UUID) -> Package:
        if self._require_package(package_id).status != "draft":
            raise ItineraryConflictError("Only draft itineraries can be edited.")
        package = self.repository.lock_draft(package_id)
        if package is None:
            raise ItineraryConflictError("Package is no longer editable.")
        return package

    def _require_day(self, package_id: UUID, day_id: UUID) -> PackageItineraryDay:
        day = self.repository.get_day(package_id, day_id)
        if day is None:
            raise ItineraryNotFoundError("Itinerary day not found.")
        return day

    @contextmanager
    def _mutation(self, package_id: UUID) -> Iterator[Package]:
        try:
            yield self._lock_draft(package_id)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

    @staticmethod
    def _location(package_id: UUID, image_id: UUID) -> MediaLocation:
        return MediaLocation(package_id, image_id, MediaKind.ITINERARY)

    def _cleanup(self, package_id: UUID, image_id: UUID) -> None:
        location = self._location(package_id, image_id)
        try:
            self.storage.delete(location)
        except MediaStorageError:
            logger.warning("Media cleanup required for object: %s", location.key)

    def list_itinerary(self, package_id: UUID) -> ItineraryAdminList:
        package = self._require_package(package_id)
        images = defaultdict(list)
        for image in self.repository.list_package_images(package_id):
            images[image.itinerary_day_id].append(image)
        return ItineraryAdminList(
            package_id=package_id,
            duration_value=package.duration_value,
            items=[
                serialize_day(day, images[day.id])
                for day in self.repository.list_days(package_id)
            ],
        )

    def create_day(
        self, package_id: UUID, payload: ItineraryDayCreate
    ) -> ItineraryDayAdmin:
        with self._mutation(package_id) as package:
            days = self.repository.list_days(package_id)
            if len(days) >= package.duration_value:
                raise ItineraryConflictError(
                    "Itinerary already covers the package duration."
                )
            # Repair gaps before assigning the next number.
            if any(day.day_number != index for index, day in enumerate(days, 1)):
                self.repository.reorder_days(package_id, [day.id for day in days])
            day = self.repository.add_day(
                package_id=package_id, day_number=len(days) + 1, payload=payload
            )
            return serialize_day(day, [])

    def update_day(
        self, package_id: UUID, day_id: UUID, payload: ItineraryDayUpdate
    ) -> ItineraryDayAdmin:
        with self._mutation(package_id):
            day = self.repository.update_day(
                package_id=package_id, day_id=day_id, payload=payload
            )
            if day is None:
                raise ItineraryNotFoundError("Itinerary day not found.")
            return serialize_day(day, self.repository.list_images(package_id, day_id))

    def reorder_days(
        self, package_id: UUID, payload: ItineraryDayReorder
    ) -> ItineraryAdminList:
        with self._mutation(package_id):
            try:
                self.repository.reorder_days(package_id, payload.day_ids)
            except ValueError as exc:
                raise ItineraryConflictError(
                    "Day order has changed. Refresh and try again."
                ) from exc
            return self.list_itinerary(package_id)

    def remove_day(self, package_id: UUID, day_id: UUID) -> None:
        with self._mutation(package_id):
            self._require_day(package_id, day_id)
            image_ids = self.repository.remove_day_images(package_id, day_id)
            self.repository.remove_day(package_id, day_id)
            remaining = self.repository.list_days(package_id)
            self.repository.reorder_days(package_id, [day.id for day in remaining])
        # Only delete objects after a confirmed database commit.
        for image_id in image_ids:
            self._cleanup(package_id, image_id)

    def upload_image(
        self, package_id: UUID, day_id: UUID, data: bytes
    ) -> ItineraryImageAdmin:
        location = self._location(package_id, uuid4())
        attempted = False
        try:
            if self._require_package(package_id).status != "draft":
                raise ItineraryConflictError("Only draft itineraries can be edited.")
            self._require_day(package_id, day_id)
            processed = process_image(data)
            self._lock_draft(package_id)
            self._require_day(package_id, day_id)
            images = self.repository.list_images(package_id, day_id)
            if len(images) >= MAX_ITINERARY_IMAGES:
                raise ItineraryConflictError("Maximum three images per day.")
            if any(image.position != index for index, image in enumerate(images)):
                self.repository.reorder_images(
                    package_id, day_id, [image.id for image in images]
                )
            image = self.repository.add_image(
                package_id=package_id,
                day_id=day_id,
                image_id=location.image_id,
                position=len(images),
                alt_text="",
                width=processed.width,
                height=processed.height,
                size_bytes=processed.size_bytes,
            )
            result = ItineraryImageAdmin.model_validate(image)
            attempted = True
            self.storage.upload(location, processed)
        except Exception:
            self.db.rollback()
            if attempted:
                self._cleanup(package_id, location.image_id)
            raise
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            logger.error("Uncertain itinerary commit for object: %s", location.key)
            raise
        return result

    def update_image(
        self,
        package_id: UUID,
        day_id: UUID,
        image_id: UUID,
        payload: ItineraryImageUpdate,
    ) -> ItineraryImageAdmin:
        with self._mutation(package_id):
            image = self.repository.update_image(
                package_id=package_id,
                day_id=day_id,
                image_id=image_id,
                alt_text=payload.alt_text,
            )
            if image is None:
                raise ItineraryNotFoundError("Itinerary image not found.")
            return ItineraryImageAdmin.model_validate(image)

    def reorder_images(
        self, package_id: UUID, day_id: UUID, payload: ItineraryImageReorder
    ) -> list[ItineraryImageAdmin]:
        with self._mutation(package_id):
            self._require_day(package_id, day_id)
            try:
                images = self.repository.reorder_images(
                    package_id, day_id, payload.image_ids
                )
            except ValueError as exc:
                raise ItineraryConflictError(
                    "Image order has changed. Refresh and try again."
                ) from exc
            return [ItineraryImageAdmin.model_validate(image) for image in images]

    def remove_image(self, package_id: UUID, day_id: UUID, image_id: UUID) -> None:
        with self._mutation(package_id):
            if not self.repository.remove_image(package_id, day_id, image_id):
                raise ItineraryNotFoundError("Itinerary image not found.")
            remaining = self.repository.list_images(package_id, day_id)
            self.repository.reorder_images(
                package_id, day_id, [image.id for image in remaining]
            )
        self._cleanup(package_id, image_id)

    def get_image_file(self, package_id: UUID, day_id: UUID, image_id: UUID) -> bytes:
        image = self.repository.get_image(package_id, day_id, image_id)
        if image is None:
            raise ItineraryNotFoundError("Itinerary image not found.")
        data = self.storage.download(self._location(package_id, image_id))
        if len(data) != image.size_bytes:
            raise MediaStorageError("Stored image does not match its metadata.")
        return data
