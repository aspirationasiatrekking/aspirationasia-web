from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import (
    Package,
    PackageItineraryDay,
    PackageItineraryImage,
)
from app.schemas.package_itinerary import (
    ItineraryDayCreate,
    ItineraryDayUpdate,
)


class PackageItineraryRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_package(
        self,
        package_id: UUID,
    ) -> Package | None:
        statement = select(Package).where(
            Package.id == package_id,
        )

        return self.db.scalars(statement).one_or_none()

    def lock_draft(
        self,
        package_id: UUID,
    ) -> Package | None:
        statement = (
            select(Package)
            .where(
                Package.id == package_id,
                Package.status == "draft",
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )

        return self.db.scalars(statement).one_or_none()

    # ==========================================
    # ITINERARY DAYS
    # ==========================================

    def list_days(
        self,
        package_id: UUID,
    ) -> list[PackageItineraryDay]:
        statement = (
            select(PackageItineraryDay)
            .where(
                PackageItineraryDay.package_id == package_id,
            )
            .order_by(
                PackageItineraryDay.day_number.asc(),
            )
        )

        return list(self.db.scalars(statement).all())

    def get_day(
        self,
        package_id: UUID,
        day_id: UUID,
    ) -> PackageItineraryDay | None:
        statement = select(PackageItineraryDay).where(
            PackageItineraryDay.id == day_id,
            PackageItineraryDay.package_id == package_id,
        )

        return self.db.scalars(statement).one_or_none()

    def add_day(
        self,
        *,
        package_id: UUID,
        day_number: int,
        payload: ItineraryDayCreate,
    ) -> PackageItineraryDay:
        day = PackageItineraryDay(
            package_id=package_id,
            day_number=day_number,
            title=payload.title,
            description=payload.description,
            metrics=[metric.model_dump() for metric in payload.metrics],
            accommodation=payload.accommodation,
            meals=payload.meals,
        )

        self.db.add(day)
        self.db.flush()

        return day

    def update_day(
        self,
        *,
        package_id: UUID,
        day_id: UUID,
        payload: ItineraryDayUpdate,
    ) -> PackageItineraryDay | None:
        day = self.get_day(package_id, day_id)

        if day is None:
            return None

        day.title = payload.title
        day.description = payload.description

        day.metrics = [metric.model_dump() for metric in payload.metrics]

        day.accommodation = payload.accommodation
        day.meals = payload.meals

        self.db.flush()

        return day

    def reorder_days(
        self,
        package_id: UUID,
        day_ids: list[UUID],
    ) -> list[PackageItineraryDay]:
        days = self.list_days(package_id)

        days_by_id = {day.id: day for day in days}

        if len(day_ids) != len(days) or set(day_ids) != set(days_by_id):
            raise ValueError("Every itinerary day must appear exactly once.")

        self.db.execute(
            text(
                """
                SET CONSTRAINTS
                    app.uq_package_itinerary_days_number
                DEFERRED
                """
            )
        )

        ordered_days = []

        for number, day_id in enumerate(
            day_ids,
            start=1,
        ):
            day = days_by_id[day_id]
            day.day_number = number

            ordered_days.append(day)

        self.db.flush()

        self.db.execute(
            text(
                """
                SET CONSTRAINTS
                    app.uq_package_itinerary_days_number
                IMMEDIATE
                """
            )
        )

        return ordered_days

    def remove_day(
        self,
        package_id: UUID,
        day_id: UUID,
    ) -> bool:
        day = self.get_day(package_id, day_id)

        if day is None:
            return False

        self.db.delete(day)
        self.db.flush()

        return True

    # ==========================================
    # ITINERARY IMAGES
    # ==========================================

    def list_package_images(
        self,
        package_id: UUID,
    ) -> list[PackageItineraryImage]:
        statement = (
            select(PackageItineraryImage)
            .join(
                PackageItineraryDay,
                PackageItineraryDay.id == PackageItineraryImage.itinerary_day_id,
            )
            .where(
                PackageItineraryDay.package_id == package_id,
            )
            .order_by(
                PackageItineraryDay.day_number.asc(),
                PackageItineraryImage.position.asc(),
            )
        )

        return list(self.db.scalars(statement).all())

    def list_images(
        self,
        package_id: UUID,
        day_id: UUID,
    ) -> list[PackageItineraryImage]:
        statement = (
            select(PackageItineraryImage)
            .join(
                PackageItineraryDay,
                PackageItineraryDay.id == PackageItineraryImage.itinerary_day_id,
            )
            .where(
                PackageItineraryDay.package_id == package_id,
                PackageItineraryDay.id == day_id,
            )
            .order_by(
                PackageItineraryImage.position.asc(),
            )
        )

        return list(self.db.scalars(statement).all())

    def get_image(
        self,
        package_id: UUID,
        day_id: UUID,
        image_id: UUID,
    ) -> PackageItineraryImage | None:
        statement = (
            select(PackageItineraryImage)
            .join(
                PackageItineraryDay,
                PackageItineraryDay.id == PackageItineraryImage.itinerary_day_id,
            )
            .where(
                PackageItineraryDay.package_id == package_id,
                PackageItineraryDay.id == day_id,
                PackageItineraryImage.id == image_id,
            )
        )

        return self.db.scalars(statement).one_or_none()

    def add_image(
        self,
        *,
        package_id: UUID,
        day_id: UUID,
        image_id: UUID,
        position: int,
        alt_text: str,
        width: int,
        height: int,
        size_bytes: int,
    ) -> PackageItineraryImage:
        if self.get_day(package_id, day_id) is None:
            raise ValueError("Itinerary day does not belong to the package.")

        image = PackageItineraryImage(
            id=image_id,
            itinerary_day_id=day_id,
            position=position,
            alt_text=alt_text,
            width=width,
            height=height,
            size_bytes=size_bytes,
        )

        self.db.add(image)
        self.db.flush()

        return image

    def update_image(
        self,
        *,
        package_id: UUID,
        day_id: UUID,
        image_id: UUID,
        alt_text: str,
    ) -> PackageItineraryImage | None:
        image = self.get_image(
            package_id,
            day_id,
            image_id,
        )

        if image is None:
            return None

        image.alt_text = alt_text

        self.db.flush()

        return image

    def reorder_images(
        self,
        package_id: UUID,
        day_id: UUID,
        image_ids: list[UUID],
    ) -> list[PackageItineraryImage]:
        images = self.list_images(
            package_id,
            day_id,
        )

        images_by_id = {image.id: image for image in images}

        if len(image_ids) != len(images) or set(image_ids) != set(images_by_id):
            raise ValueError("Every itinerary image must appear exactly once.")

        self.db.execute(
            text(
                """
                SET CONSTRAINTS
                    app.uq_package_itinerary_images_position
                DEFERRED
                """
            )
        )

        ordered_images = []

        for position, image_id in enumerate(image_ids):
            image = images_by_id[image_id]

            image.position = position

            ordered_images.append(image)

        self.db.flush()

        self.db.execute(
            text(
                """
                SET CONSTRAINTS
                    app.uq_package_itinerary_images_position
                IMMEDIATE
                """
            )
        )

        return ordered_images

    def remove_image(
        self,
        package_id: UUID,
        day_id: UUID,
        image_id: UUID,
    ) -> bool:
        image = self.get_image(
            package_id,
            day_id,
            image_id,
        )

        if image is None:
            return False

        self.db.delete(image)
        self.db.flush()

        return True

    def remove_day_images(
        self,
        package_id: UUID,
        day_id: UUID,
    ) -> list[UUID]:
        images = self.list_images(
            package_id,
            day_id,
        )

        image_ids = [image.id for image in images]

        for image in images:
            self.db.delete(image)

        self.db.flush()

        return image_ids
