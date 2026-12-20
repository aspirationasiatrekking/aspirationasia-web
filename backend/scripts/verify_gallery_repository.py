from uuid import uuid4

from sqlalchemy import text

from app.db.session import get_staff_session_factory
from app.models import PackageGalleryImage
from app.repositories.package_gallery import (
    InvalidGalleryOrderError,
    PackageGalleryRepository,
)


def check(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(f"FAIL: {message}")

    print(f"PASS: {message}")


def main() -> None:
    session = get_staff_session_factory()()

    try:
        role = session.execute(text("SELECT current_user")).scalar_one()

        check(
            role == "aspiration_staff",
            "Staff database role verified",
        )

        package_id = session.execute(
            text(
                """
                INSERT INTO app.packages (
                    title,
                    slug,
                    duration_value
                )
                VALUES (
                    'Temporary gallery repository test',
                    :slug,
                    10
                )
                RETURNING id
                """
            ),
            {"slug": f"gallery-repo-test-{uuid4().hex}"},
        ).scalar_one()

        repository = PackageGalleryRepository(session)

        check(
            repository.get_package_status(package_id) == "draft",
            "Temporary package created",
        )

        check(
            repository.lock_draft(package_id),
            "Draft package locked",
        )

        check(
            repository.list_images(package_id) == [],
            "Initial gallery is empty",
        )

        image_ids = [uuid4(), uuid4(), uuid4()]

        for position, image_id in enumerate(image_ids):
            repository.add_image(
                PackageGalleryImage(
                    id=image_id,
                    package_id=package_id,
                    position=position,
                    alt_text="Test image",
                    width=1920,
                    height=1080,
                    size_bytes=150000,
                )
            )

        images = repository.list_images(package_id)

        check(
            len(images) == 3,
            "Three images created",
        )

        check(
            [image.id for image in images] == image_ids,
            "Initial gallery order verified",
        )

        updated = repository.update_alt_text(
            package_id,
            image_ids[0],
            "Everest mountain view",
        )

        check(
            updated is not None and updated.alt_text == "Everest mountain view",
            "Alternative text updated",
        )

        new_order = list(reversed(image_ids))

        repository.reorder_images(
            package_id,
            new_order,
        )

        images = repository.list_images(package_id)

        check(
            [image.id for image in images] == new_order,
            "Gallery reordered successfully",
        )

        try:
            repository.reorder_images(
                package_id,
                [image_ids[0]],
            )

        except InvalidGalleryOrderError:
            print("PASS: Incomplete image order rejected")

        else:
            raise RuntimeError("FAIL: Incomplete image order accepted")

        check(
            repository.get_image(
                uuid4(),
                image_ids[0],
            )
            is None,
            "Image lookup scoped to package",
        )

        check(
            repository.remove_image(
                package_id,
                new_order[0],
            ),
            "Gallery image removed",
        )

        remaining_ids = new_order[1:]

        repository.reorder_images(
            package_id,
            remaining_ids,
        )

        remaining = repository.list_images(package_id)

        check(
            len(remaining) == 2,
            "Remaining images verified",
        )

        check(
            [image.position for image in remaining] == [0, 1],
            "Gallery positions compacted",
        )

    finally:
        session.rollback()
        session.close()

        print("PASS: Temporary changes rolled back")

    print("\nALL GALLERY REPOSITORY CHECKS PASSED")


if __name__ == "__main__":
    main()
