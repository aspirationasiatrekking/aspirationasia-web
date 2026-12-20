from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.api.v1.admin_packages import router
from app.db.session import get_staff_db
from app.security.dependencies import get_current_staff

PACKAGE_ID = uuid4()
URL = f"/api/v1/admin/packages/{PACKAGE_ID}"

PAYLOAD = {
    "title": "Updated Everest Trek",
    "duration_value": 12,
}


@pytest.fixture
def update_client():
    application = FastAPI()
    application.include_router(router)

    db = MagicMock()

    staff = SimpleNamespace(
        permissions=frozenset(
            {
                "admin.access",
                "packages.read",
                "packages.update",
            }
        )
    )

    now = datetime.now(UTC)

    package = {
        "id": PACKAGE_ID,
        "title": "Updated Everest Trek",
        "slug": "original-everest-trek",
        "duration_value": 12,
        "duration_unit": "days",
        "status": "draft",
        "created_at": now,
        "updated_at": now,
        "published_at": None,
    }

    db.execute.return_value.scalar_one_or_none.return_value = package

    db.execute.return_value.mappings.return_value.one_or_none.return_value = package

    application.dependency_overrides[get_current_staff] = lambda: staff

    application.dependency_overrides[get_staff_db] = lambda: db

    with TestClient(application) as client:
        yield client, db, staff

    application.dependency_overrides.clear()


def test_get_package(update_client):
    client, _db, _staff = update_client

    response = client.get(URL)

    assert response.status_code == 200
    assert response.json()["id"] == str(PACKAGE_ID)


def test_update_draft(update_client):
    client, db, _staff = update_client

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 200

    data = response.json()

    assert data["title"] == PAYLOAD["title"]
    assert data["duration_value"] == 12
    assert data["slug"] == "original-everest-trek"
    assert data["status"] == "draft"

    db.commit.assert_called_once()


def test_read_permission_required(update_client):
    client, db, staff = update_client

    staff.permissions = frozenset({"admin.access"})

    response = client.get(URL)

    assert response.status_code == 403

    db.execute.assert_not_called()


def test_update_permission_required(update_client):
    client, db, staff = update_client

    staff.permissions = frozenset(
        {
            "admin.access",
            "packages.read",
        }
    )

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 403

    db.execute.assert_not_called()
    db.commit.assert_not_called()


def test_package_not_found(update_client):
    client, db, _staff = update_client

    db.execute.return_value.scalar_one_or_none.return_value = None

    response = client.get(URL)

    assert response.status_code == 404


def test_update_missing_package(update_client):
    client, db, _staff = update_client

    db.execute.return_value.mappings.return_value.one_or_none.return_value = None

    db.execute.return_value.scalar_one_or_none.return_value = None

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 404

    db.commit.assert_not_called()
    db.rollback.assert_called_once()


@pytest.mark.parametrize("status", ["published", "archived"])
def test_non_draft_update_denied(update_client, status):
    client, db, _staff = update_client

    db.execute.return_value.mappings.return_value.one_or_none.return_value = None

    db.execute.return_value.scalar_one_or_none.return_value = SimpleNamespace(
        status=status
    )

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 409

    db.commit.assert_not_called()
    db.rollback.assert_called_once()


@pytest.mark.parametrize(
    "payload",
    [
        {"title": "", "duration_value": 10},
        {"title": "   ", "duration_value": 10},
        {"title": "Everest", "duration_value": 0},
        {"title": "Everest", "duration_value": 366},
        {"title": "Everest", "duration_value": "10"},
        {**PAYLOAD, "status": "published"},
        {**PAYLOAD, "slug": "modified-slug"},
        {**PAYLOAD, "published_at": None},
    ],
)
def test_invalid_update_payload(update_client, payload):
    client, db, _staff = update_client

    response = client.put(URL, json=payload)

    assert response.status_code == 422

    db.execute.assert_not_called()
    db.commit.assert_not_called()


def test_invalid_package_id(update_client):
    client, _db, _staff = update_client

    response = client.put(
        "/api/v1/admin/packages/invalid-id",
        json=PAYLOAD,
    )

    assert response.status_code == 422


def test_duration_cannot_exclude_existing_itinerary(update_client):
    client, db, _staff = update_client
    original = Exception("constraint")
    original.diag = SimpleNamespace(
        constraint_name="ck_package_duration_covers_itinerary"
    )
    db.execute.side_effect = IntegrityError("UPDATE", {}, original)
    response = client.put(URL, json=PAYLOAD)
    assert response.status_code == 409
    assert response.json()["detail"] == (
        "Remove itinerary days before reducing package duration."
    )
    db.rollback.assert_called_once()
