from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.pool import NullPool

from app.core.config import MigrationSettings
from app.db.engine import get_engine
from app.db.url import build_database_url


def expect_permission_denied(engine, operation, query, params):
    try:
        with engine.begin() as connection:
            connection.execute(text(query), params)

            # Roll back if the unauthorized operation succeeds.
            raise RuntimeError(f"SECURITY FAILURE: {operation} was allowed.")

    except DBAPIError as exc:
        if getattr(exc.orig, "sqlstate", None) != "42501":
            raise

        print(f"PASS: Unauthorized {operation} denied")


def main():
    app_engine = get_engine()

    migration_engine = create_engine(
        build_database_url(MigrationSettings()),
        poolclass=NullPool,
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    prefix = f"security-test-{uuid4().hex}"

    params = {
        "published": f"{prefix}-published",
        "draft": f"{prefix}-draft",
        "archived": f"{prefix}-archived",
    }

    seeded = False

    try:
        # Verify database identities before using them.
        with migration_engine.connect() as connection:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            if role != "aspiration_migrator":
                raise RuntimeError("Incorrect migration role.")

        with app_engine.connect() as connection:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            if role != "aspiration_app":
                raise RuntimeError("Incorrect application role.")

        print("PASS: Database roles verified")

        # Create temporary records using the migration role.
        with migration_engine.begin() as connection:
            for status, slug in params.items():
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
    :status,
    :published_at
)
                        """
                    ),
                    {
                        "title": f"Security Test {status.title()}",
                        "slug": slug,
                        "status": status,
                        "published_at": (
                            datetime.now(UTC) if status == "published" else None
                        ),
                    },
                )

        seeded = True
        print("PASS: Temporary packages created")

        # Test row visibility using the application role.
        with app_engine.connect() as connection:
            visible = (
                connection.execute(
                    text(
                        """
                    SELECT slug
                    FROM app.packages
                    WHERE slug IN (:published, :draft, :archived)
                    """
                    ),
                    params,
                )
                .scalars()
                .all()
            )

            if visible != [params["published"]]:
                raise RuntimeError("SECURITY FAILURE: Incorrect package visibility.")

            print("PASS: Published package visible")
            print("PASS: Draft package hidden")
            print("PASS: Archived package hidden")

        # Verify unauthorized operations are rejected.
        expect_permission_denied(
            app_engine,
            "INSERT",
            """
            INSERT INTO app.packages (
                title, slug, duration_value
            )
            VALUES ('Unauthorized Package', :slug, 10)
            """,
            {"slug": f"{prefix}-unauthorized"},
        )

        expect_permission_denied(
            app_engine,
            "UPDATE",
            """
            UPDATE app.packages
            SET title = 'Unauthorized Modification'
            WHERE slug = :published
            """,
            params,
        )

        expect_permission_denied(
            app_engine,
            "DELETE",
            """
            DELETE FROM app.packages
            WHERE slug = :published
            """,
            params,
        )

    finally:
        try:
            if seeded:
                with migration_engine.begin() as connection:
                    result = connection.execute(
                        text(
                            """
                            DELETE FROM app.packages
                            WHERE slug IN (
                                :published, :draft, :archived
                            )
                            """
                        ),
                        params,
                    )

                    if result.rowcount != 3:
                        raise RuntimeError("Unexpected test cleanup result.")

                print("PASS: Temporary packages removed")

        finally:
            app_engine.dispose()
            migration_engine.dispose()

    print("\nALL PACKAGE SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
