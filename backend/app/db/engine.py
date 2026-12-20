from functools import lru_cache

from sqlalchemy import Engine, create_engine

from app.core.config import (
    DatabaseSettings,
    get_settings,
    get_staff_settings,
)
from app.db.url import build_database_url


def _create_database_engine(
    settings: DatabaseSettings,
    pool_size: int,
    max_overflow: int,
) -> Engine:
    if not settings.certificate_path.is_file():
        raise FileNotFoundError("Database SSL certificate was not found.")

    return create_engine(
        build_database_url(settings),
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_timeout=10,
        pool_recycle=1800,
        pool_pre_ping=True,
        echo=False,
        hide_parameters=True,
        connect_args={
            "connect_timeout": 10,
        },
    )


@lru_cache
def get_engine() -> Engine:
    return _create_database_engine(
        settings=get_settings(),
        pool_size=3,
        max_overflow=2,
    )


@lru_cache
def get_staff_engine() -> Engine:
    return _create_database_engine(
        settings=get_staff_settings(),
        pool_size=2,
        max_overflow=1,
    )
