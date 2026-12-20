from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db.engine import get_staff_engine


def main() -> None:
    engine = get_staff_engine()

    try:
        with engine.connect() as connection:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            assert role == "aspiration_staff"

            print("PASS: Staff database role verified")

            slug = f"security-test-{uuid4().hex}"

            package = (
                connection.execute(
                    text(
                        """
                    INSERT INTO app.packages (
                        title,
                        slug,
                        duration_value
                    )
                    VALUES (
                        :title,
                        :slug,
                        :duration
                    )
                    RETURNING
                        id,
                        status,
                        duration_unit,
                        published_at
                    """
                    ),
                    {
                        "title": "Security Test Package",
                        "slug": slug,
                        "duration": 10,
                    },
                )
                .mappings()
                .one()
            )

            assert package["status"] == "draft"
            assert package["duration_unit"] == "days"
            assert package["published_at"] is None

            print("PASS: Package draft created")
            print("PASS: Default duration unit verified")
            print("PASS: Published timestamp is empty")

            connection.rollback()

            print("PASS: Temporary package rolled back")

        with engine.connect() as connection:
            try:
                connection.execute(
                    text(
                        """
                        INSERT INTO app.packages (
                            title,
                            slug,
                            duration_value,
                            status,
                            published_at
                        )
                        VALUES (
                            :title,
                            :slug,
                            10,
                            'published',
                            now()
                        )
                        """
                    ),
                    {
                        "title": "Unauthorized Package",
                        "slug": f"unauthorized-{uuid4().hex}",
                    },
                )

            except DBAPIError as exc:
                connection.rollback()

                if getattr(exc.orig, "sqlstate", None) != "42501":
                    raise

                print("PASS: Direct publishing denied")

            else:
                connection.rollback()

                raise RuntimeError("SECURITY FAILURE: Direct publishing allowed.")

        with engine.connect() as connection:
            privileges = (
                connection.execute(
                    text(
                        """
                    SELECT
                        has_table_privilege(
                            current_user,
                            'app.packages',
                            'UPDATE'
                        ) AS can_update,
                        has_table_privilege(
                            current_user,
                            'app.packages',
                            'DELETE'
                        ) AS can_delete
                    """
                    )
                )
                .mappings()
                .one()
            )

            assert privileges["can_update"] is False
            assert privileges["can_delete"] is False

            print("PASS: Table-wide UPDATE permission denied")
            print("PASS: DELETE permission denied")

        print("\nALL PACKAGE CREATION SECURITY CHECKS PASSED")

    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
