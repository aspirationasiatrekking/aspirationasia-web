from sqlalchemy import URL

from app.core.config import DatabaseSettings


def build_database_url(settings: DatabaseSettings) -> URL:
    return URL.create(
        drivername="postgresql+psycopg",
        username=settings.db_user,
        password=settings.db_password.get_secret_value(),
        host=settings.db_host,
        port=settings.db_port,
        database=settings.db_name,
        query={
            "sslmode": settings.db_sslmode,
            "sslrootcert": str(settings.certificate_path),
        },
    )
