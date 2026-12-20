from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.v1 import package_inclusions
from app.db.session import get_db, get_staff_db
from app.schemas.package_inclusions import (
    PackageInclusionsAdmin,
    PackageInclusionsPublic,
)
from app.security.dependencies import get_current_staff
from app.services.package_inclusions import InclusionsConflictError
from app.services.package_update import PackageNotFoundError

PACKAGE_ID = uuid4()
URL = f"/api/v1/admin/packages/{PACKAGE_ID}/inclusions"
PUBLIC_URL = "/api/v1/packages/test-trip/inclusions"
PAYLOAD = {
    "version": 0,
    "inclusions": [{"title": "Hotel", "items": ["Room"]}],
    "exclusions": [],
}


@pytest.fixture
def client_setup(monkeypatch):
    application = FastAPI()
    application.include_router(package_inclusions.admin_router)
    application.include_router(package_inclusions.public_router)
    db = Mock()
    permissions = {"packages.read", "packages.update"}
    application.dependency_overrides[get_current_staff] = lambda: SimpleNamespace(
        permissions=permissions
    )
    application.dependency_overrides[get_staff_db] = lambda: db
    application.dependency_overrides[get_db] = lambda: db
    admin = Mock(
        return_value=PackageInclusionsAdmin(
            package_id=PACKAGE_ID, updated_at=None, **PAYLOAD
        )
    )
    save = Mock(
        return_value=PackageInclusionsAdmin(
            package_id=PACKAGE_ID,
            version=1,
            updated_at=None,
            inclusions=PAYLOAD["inclusions"],
            exclusions=[],
        )
    )
    public = Mock(
        return_value=PackageInclusionsPublic(
            inclusions=PAYLOAD["inclusions"], exclusions=[]
        )
    )
    monkeypatch.setattr(package_inclusions, "read_admin", admin)
    monkeypatch.setattr(package_inclusions, "save_admin", save)
    monkeypatch.setattr(package_inclusions, "read_public", public)
    with TestClient(application) as client:
        yield client, permissions, save, public, application


def test_read_and_save(client_setup):
    client, _, save, _, _ = client_setup
    response = client.get(URL)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    response = client.put(URL, json=PAYLOAD)
    assert response.status_code == 200
    assert response.json()["version"] == 1
    save.assert_called_once()
    assert save.call_args.args[2].version == 0


def test_permission_required(client_setup):
    client, permissions, save, _, _ = client_setup
    permissions.remove("packages.update")
    assert client.get(URL).status_code == 200
    assert client.put(URL, json=PAYLOAD).status_code == 403
    save.assert_not_called()
    permissions.remove("packages.read")
    assert client.get(URL).status_code == 403


def test_auth_required(client_setup):
    client, _, save, _, application = client_setup

    def reject():
        raise HTTPException(401, "Authentication required.")

    application.dependency_overrides[get_current_staff] = reject
    assert client.put(URL, json=PAYLOAD).status_code == 401
    save.assert_not_called()


def test_invalid_payload(client_setup):
    client, _, save, _, _ = client_setup
    assert client.put(URL, json={**PAYLOAD, "version": "0"}).status_code == 422
    assert (
        client.put(
            URL, content=b"{", headers={"content-type": "application/json"}
        ).status_code
        == 422
    )
    assert (
        client.put(
            URL, content=b"x", headers={"content-type": "text/plain"}
        ).status_code
        == 415
    )
    save.assert_not_called()


def test_body_limit(client_setup):
    client, _, save, _, _ = client_setup
    body = b"x" * (package_inclusions.MAX_BODY + 1)
    assert (
        client.put(
            URL, content=body, headers={"content-type": "application/json"}
        ).status_code
        == 413
    )
    save.assert_not_called()


def test_conflict(client_setup):
    client, _, save, _, _ = client_setup
    save.side_effect = InclusionsConflictError(
        "Inclusions changed elsewhere. Refresh before saving."
    )
    response = client.put(URL, json=PAYLOAD)
    assert response.status_code == 409


def test_public_fields(client_setup):
    client, _, _, _, _ = client_setup
    response = client.get(PUBLIC_URL)
    assert response.status_code == 200
    assert set(response.json()) == {"inclusions", "exclusions"}
    assert response.headers["cache-control"] == "no-store"


def test_unpublished_not_found(client_setup):
    client, _, _, public, _ = client_setup
    public.side_effect = PackageNotFoundError("Package not found.")
    assert client.get(PUBLIC_URL).status_code == 404
