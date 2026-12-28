import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.api.v1.operations import router
from app.db.session import get_staff_db
from app.schemas.operations import EmployeeLink, SuperAdminAssignment
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal

PERMISSIONS = frozenset({"staff.read", "staff.manage", "roles.manage"})
PAYLOAD = {
    "auth_user_id": "00db8e9a-b20d-4093-ae21-5da1f944c4ac",
    "email": "adhikari.jagdish5200@gmail.com",
    "name": "Jagdish Adhikari",
}


def assignment_client(permissions=PERMISSIONS, *, is_super_admin=True, db=None):
    app = FastAPI()
    app.include_router(router)
    if db is None:
        db = MagicMock()
        db.scalar.side_effect = [is_super_admin, True]
    staff = StaffPrincipal(
        uuid4(),
        uuid4(),
        "Current Super Admin",
        "admin@example.com",
        permissions,
    )
    app.dependency_overrides[get_staff_db] = lambda: db
    app.dependency_overrides[get_current_staff] = lambda: staff
    return TestClient(app), db


def test_super_admin_assignment_schema_has_no_role_parameter():
    payload = SuperAdminAssignment.model_validate_json(json.dumps(PAYLOAD))
    assert payload.email == PAYLOAD["email"]

    with pytest.raises(ValueError):
        SuperAdminAssignment.model_validate_json(
            json.dumps({**PAYLOAD, "role": "employee"})
        )


def test_ordinary_employee_link_cannot_assign_super_admin():
    with pytest.raises(ValueError):
        EmployeeLink.model_validate_json(json.dumps({**PAYLOAD, "role": "super_admin"}))


def test_assignment_endpoint_rejects_a_role_in_the_request_body():
    client, db = assignment_client()

    response = client.post(
        "/api/v1/admin/operations/super-admin/assign",
        json={**PAYLOAD, "role": "employee"},
    )

    assert response.status_code == 422
    assert db.scalar.call_count == 2
    db.commit.assert_not_called()


def test_super_admin_with_permissions_assigns_confirmed_existing_identity():
    staff_id = uuid4()
    db = MagicMock()
    client, db = assignment_client(db=db)
    db.scalar.side_effect = [True, True, staff_id]

    response = client.post("/api/v1/admin/operations/super-admin/assign", json=PAYLOAD)

    assert response.status_code == 201
    assert response.json() == {"status": "assigned"}
    assert response.headers["Cache-Control"] == "private, no-store"
    statement, values = db.scalar.call_args.args
    assert "app.assign_super_admin" in str(statement)
    assert isinstance(values["actor"], UUID)
    assert set(values) == {"actor", "auth_id", "email", "name"}
    assert values["auth_id"] == UUID(PAYLOAD["auth_user_id"])
    assert values["email"] == PAYLOAD["email"]
    assert values["name"] == PAYLOAD["name"]
    db.commit.assert_called_once()
    db.rollback.assert_not_called()


@pytest.mark.parametrize(
    "permissions",
    [
        frozenset({"staff.read", "staff.manage"}),
        frozenset({"staff.read", "roles.manage"}),
        frozenset({"staff.manage", "roles.manage"}),
    ],
)
def test_user_without_any_required_permission_is_denied(permissions):
    client, db = assignment_client(permissions)

    response = client.post("/api/v1/admin/operations/super-admin/assign", json=PAYLOAD)

    assert response.status_code == 403
    db.scalar.assert_not_called()
    db.commit.assert_not_called()


def test_manager_with_all_staff_permissions_is_denied_without_super_admin_role():
    client, db = assignment_client(is_super_admin=False)

    response = client.post("/api/v1/admin/operations/super-admin/assign", json=PAYLOAD)

    assert response.status_code == 403
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    ("sqlstate", "status"),
    [
        pytest.param("23514", 422, id="unconfirmed-user"),
        pytest.param("23514", 422, id="anonymous-user"),
        pytest.param("23514", 422, id="uid-email-mismatch"),
        pytest.param("23505", 409, id="duplicate-uid"),
        pytest.param("23505", 409, id="duplicate-email"),
        pytest.param("23505", 409, id="existing-super-admin"),
    ],
)
def test_database_rejects_invalid_or_duplicate_target(sqlstate, status):
    db = MagicMock()
    db.scalar.side_effect = [
        True,
        True,
        IntegrityError("statement", {}, SimpleNamespace(sqlstate=sqlstate)),
    ]
    client, db = assignment_client(db=db)

    response = client.post("/api/v1/admin/operations/super-admin/assign", json=PAYLOAD)

    assert response.status_code == status
    assert PAYLOAD["email"] not in response.text
    assert PAYLOAD["auth_user_id"] not in response.text
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_super_admin_assignment_requires_installed_auth_guard():
    client, db = assignment_client()
    db.scalar.side_effect = [True, False]

    response = client.get("/api/v1/admin/operations/super-admin/eligibility")

    assert response.status_code == 503
    db.commit.assert_not_called()


def test_assignment_database_function_is_atomic_and_serialized():
    migration = (
        Path(__file__).parents[1]
        / "migrations"
        / "versions"
        / "e6f4a1b29d07_assign_super_admin.py"
    ).read_text(encoding="utf-8")
    function = migration.split("CREATE FUNCTION app.assign_super_admin", 1)[1]

    assert "pg_advisory_xact_lock(83241001)" in function
    assert "app_auth_guard.staff_identity_matches(auth_id, email_value)" in function
    assert "r.code = 'super_admin'" in function
    assert "INSERT INTO app.staff_accounts" in function
    assert "INSERT INTO app.staff_roles" in function
    assert "INSERT INTO app.operations_audit" in function
    assert "UPDATE app.staff_accounts" not in function
    assert "DELETE FROM app.staff_roles" not in function
    assert (
        "GRANT EXECUTE ON FUNCTION app.assign_super_admin(uuid,uuid,text,text)"
        in migration
    )
    guard = (
        Path(__file__).parents[1] / "sql" / "setup_staff_operations_guard.sql"
    ).read_text(encoding="utf-8")
    assert "email_confirmed_at IS NOT NULL" in guard
    assert "NOT coalesce(u.is_anonymous,false)" in guard


def test_database_function_assigns_only_super_admin_and_does_not_mutate_existing():
    migration = (
        Path(__file__).parents[1]
        / "migrations"
        / "versions"
        / "e6f4a1b29d07_assign_super_admin.py"
    ).read_text(encoding="utf-8")
    function = migration.split("CREATE FUNCTION app.assign_super_admin", 1)[1]

    assert "WHERE code = 'super_admin'" in function
    assert "VALUES (result, assigned_role)" in function
    assert "UPDATE app.staff_accounts" not in function
    assert "DELETE FROM app.staff_roles" not in function
    assert "actor, 'super_admin.assign', result" in function
