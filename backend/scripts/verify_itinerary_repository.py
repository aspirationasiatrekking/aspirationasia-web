from uuid import uuid4

from sqlalchemy import text

from app.db.session import get_staff_session_factory
from app.repositories.package_itinerary import (
    PackageItineraryRepository,
)
from app.schemas.package_itinerary import (
    ItineraryDayCreate,
    ItineraryDayUpdate,
)


def check(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(f"FAIL: {message}")

    print(f"PASS: {message}")


def create_package(db):
    return db.execute(
        text(
            """
            INSERT INTO app.packages (
                title,
                slug,
                duration_value
            )
            VALUES (
                'Temporary itinerary repository test',
                :slug,
                3
            )
            RETURNING id
            """
        ),
        {
            "slug": f"itinerary-repo-test-{uuid4().hex}",
        },
    ).scalar_one()


def main() -> None:
    db = get_staff_session_factory()()

    try:
        role = db.execute(text("SELECT current_user")).scalar_one()

        check(
            role == "aspiration_staff",
            "Staff database role verified",
        )

        repository = PackageItineraryRepository(db)

        package_id = create_package(db)
        other_package_id = create_package(db)

        check(True, "Temporary packages created")

        package = repository.lock_draft(package_id)

        check(
            package is not None and package.duration_value == 3,
            "Draft package locked",
        )

        check(
            repository.list_days(package_id) == [],
            "Initial itinerary is empty",
        )

        first = repository.add_day(
            package_id=package_id,
            day_number=1,
            payload=ItineraryDayCreate(
                title="Arrival",
            ),
        )

        second = repository.add_day(
            package_id=package_id,
            day_number=2,
            payload=ItineraryDayCreate(
                title="City tour",
            ),
        )

        third = repository.add_day(
            package_id=package_id,
            day_number=3,
            payload=ItineraryDayCreate(
                title="Begin trek",
            ),
        )

        check(
            len(repository.list_days(package_id)) == 3,
            "Three itinerary days created",
        )

        check(
            repository.get_day(
                other_package_id,
                first.id,
            )
            is None,
            "Day lookup scoped to package",
        )

        updated = repository.update_day(
            package_id=package_id,
            day_id=first.id,
            payload=ItineraryDayUpdate(
                title="Arrival in Kathmandu",
                description={
                    "type": "doc",
                    "content": [
                        {"type": "paragraph"},
                    ],
                },
                metrics=[],
                accommodation="Hotel",
                meals="Dinner",
            ),
        )

        check(
            updated is not None and updated.title == "Arrival in Kathmandu",
            "Itinerary day updated",
        )

        ordered_days = repository.reorder_days(
            package_id,
            [third.id, first.id, second.id],
        )

        check(
            [day.day_number for day in ordered_days] == [1, 2, 3],
            "Day numbering verified",
        )

        check(
            repository.list_days(package_id)[0].id == third.id,
            "Day reordering persisted",
        )

        try:
            repository.reorder_days(
                package_id,
                [first.id],
            )

        except ValueError:
            check(True, "Incomplete day order rejected")

        else:
            raise RuntimeError("FAIL: Incomplete day order accepted")

        image_one = repository.add_image(
            package_id=package_id,
            day_id=first.id,
            image_id=uuid4(),
            position=0,
            alt_text="First image",
            width=1920,
            height=1080,
            size_bytes=150000,
        )

        image_two = repository.add_image(
            package_id=package_id,
            day_id=first.id,
            image_id=uuid4(),
            position=1,
            alt_text="Second image",
            width=1920,
            height=1080,
            size_bytes=150000,
        )

        check(
            len(
                repository.list_images(
                    package_id,
                    first.id,
                )
            )
            == 2,
            "Itinerary images created",
        )

        check(
            len(
                repository.list_package_images(
                    package_id,
                )
            )
            == 2,
            "Package-wide image retrieval verified",
        )

        check(
            repository.get_image(
                package_id,
                second.id,
                image_one.id,
            )
            is None,
            "Image lookup scoped to itinerary day",
        )

        check(
            repository.get_image(
                other_package_id,
                first.id,
                image_one.id,
            )
            is None,
            "Image lookup scoped to package",
        )

        updated_image = repository.update_image(
            package_id=package_id,
            day_id=first.id,
            image_id=image_one.id,
            alt_text="Updated mountain view",
        )

        check(
            updated_image is not None
            and updated_image.alt_text == "Updated mountain view",
            "Image alternative text updated",
        )

        ordered_images = repository.reorder_images(
            package_id,
            first.id,
            [image_two.id, image_one.id],
        )

        check(
            ordered_images[0].id == image_two.id and ordered_images[0].position == 0,
            "Image reordering verified",
        )

        try:
            repository.reorder_images(
                package_id,
                first.id,
                [image_one.id],
            )

        except ValueError:
            check(True, "Incomplete image order rejected")

        else:
            raise RuntimeError("FAIL: Incomplete image order accepted")

        check(
            repository.remove_image(
                package_id,
                first.id,
                image_two.id,
            ),
            "Image removed",
        )

        remaining_images = repository.reorder_images(
            package_id,
            first.id,
            [image_one.id],
        )

        check(
            len(remaining_images) == 1 and remaining_images[0].position == 0,
            "Image positions compacted",
        )

        removed_ids = repository.remove_day_images(
            package_id,
            first.id,
        )

        check(
            removed_ids == [image_one.id],
            "Day images removed before day deletion",
        )

        check(
            repository.remove_day(
                package_id,
                first.id,
            ),
            "Itinerary day removed",
        )

        remaining_days = repository.reorder_days(
            package_id,
            [third.id, second.id],
        )

        check(
            [day.day_number for day in remaining_days] == [1, 2],
            "Day numbering compacted",
        )

        check(
            repository.list_package_images(package_id) == [],
            "Deleted image metadata unavailable",
        )

    finally:
        db.rollback()
        db.close()

        print("PASS: Temporary changes rolled back")

    print("\nALL ITINERARY REPOSITORY CHECKS PASSED")


if __name__ == "__main__":
    main()
