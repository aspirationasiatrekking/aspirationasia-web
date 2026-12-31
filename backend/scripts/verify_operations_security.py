"""Read-only grant and guard checks; run after migration and auth guard setup."""

from sqlalchemy import text

from app.db.engine import get_engine, get_staff_engine


def verify() -> None:
    public_engine = get_engine()
    staff_engine = get_staff_engine()
    tables = (
        "customers",
        "bookings",
        "reservation_requests",
        "departure_capacity",
        "staff_access_cutoffs",
        "operations_audit",
        "customer_portal_profiles",
    )
    intake = (
        "app.submit_reservation_v2(uuid,text,text,text,text,text,date,integer,text)"
    )
    management = "app.manage_employee(uuid,uuid,uuid,text,text,text,text,timestamptz)"
    try:
        with public_engine.connect() as public, staff_engine.connect() as staff:
            assert public.scalar(text("SELECT current_user")) == "aspiration_app"
            assert staff.scalar(text("SELECT current_user")) == "aspiration_staff"
            for table in tables:
                for privilege in ("SELECT", "INSERT", "UPDATE", "DELETE"):
                    args = {"table": "app." + table, "privilege": privilege}
                    assert not public.scalar(
                        text(
                            "SELECT has_table_privilege(current_user,:table,:privilege)"
                        ),
                        args,
                    )
                    if privilege != "DELETE":
                        assert not public.scalar(
                            text(
                                "SELECT has_any_column_privilege(current_user,:table,:privilege)"
                            ),
                            args,
                        )
                assert public.scalar(
                    text(
                        "SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass(:table)"
                    ),
                    {"table": "app." + table},
                )
                assert not staff.scalar(
                    text("SELECT has_table_privilege(current_user,:table,'DELETE')"),
                    {"table": "app." + table},
                )
            print("PASS: operations tables use RLS and public has no direct PII access")
            assert public.scalar(
                text("SELECT has_function_privilege(current_user,:fn,'EXECUTE')"),
                {"fn": intake},
            )
            assert not public.scalar(
                text("SELECT has_function_privilege(current_user,:fn,'EXECUTE')"),
                {"fn": management},
            )
            assert staff.scalar(
                text("SELECT has_function_privilege(current_user,:fn,'EXECUTE')"),
                {"fn": management},
            )
            assert not staff.scalar(
                text("SELECT has_function_privilege(current_user,:fn,'EXECUTE')"),
                {"fn": intake},
            )
            for fn in (
                "app.customer_portal_read(uuid,text)",
                "app.customer_portal_save(uuid,text,text,text,text)",
                "app.public_departures(text)",
                "app_auth_guard.customer_session_email(uuid,uuid)",
            ):
                assert public.scalar(
                    text("SELECT has_function_privilege(current_user,:fn,'EXECUTE')"),
                    {"fn": fn},
                )
                assert not staff.scalar(
                    text("SELECT has_function_privilege(current_user,:fn,'EXECUTE')"),
                    {"fn": fn},
                )
            assert not public.scalar(
                text(
                    "SELECT has_function_privilege(current_user,'app.submit_reservation_request(uuid,text,text,text,text,text,date,integer,text)','EXECUTE')"
                )
            )
            assert staff.scalar(
                text(
                    "SELECT has_function_privilege(current_user,'app.manage_departure(uuid,date,integer,text,text)','EXECUTE')"
                )
            )
            assert not public.scalar(
                text(
                    "SELECT has_function_privilege(current_user,'app.manage_departure(uuid,date,integer,text,text)','EXECUTE')"
                )
            )
            assert (
                public.scalar(
                    text(
                        "SELECT app_auth_guard.customer_session_email(gen_random_uuid(),gen_random_uuid())"
                    )
                )
                is None
            )
            assert (
                public.scalar(
                    text("SELECT app.public_departures('nonexistent-security-check')")
                )
                == []
            )
            print("PASS: restricted function grants and customer guards")
            assert (
                staff.scalar(
                    text(
                        "SELECT app_auth_guard.staff_identity_matches(gen_random_uuid(),'invalid@example.invalid')"
                    )
                )
                is False
            )
            assert (
                staff.scalar(
                    text(
                        "SELECT app_auth_guard.is_staff_session_active(gen_random_uuid(),gen_random_uuid())"
                    )
                )
                is False
            )
            assert (
                staff.scalar(
                    text(
                        "SELECT position('staff_access_cutoffs' in pg_get_functiondef('app_auth_guard.is_staff_session_active(uuid,uuid)'::regprocedure))"
                    )
                )
                > 0
            )
            print("PASS: identity and session cutoff guards installed")
            assert (
                staff.scalar(
                    text(
                        "SELECT count(*) FROM pg_trigger WHERE tgname IN ('booking_transition_guard','departure_capacity_guard','protect_operational_departures') AND NOT tgisinternal AND tgenabled <> 'D'"
                    )
                )
                == 3
            )
            print("PASS: booking transition and capacity triggers installed")
        print("ALL OPERATIONS GRANT AND GUARD CHECKS PASSED")
    finally:
        public_engine.dispose()
        staff_engine.dispose()


if __name__ == "__main__":
    verify()
