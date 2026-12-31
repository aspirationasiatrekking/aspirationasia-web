from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.db.session import get_staff_db
from app.main import app
from app.models import StaffAccount
from app.repositories.staff import StaffRepository
from app.security.jwt import (
    AuthenticationError,
    AuthenticationUnavailableError,
    JWTVerifier,
    VerifiedIdentity,
    get_jwt_verifier,
)


@pytest.fixture
def admin_client(monkeypatch):
    user_id = uuid4()
    staff_id = uuid4()

    verifier = Mock(spec=JWTVerifier)

    verifier.verify.return_value = VerifiedIdentity(
        user_id=user_id,
        session_id=uuid4(),
        aal="aal2",
    )

    repository = Mock(spec=StaffRepository)

    repository.get_active_by_auth_user_id.return_value = StaffAccount(
        id=staff_id,
        auth_user_id=user_id,
        display_name="Test Employee",
        email="employee@example.com",
        status="active",
    )

    repository.get_effective_permissions.return_value = frozenset(
        {
            "admin.access",
            "packages.read",
        }
    )
    repository.is_session_active.return_value = True

    monkeypatch.setattr(
        "app.security.dependencies.StaffRepository",
        lambda db: repository,
    )

    app.dependency_overrides[get_jwt_verifier] = lambda: verifier

    app.dependency_overrides[get_staff_db] = lambda: Mock()

    try:
        with TestClient(app) as client:
            yield client, verifier, repository

    finally:
        app.dependency_overrides.pop(
            get_jwt_verifier,
            None,
        )

        app.dependency_overrides.pop(
            get_staff_db,
            None,
        )


HEADERS = {"Authorization": "Bearer test-token"}


def test_missing_token(admin_client):
    client, verifier, repository = admin_client

    response = client.get("/api/v1/admin/me")

    assert response.status_code == 401

    verifier.verify.assert_not_called()
    repository.get_active_by_auth_user_id.assert_not_called()


def test_invalid_token(admin_client):
    client, verifier, repository = admin_client

    verifier.verify.side_effect = AuthenticationError()

    response = client.get(
        "/api/v1/admin/me",
        headers=HEADERS,
    )

    assert response.status_code == 401

    repository.get_active_by_auth_user_id.assert_not_called()


def test_authentication_unavailable(admin_client):
    client, verifier, _ = admin_client

    verifier.verify.side_effect = AuthenticationUnavailableError()

    response = client.get(
        "/api/v1/admin/me",
        headers=HEADERS,
    )

    assert response.status_code == 503


def test_mfa_required(admin_client):
    client, verifier, repository = admin_client

    verifier.verify.return_value = VerifiedIdentity(
        user_id=uuid4(),
        session_id=uuid4(),
        aal="aal1",
    )

    response = client.get(
        "/api/v1/admin/me",
        headers=HEADERS,
    )

    assert response.status_code == 403

    repository.get_active_by_auth_user_id.assert_not_called()


def test_no_active_staff_account(admin_client):
    client, _, repository = admin_client

    repository.get_active_by_auth_user_id.return_value = None

    response = client.get(
        "/api/v1/admin/me",
        headers=HEADERS,
    )

    assert response.status_code == 403

    repository.get_effective_permissions.assert_not_called()


def test_missing_admin_permission(admin_client):
    client, _, repository = admin_client

    repository.get_effective_permissions.return_value = frozenset({"packages.read"})

    response = client.get(
        "/api/v1/admin/me",
        headers=HEADERS,
    )

    assert response.status_code == 403


def test_authorized_staff(admin_client):
    client, _, _ = admin_client

    response = client.get(
        "/api/v1/admin/me",
        headers=HEADERS,
    )

    assert response.status_code == 200

    data = response.json()

    assert data["display_name"] == "Test Employee"
    assert data["email"] == "employee@example.com"
    assert data["permissions"] == [
        "admin.access",
        "packages.read",
    ]

    assert response.headers["Cache-Control"] == "no-store"


def test_revoked_session(admin_client):
    client, _verifier, repository = admin_client

    repository.is_session_active.return_value = False

    response = client.get(
        "/api/v1/admin/me",
        headers={
            "Authorization": "Bearer test-token",
        },
    )

    assert response.status_code == 401

    assert response.json() == {"detail": "Session expired or revoked."}

    repository.get_active_by_auth_user_id.assert_not_called()


def test_super_admin_assignment_rejects_unauthenticated_request(admin_client):
    client, verifier, repository = admin_client

    response = client.get(
        "/api/v1/admin/operations/super-admin/eligibility",
    )

    assert response.status_code == 401
    verifier.verify.assert_not_called()
    repository.get_active_by_auth_user_id.assert_not_called()


def test_super_admin_assignment_requires_mfa(admin_client):
    client, verifier, repository = admin_client
    verifier.verify.return_value = VerifiedIdentity(
        user_id=uuid4(),
        session_id=uuid4(),
        aal="aal1",
    )

    response = client.get(
        "/api/v1/admin/operations/super-admin/eligibility",
        headers=HEADERS,
    )

    assert response.status_code == 403
    repository.get_active_by_auth_user_id.assert_not_called()


def test_super_admin_assignment_rejects_revoked_session(admin_client):
    client, _verifier, repository = admin_client
    repository.is_session_active.return_value = False

    response = client.get(
        "/api/v1/admin/operations/super-admin/eligibility",
        headers=HEADERS,
    )

    assert response.status_code == 401
    repository.get_active_by_auth_user_id.assert_not_called()


def test_super_admin_assignment_rejects_inactive_staff_account(admin_client):
    client, _verifier, repository = admin_client
    repository.get_active_by_auth_user_id.return_value = None

    response = client.get(
        "/api/v1/admin/operations/super-admin/eligibility",
        headers=HEADERS,
    )

    assert response.status_code == 403
    repository.get_effective_permissions.assert_not_called()


def test_super_admin_assignment_requires_staff_permissions(admin_client):
    client, _verifier, _repository = admin_client

    response = client.get(
        "/api/v1/admin/operations/super-admin/eligibility",
        headers=HEADERS,
    )

    assert response.status_code == 403


def test_active_mfa_super_admin_can_assign_an_existing_auth_user(admin_client):
    from uuid import UUID

    client, verifier, repository = admin_client
    repository.get_effective_permissions.return_value = frozenset(
        {"admin.access", "staff.read", "staff.manage", "roles.manage"}
    )
    assigned_id = uuid4()
    db = Mock()
    db.scalar.side_effect = [True, True, assigned_id]
    app.dependency_overrides[get_staff_db] = lambda: db

    response = client.post(
        "/api/v1/admin/operations/super-admin/assign",
        headers=HEADERS,
        json={
            "auth_user_id": "00db8e9a-b20d-4093-ae21-5da1f944c4ac",
            "email": "adhikari.jagdish5200@gmail.com",
            "name": "Jagdish Adhikari",
        },
    )

    assert response.status_code == 201, response.text
    assert response.json() == {"status": "assigned"}
    assert verifier.verify.called
    repository.is_session_active.assert_called_once()
    statement, values = db.scalar.call_args.args
    assert "app.assign_super_admin" in str(statement)
    assert values["auth_id"] == UUID("00db8e9a-b20d-4093-ae21-5da1f944c4ac")
    db.commit.assert_called_once()
