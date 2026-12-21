"""Read-only checks of homepage role grants and public media visibility."""

from sqlalchemy import text

from app.db.engine import get_engine, get_staff_engine
from app.schemas.homepage import HomepageConfig


def verify() -> None:
    public_engine = get_engine()
    staff_engine = get_staff_engine()
    try:
        with staff_engine.connect() as staff:
            assert (
                staff.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_staff"
            )
            row = staff.execute(
                text("SELECT draft, published FROM app.homepage WHERE id = 1")
            ).one()
            HomepageConfig.model_validate(row.draft)
            published = HomepageConfig.model_validate(row.published)
            print("PASS: staff can read draft and published configuration")
        with public_engine.connect() as public:
            assert (
                public.execute(text("SELECT current_user")).scalar_one()
                == "aspiration_app"
            )
            for column in ("draft", "version"):
                assert not public.execute(
                    text(
                        "SELECT has_column_privilege(current_user, 'app.homepage', :column, 'SELECT')"
                    ),
                    {"column": column},
                ).scalar_one()
            for table in ("homepage", "homepage_media"):
                for permission in ("INSERT", "UPDATE", "DELETE"):
                    assert not public.execute(
                        text(
                            "SELECT has_table_privilege(current_user, :table, :permission)"
                        ),
                        {"table": "app." + table, "permission": permission},
                    ).scalar_one()
            public_config = public.execute(
                text("SELECT published FROM app.homepage WHERE id = 1")
            ).scalar_one()
            assert HomepageConfig.model_validate(public_config) == published
            visible = set(
                public.execute(text("SELECT id FROM app.homepage_media")).scalars()
            )
            assert visible <= published.media_ids()
            print("PASS: public role cannot read draft or mutate homepage")
            print("PASS: only published image references are readable")
        print("ALL HOMEPAGE SECURITY CHECKS PASSED")
    finally:
        public_engine.dispose()
        staff_engine.dispose()


if __name__ == "__main__":
    verify()
