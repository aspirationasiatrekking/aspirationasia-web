from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.core.config import MigrationSettings
from app.db.url import build_database_url
from app.models import Package

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Package.metadata


def include_name(name, type_, parent_names):
    if type_ == "schema":
        return name == "app"

    if type_ == "table":
        return parent_names.get("schema_name") == "app"

    return True


def run_migrations_offline() -> None:
    settings = MigrationSettings()

    context.configure(
        url=build_database_url(settings),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_schemas=True,
        include_name=include_name,
        version_table_schema="app",
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    settings = MigrationSettings()

    if not settings.certificate_path.is_file():
        raise FileNotFoundError("Database SSL certificate was not found.")

    engine = create_engine(
        build_database_url(settings),
        poolclass=NullPool,
        echo=False,
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

    try:
        with engine.connect() as connection:
            role = connection.execute(text("SELECT current_user")).scalar_one()

            if role != "aspiration_migrator":
                raise RuntimeError("Migrations must use aspiration_migrator.")

            connection.rollback()

            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                include_schemas=True,
                include_name=include_name,
                version_table_schema="app",
                compare_type=True,
                compare_server_default=True,
                transactional_ddl=True,
            )

            with context.begin_transaction():
                context.run_migrations()

    finally:
        engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
