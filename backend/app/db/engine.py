from functools import lru_cache

from sqlalchemy import Engine, create_engine

from app.core.config import get_settings
from app.db.url import build_database_url


@lru_cache
def get_engine() -> Engine:
    settings = get_settings()

    if not settings.certificate_path.is_file():
        raise FileNotFoundError("Database SSL certificate was not found.")

    return create_engine(
        build_database_url(settings),
        pool_size=3,
        max_overflow=2,
        pool_timeout=10,
        pool_recycle=1800,
        pool_pre_ping=True,
        echo=False,
        hide_parameters=True,
        connect_args={
            "connect_timeout": 10,
        },
    )
