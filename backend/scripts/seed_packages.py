from datetime import UTC, datetime

from sqlalchemy import create_engine, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.pool import NullPool

from app.core.config import MigrationSettings, get_settings
from app.db.url import build_database_url
from app.models import Package


def main() -> None:
    settings = get_settings()

    if settings.app_env != "development":
        raise RuntimeError("Sample packages can only be seeded in development.")

    engine = create_engine(
        build_database_url(MigrationSettings()),
        poolclass=NullPool,
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    now = datetime.now(UTC)

    packages = [
        {
            "title": "Everest Base Camp Trek - 10 Days (Demo)",
            "slug": "demo-everest-base-camp-trek-10-days",
            "duration_value": 10,
            "duration_unit": "days",
            "status": "published",
            "published_at": now,
        },
        {
            "title": "Mount Kailash Tour - 13 Days (Demo)",
            "slug": "demo-mount-kailash-tour-13-days",
            "duration_value": 13,
            "duration_unit": "days",
            "status": "published",
            "published_at": now,
        },
        {
            "title": "Annapurna Circuit Trek - 14 Days (Demo)",
            "slug": "demo-annapurna-circuit-trek-14-days",
            "duration_value": 14,
            "duration_unit": "days",
            "status": "draft",
            "published_at": None,
        },
        {
            "title": "Bhutan Cultural Tour - 7 Days (Demo)",
            "slug": "demo-bhutan-cultural-tour-7-days",
            "duration_value": 7,
            "duration_unit": "days",
            "status": "archived",
            "published_at": None,
        },
    ]

    try:
        with engine.begin() as connection:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            if role != "aspiration_migrator":
                raise RuntimeError("Incorrect database role.")

            statement = (
                insert(Package)
                .values(packages)
                .on_conflict_do_nothing(index_elements=["slug"])
                .returning(Package.slug)
            )

            inserted = connection.execute(statement).scalars().all()

        print(f"Packages inserted: {len(inserted)}")

        for slug in inserted:
            print(f"  - {slug}")

        print("Package seeding completed.")

    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
