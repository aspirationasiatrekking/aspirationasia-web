from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError

from app.core.config import MigrationSettings
from app.db.engine import get_engine, get_staff_engine
from app.db.url import build_database_url

INSERT = """
    INSERT INTO app.package_maps (package_id, width, height, size_bytes)
    VALUES (:id, 100, 80, 4)
"""


def check(condition, message):
    if not condition:
        raise RuntimeError(f"FAIL: {message}")
    print(f"PASS: {message}")


def denied(connection, statement, params, message, code="42501"):
    try:
        with connection.begin_nested():
            connection.execute(text(statement), params)
    except DBAPIError as exc:
        check(getattr(exc.orig, "sqlstate", None) == code, message)
        return
    raise RuntimeError(f"FAIL: {message}")


def main():
    migration = create_engine(
        build_database_url(MigrationSettings()),
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )
    staff = get_staff_engine()
    public = get_engine()
    statuses = {
        "draft": "draft",
        "published": "published",
        "archived": "archived",
        "published_empty": "published",
        "archived_empty": "archived",
    }
    ids = {key: uuid4() for key in statuses}
    created = False
    try:
        with migration.begin() as connection:
            check(
                connection.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_migrator",
                "Migration database role",
            )
            for key, status in statuses.items():
                connection.execute(
                    text("""
                    INSERT INTO app.packages
                        (id, title, slug, duration_value, status, published_at)
                    VALUES (:id, 'Temporary map security test', :slug, 3, :status, :published)
                """),
                    {
                        "id": ids[key],
                        "slug": f"map-security-{uuid4().hex}",
                        "status": status,
                        "published": datetime.now(UTC)
                        if status == "published"
                        else None,
                    },
                )
                if key in {"published", "archived"}:
                    connection.execute(text(INSERT), {"id": ids[key]})
        created = True
        with staff.connect() as connection:
            check(
                connection.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_staff",
                "Staff database role",
            )
            connection.execute(text(INSERT), {"id": ids["draft"]})
            check(
                connection.execute(
                    text("""
                UPDATE app.package_maps
                SET alt_text = 'Route', updated_at = now()
                WHERE package_id = :id RETURNING alt_text
            """),
                    {"id": ids["draft"]},
                ).scalar_one()
                == "Route",
                "Staff can update draft map",
            )
            denied(
                connection, INSERT, {"id": ids["draft"]}, "One map per package", "23505"
            )
            for status in ("published", "archived"):
                check(
                    connection.execute(
                        text(
                            "SELECT count(*) FROM app.package_maps WHERE package_id = :id"
                        ),
                        {"id": ids[status]},
                    ).scalar_one()
                    == 1,
                    f"Staff can read {status}",
                )
                denied(
                    connection,
                    INSERT,
                    {"id": ids[f"{status}_empty"]},
                    f"Staff cannot insert on {status}",
                )
                check(
                    connection.execute(
                        text(
                            "UPDATE app.package_maps SET alt_text = 'Changed' WHERE package_id = :id"
                        ),
                        {"id": ids[status]},
                    ).rowcount
                    == 0,
                    f"Staff cannot update {status}",
                )
                check(
                    connection.execute(
                        text("DELETE FROM app.package_maps WHERE package_id = :id"),
                        {"id": ids[status]},
                    ).rowcount
                    == 0,
                    f"Staff cannot delete {status}",
                )
            denied(
                connection,
                "UPDATE app.package_maps SET package_id = :other WHERE package_id = :id",
                {"id": ids["draft"], "other": ids["published_empty"]},
                "Staff cannot change package association",
            )
            denied(
                connection,
                "UPDATE app.package_maps SET width = 2 WHERE package_id = :id",
                {"id": ids["draft"]},
                "Staff cannot modify image dimensions",
            )
            check(
                connection.execute(
                    text("DELETE FROM app.package_maps WHERE package_id = :id"),
                    {"id": ids["draft"]},
                ).rowcount
                == 1,
                "Staff can delete draft map",
            )
            connection.execute(text(INSERT), {"id": ids["draft"]})
            connection.commit()
        with public.connect() as connection:
            check(
                connection.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_app",
                "Public database role",
            )
            for status in ("draft", "published", "archived"):
                count = connection.execute(
                    text(
                        "SELECT count(*) FROM app.package_maps WHERE package_id = :id"
                    ),
                    {"id": ids[status]},
                ).scalar_one()
                check(
                    count == (1 if status == "published" else 0),
                    f"Public {status} visibility",
                )
            denied(
                connection,
                INSERT,
                {"id": ids["published_empty"]},
                "Public INSERT denied",
            )
            denied(
                connection,
                "UPDATE app.package_maps SET alt_text = 'Changed' WHERE package_id = :id",
                {"id": ids["published"]},
                "Public UPDATE denied",
            )
            denied(
                connection,
                "DELETE FROM app.package_maps WHERE package_id = :id",
                {"id": ids["published"]},
                "Public DELETE denied",
            )
            connection.rollback()
    finally:
        try:
            if created:
                with migration.begin() as connection:
                    for package_id in ids.values():
                        connection.execute(
                            text("DELETE FROM app.package_maps WHERE package_id = :id"),
                            {"id": package_id},
                        )
                        connection.execute(
                            text("DELETE FROM app.packages WHERE id = :id"),
                            {"id": package_id},
                        )
                print("PASS: Temporary fixtures removed")
        finally:
            migration.dispose()
            staff.dispose()
            public.dispose()
    print("ALL PACKAGE MAP SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
