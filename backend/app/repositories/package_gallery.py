from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import Package, PackageGalleryImage


class InvalidGalleryOrderError(Exception):
    pass


class PackageGalleryRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_package_status(
        self,
        package_id: UUID,
    ) -> str | None:
        statement = select(Package.status).where(
            Package.id == package_id,
        )

        return self.db.execute(statement).scalar_one_or_none()

    def lock_draft(
        self,
        package_id: UUID,
    ) -> bool:
        statement = (
            select(Package.id)
            .where(
                Package.id == package_id,
                Package.status == "draft",
            )
            .with_for_update()
        )

        result = self.db.execute(statement).scalar_one_or_none()

        return result is not None

    def list_images(
        self,
        package_id: UUID,
    ) -> list[PackageGalleryImage]:
        statement = (
            select(PackageGalleryImage)
            .where(PackageGalleryImage.package_id == package_id)
            .order_by(
                PackageGalleryImage.position.asc(),
            )
        )

        return list(self.db.scalars(statement).all())

    def get_image(
        self,
        package_id: UUID,
        image_id: UUID,
    ) -> PackageGalleryImage | None:
        statement = select(PackageGalleryImage).where(
            PackageGalleryImage.package_id == package_id,
            PackageGalleryImage.id == image_id,
        )

        return self.db.execute(statement).scalar_one_or_none()

    def add_image(
        self,
        image: PackageGalleryImage,
    ) -> PackageGalleryImage:
        self.db.add(image)

        self.db.flush()

        return image

    def update_alt_text(
        self,
        package_id: UUID,
        image_id: UUID,
        alt_text: str,
    ) -> PackageGalleryImage | None:
        image = self.get_image(
            package_id,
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
        image_ids: list[UUID],
    ) -> list[PackageGalleryImage]:
        current_images = self.list_images(package_id)

        images_by_id = {image.id: image for image in current_images}

        if len(image_ids) != len(current_images) or set(image_ids) != set(images_by_id):
            raise InvalidGalleryOrderError(
                "Gallery order must contain every image exactly once."
            )

        self.db.execute(
            text(
                """
                SET CONSTRAINTS
                app.uq_package_gallery_images_position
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
                app.uq_package_gallery_images_position
                IMMEDIATE
                """
            )
        )

        return ordered_images

    def remove_image(
        self,
        package_id: UUID,
        image_id: UUID,
    ) -> bool:
        image = self.get_image(
            package_id,
            image_id,
        )

        if image is None:
            return False

        self.db.delete(image)

        self.db.flush()

        return True
