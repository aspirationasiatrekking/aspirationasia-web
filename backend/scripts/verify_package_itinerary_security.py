from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import Connection, create_engine, text
from sqlalchemy.exc import DBAPIError

from app.core.config import MigrationSettings
from app.db.engine import get_engine, get_staff_engine
from app.db.url import build_database_url

INSERT_DAY = """
    INSERT INTO app.package_itinerary_days (
        id,
        package_id,
        day_number,
        title
    )
    VALUES (
        :id,
        :package_id,
        :day_number,
        'Temporary itinerary test'
    )
"""

INSERT_IMAGE = """
    INSERT INTO app.package_itinerary_images (
        id,
        itinerary_day_id,
        position,
        width,
        height,
        size_bytes
    )
    VALUES (
        :id,
        :day_id,
        :position,
        1920,
        1080,
        150000
    )
"""


def check(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(f"FAIL: {message}")

    print(f"PASS: {message}")


def expect_error(
    connection: Connection,
    statement: str,
    params: dict,
    sqlstate: str,
    message: str,
    constraint: str | None = None,
) -> None:
    try:
        with connection.begin_nested():
            connection.execute(text(statement), params)

    except DBAPIError as exc:
        actual_state = getattr(exc.orig, "sqlstate", None)

        check(
            actual_state == sqlstate,
            f"{message} (SQLSTATE: {actual_state})",
        )

        if constraint is not None:
            diagnostic = getattr(exc.orig, "diag", None)

            check(
                getattr(diagnostic, "constraint_name", None) == constraint,
                f"Correct constraint: {constraint}",
            )

        return

    raise RuntimeError(f"FAIL: {message}")


def insert_day(
    connection: Connection,
    package_id: UUID,
    day_id: UUID,
    day_number: int,
) -> None:
    connection.execute(
        text(INSERT_DAY),
        {
            "id": day_id,
            "package_id": package_id,
            "day_number": day_number,
        },
    )


def insert_image(
    connection: Connection,
    day_id: UUID,
    image_id: UUID,
    position: int,
) -> None:
    connection.execute(
        text(INSERT_IMAGE),
        {
            "id": image_id,
            "day_id": day_id,
            "position": position,
        },
    )


def verify_visibility(
    connection: Connection,
    days: dict[str, UUID],
    images: dict[str, UUID],
    public: bool,
) -> None:
    for status, day_id in days.items():
        day_count = connection.execute(
            text(
                """
                SELECT count(*)
                FROM app.package_itinerary_days
                WHERE id = :id
                """
            ),
            {"id": day_id},
        ).scalar_one()

        image_count = connection.execute(
            text(
                """
                SELECT count(*)
                FROM app.package_itinerary_images
                WHERE id = :id
                """
            ),
            {"id": images[status]},
        ).scalar_one()

        expected = 1 if not public or status == "published" else 0

        role = "Public" if public else "Staff"

        check(
            day_count == expected,
            f"{role} {status} itinerary visibility",
        )

        check(
            image_count == expected,
            f"{role} {status} image visibility",
        )


def verify_duration(
    connection: Connection,
    package_id: UUID,
    day_id: UUID,
) -> None:
    expect_error(
        connection,
        INSERT_DAY,
        {
            "id": uuid4(),
            "package_id": package_id,
            "day_number": 4,
        },
        "23514",
        "Day beyond package duration rejected",
        "ck_itinerary_day_within_duration",
    )

    expect_error(
        connection,
        """
        UPDATE app.package_itinerary_days
        SET day_number = 4
        WHERE id = :id
        """,
        {"id": day_id},
        "23514",
        "Changing day beyond duration rejected",
        "ck_itinerary_day_within_duration",
    )

    expect_error(
        connection,
        """
        UPDATE app.packages
        SET duration_value = 2
        WHERE id = :id
        """,
        {"id": package_id},
        "23514",
        "Duration reduction below existing itinerary rejected",
        "ck_package_duration_covers_itinerary",
    )

    result = connection.execute(
        text(
            """
            UPDATE app.packages
            SET duration_value = 4
            WHERE id = :id
            """
        ),
        {"id": package_id},
    )

    check(
        result.rowcount == 1,
        "Package duration increase allowed",
    )


def verify_image_limits(
    connection: Connection,
    day_id: UUID,
    first_image: UUID,
) -> None:
    second_image = uuid4()
    third_image = uuid4()

    insert_image(connection, day_id, second_image, 1)
    insert_image(connection, day_id, third_image, 2)

    check(True, "Three itinerary images allowed")

    expect_error(
        connection,
        INSERT_IMAGE,
        {
            "id": uuid4(),
            "day_id": day_id,
            "position": 3,
        },
        "23514",
        "Fourth image position rejected",
    )

    expect_error(
        connection,
        INSERT_IMAGE,
        {
            "id": uuid4(),
            "day_id": day_id,
            "position": 1,
        },
        "23505",
        "Duplicate image position rejected",
    )

    connection.execute(
        text(
            """
            SET CONSTRAINTS
                app.uq_package_itinerary_images_position
            DEFERRED
            """
        )
    )

    connection.execute(
        text(
            """
            UPDATE app.package_itinerary_images
            SET position = 1
            WHERE id = :id
            """
        ),
        {"id": first_image},
    )

    connection.execute(
        text(
            """
            UPDATE app.package_itinerary_images
            SET position = 0
            WHERE id = :id
            """
        ),
        {"id": second_image},
    )

    connection.execute(
        text(
            """
            SET CONSTRAINTS
                app.uq_package_itinerary_images_position
            IMMEDIATE
            """
        )
    )

    position = connection.execute(
        text(
            """
            SELECT position
            FROM app.package_itinerary_images
            WHERE id = :id
            """
        ),
        {"id": second_image},
    ).scalar_one()

    check(position == 0, "Atomic image reordering allowed")

    result = connection.execute(
        text(
            """
            UPDATE app.package_itinerary_images
            SET alt_text = 'Updated image description'
            WHERE id = :id
            """
        ),
        {"id": second_image},
    )

    check(result.rowcount == 1, "Draft image editing allowed")

    result = connection.execute(
        text(
            """
            DELETE FROM app.package_itinerary_images
            WHERE id = :id
            """
        ),
        {"id": third_image},
    )

    check(result.rowcount == 1, "Draft image deletion allowed")


def verify_staff(
    connection: Connection,
    packages: dict[str, UUID],
    days: dict[str, UUID],
    images: dict[str, UUID],
) -> None:
    role = connection.execute(text("SELECT current_user")).scalar_one()

    check(
        role == "aspiration_staff",
        "Staff database role verified",
    )

    verify_visibility(connection, days, images, public=False)

    package_id = packages["draft"]
    day_id = days["draft"]

    new_day_id = uuid4()

    insert_day(connection, package_id, new_day_id, 1)

    check(True, "Draft itinerary creation allowed")

    result = connection.execute(
        text(
            """
            UPDATE app.package_itinerary_days
            SET
                title = 'Updated itinerary title',
                accommodation = 'Hotel',
                meals = 'Breakfast and dinner'
            WHERE id = :id
            """
        ),
        {"id": new_day_id},
    )

    check(result.rowcount == 1, "Draft itinerary editing allowed")

    expect_error(
        connection,
        INSERT_DAY,
        {
            "id": uuid4(),
            "package_id": package_id,
            "day_number": 1,
        },
        "23505",
        "Duplicate itinerary day rejected",
    )

    verify_duration(connection, package_id, day_id)

    connection.execute(
        text(
            """
            SET CONSTRAINTS
                app.uq_package_itinerary_days_number
            DEFERRED
            """
        )
    )

    connection.execute(
        text(
            """
            UPDATE app.package_itinerary_days
            SET day_number = 1
            WHERE id = :id
            """
        ),
        {"id": day_id},
    )

    connection.execute(
        text(
            """
            UPDATE app.package_itinerary_days
            SET day_number = 3
            WHERE id = :id
            """
        ),
        {"id": new_day_id},
    )

    connection.execute(
        text(
            """
            SET CONSTRAINTS
                app.uq_package_itinerary_days_number
            IMMEDIATE
            """
        )
    )

    number = connection.execute(
        text(
            """
            SELECT day_number
            FROM app.package_itinerary_days
            WHERE id = :id
            """
        ),
        {"id": new_day_id},
    ).scalar_one()

    check(number == 3, "Atomic day reordering allowed")

    verify_image_limits(
        connection,
        day_id,
        images["draft"],
    )

    expect_error(
        connection,
        """
        DELETE FROM app.package_itinerary_days
        WHERE id = :id
        """,
        {"id": day_id},
        "23503",
        "Deleting itinerary day with images rejected",
    )

    expect_error(
        connection,
        """
        UPDATE app.package_itinerary_days
        SET package_id = :package_id
        WHERE id = :id
        """,
        {
            "id": day_id,
            "package_id": packages["published"],
        },
        "42501",
        "Changing itinerary package association denied",
    )

    expect_error(
        connection,
        """
        UPDATE app.package_itinerary_images
        SET itinerary_day_id = :day_id
        WHERE id = :id
        """,
        {
            "id": images["draft"],
            "day_id": new_day_id,
        },
        "42501",
        "Changing image day association denied",
    )

    expect_error(
        connection,
        """
        UPDATE app.package_itinerary_images
        SET width = 100
        WHERE id = :id
        """,
        {"id": images["draft"]},
        "42501",
        "Changing stored image dimensions denied",
    )

    verify_staff_restrictions(
        connection,
        packages,
        days,
        images,
    )

    result = connection.execute(
        text(
            """
            DELETE FROM app.package_itinerary_days
            WHERE id = :id
            """
        ),
        {"id": new_day_id},
    )

    check(
        result.rowcount == 1,
        "Deleting draft day without images allowed",
    )


def verify_staff_restrictions(
    connection: Connection,
    packages: dict[str, UUID],
    days: dict[str, UUID],
    images: dict[str, UUID],
) -> None:
    for status in ("published", "archived"):
        expect_error(
            connection,
            INSERT_DAY,
            {
                "id": uuid4(),
                "package_id": packages[status],
                "day_number": 1,
            },
            "42501",
            f"Day creation on {status} package denied",
        )

        expect_error(
            connection,
            INSERT_IMAGE,
            {
                "id": uuid4(),
                "day_id": days[status],
                "position": 1,
            },
            "42501",
            f"Image creation on {status} package denied",
        )

        operations = (
            (
                """
                UPDATE app.package_itinerary_days
                SET title = 'Unauthorized'
                WHERE id = :id
                """,
                days[status],
                "day update",
            ),
            (
                """
                DELETE FROM app.package_itinerary_days
                WHERE id = :id
                """,
                days[status],
                "day deletion",
            ),
            (
                """
                UPDATE app.package_itinerary_images
                SET alt_text = 'Unauthorized'
                WHERE id = :id
                """,
                images[status],
                "image update",
            ),
            (
                """
                DELETE FROM app.package_itinerary_images
                WHERE id = :id
                """,
                images[status],
                "image deletion",
            ),
        )

        for statement, object_id, action in operations:
            result = connection.execute(
                text(statement),
                {"id": object_id},
            )

            check(
                result.rowcount == 0,
                f"{status.title()} {action} denied",
            )


def verify_public(
    connection: Connection,
    packages: dict[str, UUID],
    days: dict[str, UUID],
    images: dict[str, UUID],
) -> None:
    role = connection.execute(text("SELECT current_user")).scalar_one()

    check(
        role == "aspiration_app",
        "Public database role verified",
    )

    verify_visibility(connection, days, images, public=True)

    expect_error(
        connection,
        INSERT_DAY,
        {
            "id": uuid4(),
            "package_id": packages["published"],
            "day_number": 1,
        },
        "42501",
        "Public day INSERT denied",
    )

    expect_error(
        connection,
        INSERT_IMAGE,
        {
            "id": uuid4(),
            "day_id": days["published"],
            "position": 1,
        },
        "42501",
        "Public image INSERT denied",
    )

    operations = (
        (
            """
            UPDATE app.package_itinerary_days
            SET title = 'Unauthorized'
            WHERE id = :id
            """,
            days["published"],
            "day UPDATE",
        ),
        (
            """
            DELETE FROM app.package_itinerary_days
            WHERE id = :id
            """,
            days["published"],
            "day DELETE",
        ),
        (
            """
            UPDATE app.package_itinerary_images
            SET alt_text = 'Unauthorized'
            WHERE id = :id
            """,
            images["published"],
            "image UPDATE",
        ),
        (
            """
            DELETE FROM app.package_itinerary_images
            WHERE id = :id
            """,
            images["published"],
            "image DELETE",
        ),
    )

    for statement, object_id, action in operations:
        expect_error(
            connection,
            statement,
            {"id": object_id},
            "42501",
            f"Public {action} denied",
        )


def main() -> None:
    migration_engine = create_engine(
        build_database_url(MigrationSettings()),
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    staff_engine = get_staff_engine()
    public_engine = get_engine()

    statuses = ("draft", "published", "archived")

    packages = {status: uuid4() for status in statuses}
    days = {status: uuid4() for status in statuses}
    images = {status: uuid4() for status in statuses}

    fixtures_created = False

    try:
        with migration_engine.begin() as connection:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            check(
                role == "aspiration_migrator",
                "Migration database role verified",
            )

            for status in statuses:
                connection.execute(
                    text(
                        """
                        INSERT INTO app.packages (
                            id,
                            title,
                            slug,
                            duration_value,
                            status,
                            published_at
                        )
                        VALUES (
                            :id,
                            :title,
                            :slug,
                            3,
                            :status,
                            :published_at
                        )
                        """
                    ),
                    {
                        "id": packages[status],
                        "title": "Temporary itinerary security test",
                        "slug": f"itinerary-test-{uuid4().hex}",
                        "status": status,
                        "published_at": (
                            datetime.now(UTC) if status == "published" else None
                        ),
                    },
                )

                insert_day(
                    connection,
                    packages[status],
                    days[status],
                    3,
                )

                insert_image(
                    connection,
                    days[status],
                    images[status],
                    0,
                )

        fixtures_created = True

        check(True, "Temporary itinerary fixtures created")

        with staff_engine.connect() as connection:
            verify_staff(connection, packages, days, images)
            connection.rollback()

        check(True, "Temporary staff changes rolled back")

        with public_engine.connect() as connection:
            verify_public(connection, packages, days, images)
            connection.rollback()

    finally:
        try:
            if fixtures_created:
                with migration_engine.begin() as connection:
                    for status in statuses:
                        connection.execute(
                            text(
                                """
                                DELETE FROM app.package_itinerary_images
                                WHERE itinerary_day_id = :id
                                """
                            ),
                            {"id": days[status]},
                        )

                        connection.execute(
                            text(
                                """
                                DELETE FROM app.package_itinerary_days
                                WHERE package_id = :id
                                """
                            ),
                            {"id": packages[status]},
                        )

                        connection.execute(
                            text(
                                """
                                DELETE FROM app.packages
                                WHERE id = :id
                                """
                            ),
                            {"id": packages[status]},
                        )

                print("PASS: Temporary fixtures removed")

        finally:
            migration_engine.dispose()
            staff_engine.dispose()
            public_engine.dispose()

    print("\nALL PACKAGE ITINERARY SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
