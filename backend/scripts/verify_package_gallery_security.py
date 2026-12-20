from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import Connection, create_engine, text
from sqlalchemy.exc import DBAPIError

from app.core.config import MigrationSettings
from app.db.engine import get_engine, get_staff_engine
from app.db.url import build_database_url


def check(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(f"FAIL: {message}")

    print(f"PASS: {message}")


def expect_denied(
    connection: Connection,
    statement: str,
    params: dict[str, UUID],
    message: str,
) -> None:
    try:
        with connection.begin_nested():
            connection.execute(text(statement), params)

    except DBAPIError as exc:
        check(
            getattr(exc.orig, "sqlstate", None) == "42501",
            message,
        )
        return

    raise RuntimeError(f"FAIL: {message}")


def insert_image(
    connection: Connection,
    package_id: UUID,
    image_id: UUID,
    position: int = 0,
) -> None:
    connection.execute(
        text(
            """
            INSERT INTO app.package_gallery_images (
                id,
                package_id,
                position,
                alt_text,
                width,
                height,
                size_bytes
            )
            VALUES (
                :id,
                :package_id,
                :position,
                'Temporary security test',
                1920,
                1080,
                150000
            )
            """
        ),
        {
            "id": image_id,
            "package_id": package_id,
            "position": position,
        },
    )


def verify_staff(
    connection: Connection,
    packages: dict[str, UUID],
    images: dict[str, UUID],
) -> None:
    role = connection.execute(text("SELECT current_user")).scalar_one()

    check(
        role == "aspiration_staff",
        "Staff database role verified",
    )

    for status, image_id in images.items():
        visible = connection.execute(
            text(
                """
                SELECT count(*)
                FROM app.package_gallery_images
                WHERE id = :id
                """
            ),
            {"id": image_id},
        ).scalar_one()

        check(
            visible == 1,
            f"Staff can read {status} gallery",
        )

    new_image_id = uuid4()

    insert_image(
        connection,
        packages["draft"],
        new_image_id,
        position=1,
    )

    check(True, "Draft image creation allowed")

    result = connection.execute(
        text(
            """
            UPDATE app.package_gallery_images
            SET alt_text = 'Updated description'
            WHERE id = :id
            """
        ),
        {"id": new_image_id},
    )

    check(
        result.rowcount == 1,
        "Draft alternative text update allowed",
    )

    verify_reordering(
        connection,
        images["draft"],
        new_image_id,
    )

    verify_staff_restrictions(
        connection,
        packages,
        images,
    )

    result = connection.execute(
        text(
            """
            DELETE FROM app.package_gallery_images
            WHERE id = :id
            """
        ),
        {"id": new_image_id},
    )

    check(
        result.rowcount == 1,
        "Draft image deletion allowed",
    )


def verify_reordering(
    connection: Connection,
    first_image: UUID,
    second_image: UUID,
) -> None:
    connection.execute(
        text(
            """
            SET CONSTRAINTS
            app.uq_package_gallery_images_position
            DEFERRED
            """
        )
    )

    connection.execute(
        text(
            """
            UPDATE app.package_gallery_images
            SET position = 1
            WHERE id = :id
            """
        ),
        {"id": first_image},
    )

    connection.execute(
        text(
            """
            UPDATE app.package_gallery_images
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
            app.uq_package_gallery_images_position
            IMMEDIATE
            """
        )
    )

    position = connection.execute(
        text(
            """
            SELECT position
            FROM app.package_gallery_images
            WHERE id = :id
            """
        ),
        {"id": second_image},
    ).scalar_one()

    check(
        position == 0,
        "Atomic image reordering allowed",
    )


def verify_staff_restrictions(
    connection: Connection,
    packages: dict[str, UUID],
    images: dict[str, UUID],
) -> None:
    for status in ("published", "archived"):
        expect_denied(
            connection,
            """
            INSERT INTO app.package_gallery_images (
                id,
                package_id,
                position,
                width,
                height,
                size_bytes
            )
            VALUES (:id, :package_id, 1, 100, 100, 1000)
            """,
            {
                "id": uuid4(),
                "package_id": packages[status],
            },
            f"Image creation on {status} package denied",
        )

        result = connection.execute(
            text(
                """
                UPDATE app.package_gallery_images
                SET alt_text = 'Unauthorized update'
                WHERE id = :id
                """
            ),
            {"id": images[status]},
        )

        check(
            result.rowcount == 0,
            f"{status.title()} gallery update denied",
        )

        result = connection.execute(
            text(
                """
                DELETE FROM app.package_gallery_images
                WHERE id = :id
                """
            ),
            {"id": images[status]},
        )

        check(
            result.rowcount == 0,
            f"{status.title()} gallery deletion denied",
        )

    expect_denied(
        connection,
        """
        UPDATE app.package_gallery_images
        SET width = 500
        WHERE id = :id
        """,
        {"id": images["draft"]},
        "Image dimensions cannot be modified",
    )

    expect_denied(
        connection,
        """
        UPDATE app.package_gallery_images
        SET package_id = :package_id
        WHERE id = :id
        """,
        {
            "id": images["draft"],
            "package_id": packages["published"],
        },
        "Image package association cannot be changed",
    )


def verify_public(
    connection: Connection,
    packages: dict[str, UUID],
    images: dict[str, UUID],
) -> None:
    role = connection.execute(text("SELECT current_user")).scalar_one()

    check(
        role == "aspiration_app",
        "Public database role verified",
    )

    for status, image_id in images.items():
        visible = connection.execute(
            text(
                """
                SELECT count(*)
                FROM app.package_gallery_images
                WHERE id = :id
                """
            ),
            {"id": image_id},
        ).scalar_one()

        expected = 1 if status == "published" else 0

        check(
            visible == expected,
            f"Public {status} gallery visibility verified",
        )

    expect_denied(
        connection,
        """
        INSERT INTO app.package_gallery_images (
            id,
            package_id,
            position,
            width,
            height,
            size_bytes
        )
        VALUES (:id, :package_id, 1, 100, 100, 1000)
        """,
        {
            "id": uuid4(),
            "package_id": packages["published"],
        },
        "Public INSERT denied",
    )

    expect_denied(
        connection,
        """
        UPDATE app.package_gallery_images
        SET alt_text = 'Unauthorized'
        WHERE id = :id
        """,
        {"id": images["published"]},
        "Public UPDATE denied",
    )

    expect_denied(
        connection,
        """
        DELETE FROM app.package_gallery_images
        WHERE id = :id
        """,
        {"id": images["published"]},
        "Public DELETE denied",
    )


def main() -> None:
    settings = MigrationSettings()

    migration_engine = create_engine(
        build_database_url(settings),
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    staff_engine = get_staff_engine()
    public_engine = get_engine()

    statuses = ("draft", "published", "archived")

    packages = {status: uuid4() for status in statuses}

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
                            10,
                            :status,
                            :published_at
                        )
                        """
                    ),
                    {
                        "id": packages[status],
                        "title": "Temporary gallery security test",
                        "slug": f"gallery-test-{uuid4().hex}",
                        "status": status,
                        "published_at": (
                            datetime.now(UTC) if status == "published" else None
                        ),
                    },
                )

                insert_image(
                    connection,
                    packages[status],
                    images[status],
                )

        fixtures_created = True
        check(True, "Temporary gallery fixtures created")

        with staff_engine.connect() as connection:
            verify_staff(connection, packages, images)
            connection.rollback()

        with public_engine.connect() as connection:
            verify_public(connection, packages, images)
            connection.rollback()

    finally:
        try:
            if fixtures_created:
                with migration_engine.begin() as connection:
                    for package_id in packages.values():
                        connection.execute(
                            text(
                                """
                                DELETE FROM app.package_gallery_images
                                WHERE package_id = :id
                                """
                            ),
                            {"id": package_id},
                        )

                        connection.execute(
                            text(
                                """
                                DELETE FROM app.packages
                                WHERE id = :id
                                """
                            ),
                            {"id": package_id},
                        )

                print("PASS: Temporary fixtures removed")

        finally:
            migration_engine.dispose()
            staff_engine.dispose()
            public_engine.dispose()

    print("\nALL PACKAGE GALLERY SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
