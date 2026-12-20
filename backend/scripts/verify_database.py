from sqlalchemy import Engine, create_engine, text
from sqlalchemy.pool import NullPool

from app.core.config import MigrationSettings
from app.db.engine import get_engine
from app.db.url import build_database_url


def verify_connection(
    engine: Engine,
    expected_role: str,
    expected_create: bool,
) -> None:
    with engine.connect() as connection:
        result = (
            connection.execute(
                text("""
                SELECT
                    current_database() AS database_name,
                    current_user AS role_name,
                    session_user AS session_role,
                    has_schema_privilege(
                        current_user, 'app', 'USAGE'
                    ) AS schema_usage,
                    has_schema_privilege(
                        current_user, 'app', 'CREATE'
                    ) AS schema_create
            """)
            )
            .mappings()
            .one()
        )

        print(f"Database: {result['database_name']}")
        print(f"Current role: {result['role_name']}")
        print(f"Session role: {result['session_role']}")
        print(f"Schema usage: {result['schema_usage']}")
        print(f"Schema create: {result['schema_create']}")

        checks = {
            "Database identity": (result["database_name"] == "postgres"),
            "Current role": (result["role_name"] == expected_role),
            "Session role": (result["session_role"] == expected_role),
            "Schema usage": (result["schema_usage"] is True),
            "Schema create": (result["schema_create"] == expected_create),
        }

        for name, passed in checks.items():
            if not passed:
                raise RuntimeError(f"FAIL: {name}")

            print(f"PASS: {name}")


def main() -> None:
    print("\n=== APPLICATION CONNECTION ===")

    app_engine = get_engine()

    try:
        verify_connection(
            engine=app_engine,
            expected_role="aspiration_app",
            expected_create=False,
        )
    finally:
        app_engine.dispose()

    print("\n=== MIGRATION CONNECTION ===")

    migration_settings = MigrationSettings()

    migration_engine = create_engine(
        build_database_url(migration_settings),
        poolclass=NullPool,
        echo=False,
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    try:
        verify_connection(
            engine=migration_engine,
            expected_role="aspiration_migrator",
            expected_create=True,
        )
    finally:
        migration_engine.dispose()

    print("\nALL DATABASE CONNECTION CHECKS PASSED")


if __name__ == "__main__":
    main()
