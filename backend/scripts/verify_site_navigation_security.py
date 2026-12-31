"""Read-only verification of deployed navigation RLS and privileges."""

from sqlalchemy import text

from app.db.engine import get_engine, get_staff_engine


def verify() -> None:
    public_engine = get_engine()
    staff_engine = get_staff_engine()
    try:
        with staff_engine.connect() as db:
            assert (
                db.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_staff"
            )
            assert (
                db.execute(
                    text("SELECT count(*) FROM app.site_navigation")
                ).scalar_one()
                == 1
            )
            assert db.execute(
                text(
                    "SELECT has_column_privilege(current_user, 'app.site_navigation', 'config', 'UPDATE')"
                )
            ).scalar_one()
            assert not db.execute(
                text(
                    "SELECT has_table_privilege(current_user, 'app.site_navigation', 'DELETE')"
                )
            ).scalar_one()
            print("PASS: Staff configuration read/update only")
        with public_engine.connect() as db:
            assert (
                db.execute(text("SELECT current_user")).scalar_one() == "aspiration_app"
            )
            for privilege in ("SELECT", "INSERT", "UPDATE", "DELETE"):
                assert not db.execute(
                    text(
                        "SELECT has_table_privilege(current_user, 'app.site_navigation', :privilege)"
                    ),
                    {"privilege": privilege},
                ).scalar_one()
            assert db.execute(
                text("""
                SELECT has_function_privilege(current_user, 'app.public_navigation()', 'EXECUTE')
            """)
            ).scalar_one()
            projected = db.execute(text("SELECT app.public_navigation()")).scalar_one()
            assert all(group["enabled"] for group in projected["groups"])
            ids = set(projected["featured_ids"])
            for group in projected["groups"]:
                ids.update(group["package_ids"])
                for subgroup in group["subgroups"]:
                    ids.update(subgroup["package_ids"])
            visible = set(
                db.execute(
                    text("SELECT id::text FROM app.packages WHERE status = 'published'")
                ).scalars()
            )
            assert ids <= visible
            print("PASS: Public projection contains published assignments only")
            print("PASS: Public role cannot read raw navigation or mutate it")
        print("ALL SITE NAVIGATION SECURITY CHECKS PASSED")
    finally:
        public_engine.dispose()
        staff_engine.dispose()


if __name__ == "__main__":
    verify()
