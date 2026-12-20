from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db.engine import get_engine, get_staff_engine


def verify_staff_access() -> None:
    engine = get_staff_engine()

    with engine.connect() as connection:
        transaction = connection.begin()

        try:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            assert role == "aspiration_staff"

            print("PASS: Staff database role verified")

            package_id = connection.execute(
                text("""
                    INSERT INTO app.packages (
                        title,
                        slug,
                        duration_value
                    )
                    VALUES (
                        :title,
                        :slug,
                        10
                    )
                    RETURNING id
                """),
                {
                    "title": "Temporary content test",
                    "slug": f"content-test-{uuid4()}",
                },
            ).scalar_one()

            content = connection.execute(
                text("""
                    INSERT INTO app.package_contents (
                        package_id,
                        short_description
                    )
                    VALUES (
                        :package_id,
                        :description
                    )
                    RETURNING
                        short_description,
                        trip_facts,
                        overview
                """),
                {
                    "package_id": package_id,
                    "description": "Temporary test description.",
                },
            ).one()

            assert content.trip_facts == []
            assert content.overview["type"] == "doc"

            print("PASS: Draft content created")
            print("PASS: JSONB defaults verified")

            updated = connection.execute(
                text("""
                    UPDATE app.package_contents
                    SET
                        short_description = :description,
                        updated_at = now()
                    WHERE package_id = :package_id
                    RETURNING short_description
                """),
                {
                    "package_id": package_id,
                    "description": "Updated content.",
                },
            ).scalar_one()

            assert updated == "Updated content."

            print("PASS: Draft content updated")

            for status in ("published", "archived"):
                protected_id = connection.execute(
                    text("""
                        SELECT id
                        FROM app.packages
                        WHERE status = :status
                        LIMIT 1
                    """),
                    {"status": status},
                ).scalar_one()

                try:
                    with connection.begin_nested():
                        connection.execute(
                            text("""
                                INSERT INTO app.package_contents (
                                    package_id
                                )
                                VALUES (:package_id)
                            """),
                            {"package_id": protected_id},
                        )

                except DBAPIError as exc:
                    assert exc.orig.sqlstate == "42501"

                    print(f"PASS: {status} content creation denied")

                else:
                    raise AssertionError(f"{status} content creation was allowed")

            can_change_id = connection.execute(
                text("""
                    SELECT has_column_privilege(
                        current_user,
                        'app.package_contents',
                        'package_id',
                        'UPDATE'
                    )
                """)
            ).scalar_one()

            assert can_change_id is False

            print("PASS: Package association cannot be changed")

            can_delete = connection.execute(
                text("""
                    SELECT has_table_privilege(
                        current_user,
                        'app.package_contents',
                        'DELETE'
                    )
                """)
            ).scalar_one()

            assert can_delete is False

            print("PASS: Staff content deletion denied")

        finally:
            transaction.rollback()

    print("PASS: Temporary changes rolled back")


def verify_public_access() -> None:
    engine = get_engine()

    with engine.connect() as connection:
        role = connection.execute(text("SELECT current_user")).scalar_one()

        assert role == "aspiration_app"

        print("PASS: Public database role verified")

        can_read = connection.execute(
            text("""
                SELECT has_table_privilege(
                    current_user,
                    'app.package_contents',
                    'SELECT'
                )
            """)
        ).scalar_one()

        assert can_read is True

        print("PASS: Public SELECT permission verified")

        for privilege in ("INSERT", "UPDATE"):
            allowed = connection.execute(
                text("""
                    SELECT has_any_column_privilege(
                        current_user,
                        'app.package_contents',
                        :privilege
                    )
                """),
                {"privilege": privilege},
            ).scalar_one()

            assert allowed is False

            print(f"PASS: Public {privilege} denied")

        can_delete = connection.execute(
            text("""
                SELECT has_table_privilege(
                    current_user,
                    'app.package_contents',
                    'DELETE'
                )
            """)
        ).scalar_one()

        assert can_delete is False

        print("PASS: Public DELETE denied")


def main() -> None:
    verify_staff_access()
    verify_public_access()

    print("\nALL PACKAGE CONTENT SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
