from uuid import uuid4

from sqlalchemy import text

from app.db.engine import get_staff_engine


def main() -> None:
    engine = get_staff_engine()

    try:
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
                            5
                        )
                        RETURNING id
                    """),
                    {
                        "title": "Temporary security test",
                        "slug": f"security-test-{uuid4()}",
                    },
                ).scalar_one()

                result = connection.execute(
                    text("""
                        UPDATE app.packages
                        SET
                            title = :title,
                            duration_value = 10,
                            updated_at = now()
                        WHERE id = :id
                        RETURNING title, duration_value, status
                    """),
                    {
                        "title": "Updated security test",
                        "id": package_id,
                    },
                ).one()

                assert result.title == "Updated security test"
                assert result.duration_value == 10
                assert result.status == "draft"

                print("PASS: Draft package updated")

                for status in ("published", "archived"):
                    existing_count = connection.execute(
                        text("""
                            SELECT count(*)
                            FROM app.packages
                            WHERE status = :status
                        """),
                        {"status": status},
                    ).scalar_one()

                    assert existing_count > 0, (
                        f"No {status} package available for testing"
                    )

                    result = connection.execute(
                        text("""
                            UPDATE app.packages
                            SET title = title
                            WHERE status = :status
                            RETURNING id
                        """),
                        {"status": status},
                    ).all()

                    assert not result

                    print(f"PASS: {status.title()} package update denied")

                for column in (
                    "id",
                    "slug",
                    "status",
                    "duration_unit",
                    "published_at",
                    "created_at",
                ):
                    allowed = connection.execute(
                        text("""
                            SELECT has_column_privilege(
                                current_user,
                                'app.packages',
                                :column,
                                'UPDATE'
                            )
                        """),
                        {"column": column},
                    ).scalar_one()

                    assert allowed is False

                    print(f"PASS: {column} modification denied")

                can_delete = connection.execute(
                    text("""
                        SELECT has_table_privilege(
                            current_user,
                            'app.packages',
                            'DELETE'
                        )
                    """)
                ).scalar_one()

                assert can_delete is False

                print("PASS: Package deletion denied")

            finally:
                transaction.rollback()

        print("PASS: Temporary changes rolled back")

    finally:
        engine.dispose()

    print("\nALL PACKAGE UPDATE SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
