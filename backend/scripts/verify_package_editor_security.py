"""Exercise the new editor grants and lifecycle on temporary fixture packages."""

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import create_engine, text

from app.core.config import MigrationSettings
from app.db.engine import get_engine, get_staff_engine
from app.db.url import build_database_url
from scripts.verify_package_map_security import check, denied

INSERT = """
    INSERT INTO app.package_details (package_id, details)
    VALUES (:id, '{"currency":"USD","prices":[],"departures":[],"booking_notes":"","faqs":[]}')
"""
TRANSITION = "SELECT app.transition_package(:id, :expected, :target)"


def move(connection, package_id, expected, target, allowed=True):
    result = connection.execute(
        text(TRANSITION),
        {
            "id": package_id,
            "expected": expected,
            "target": target,
        },
    ).scalar_one()
    check(result is allowed, f"Transition {expected} -> {target}: {allowed}")


def visible(engine, package_id):
    with engine.connect() as connection:
        return (
            connection.execute(
                text("SELECT count(*) FROM app.package_details WHERE package_id = :id"),
                {"id": package_id},
            ).scalar_one()
            == 1
        )


def main():
    migration = create_engine(
        build_database_url(MigrationSettings()),
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )
    staff = get_staff_engine()
    public = get_engine()
    ids = {
        status: uuid4()
        for status in (
            "draft",
            "published",
            "archived",
            "published_empty",
            "archived_empty",
        )
    }
    draft = ids["draft"]
    created = False
    try:
        with migration.begin() as connection:
            check(
                connection.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_migrator",
                "Migration database role",
            )
            for key, package_id in ids.items():
                status = key.split("_")[0]
                connection.execute(
                    text("""
                    INSERT INTO app.packages (id, title, slug, duration_value, status, published_at)
                    VALUES (:id, 'Temporary editor security fixture', :slug, 3, :status, :published)
                """),
                    {
                        "id": package_id,
                        "slug": f"editor-security-{uuid4().hex}",
                        "status": status,
                        "published": datetime.now(UTC)
                        if status == "published"
                        else None,
                    },
                )
                if key in {"published", "archived"}:
                    connection.execute(text(INSERT), {"id": package_id})
        created = True

        with staff.begin() as connection:
            check(
                connection.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_staff",
                "Staff database role",
            )
            connection.execute(text(INSERT), {"id": draft})
            check(
                connection.execute(
                    text("""
                UPDATE app.package_details SET version = version + 1 WHERE package_id = :id RETURNING version
            """),
                    {"id": draft},
                ).scalar_one()
                == 2,
                "Draft detail update allowed",
            )
            denied(
                connection,
                "UPDATE app.packages SET status = 'published' WHERE id = :id",
                {"id": draft},
                "Direct status update denied",
            )
            denied(
                connection,
                "UPDATE app.packages SET published_at = now() WHERE id = :id",
                {"id": draft},
                "Direct publication timestamp update denied",
            )
            denied(
                connection,
                "DELETE FROM app.package_details WHERE package_id = :id",
                {"id": draft},
                "Direct details deletion denied",
            )
            denied(
                connection,
                "UPDATE app.package_details SET details = '[]' WHERE package_id = :id",
                {"id": draft},
                "Non-object details denied",
                "23514",
            )
            for status in ("published", "archived"):
                check(
                    connection.execute(
                        text(
                            "UPDATE app.package_details SET version = 2 WHERE package_id = :id"
                        ),
                        {"id": ids[status]},
                    ).rowcount
                    == 0,
                    f"{status} details update denied",
                )
                denied(
                    connection,
                    INSERT,
                    {"id": ids[f"{status}_empty"]},
                    f"{status} insert denied",
                )

        check(not visible(public, draft), "Public cannot see draft details")
        check(visible(public, ids["published"]), "Public can see published details")
        check(
            not visible(public, ids["archived"]), "Public cannot see archived details"
        )

        with public.begin() as connection:
            check(
                connection.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_app",
                "Public database role",
            )
            denied(
                connection,
                INSERT,
                {"id": ids["published_empty"]},
                "Public INSERT denied",
            )
            denied(
                connection,
                "UPDATE app.package_details SET version = 2 WHERE package_id = :id",
                {"id": ids["published"]},
                "Public UPDATE denied",
            )
            denied(
                connection,
                "DELETE FROM app.package_details WHERE package_id = :id",
                {"id": ids["published"]},
                "Public DELETE denied",
            )
            denied(
                connection,
                TRANSITION,
                {"id": draft, "expected": "draft", "target": "published"},
                "Public lifecycle denied",
            )

        with staff.begin() as connection:
            move(connection, draft, "draft", "published")
            move(connection, draft, "draft", "archived", False)
            check(
                connection.execute(
                    text(
                        "SELECT published_at IS NOT NULL FROM app.packages WHERE id = :id"
                    ),
                    {"id": draft},
                ).scalar_one(),
                "Publish timestamp assigned",
            )
        check(visible(public, draft), "Published fixture now publicly visible")
        with staff.begin() as connection:
            move(connection, draft, "published", "draft")
            check(
                connection.execute(
                    text(
                        "SELECT published_at IS NULL FROM app.packages WHERE id = :id"
                    ),
                    {"id": draft},
                ).scalar_one(),
                "Draft publication timestamp removed",
            )
        check(not visible(public, draft), "Unpublished fixture hidden")
        with staff.begin() as connection:
            move(connection, draft, "draft", "archived")
            move(connection, draft, "archived", "published", False)
            move(connection, draft, "archived", "draft")
        check(not visible(public, draft), "Restored draft remains hidden")
    finally:
        try:
            if created:
                with migration.begin() as connection:
                    for package_id in ids.values():
                        connection.execute(
                            text(
                                "DELETE FROM app.package_details WHERE package_id = :id"
                            ),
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
    print("ALL PACKAGE EDITOR SECURITY CHECKS PASSED")


if __name__ == "__main__":
    main()
