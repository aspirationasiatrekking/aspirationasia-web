from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.admin_package_content import router
from app.db.session import get_staff_db
from app.security.dependencies import get_current_staff

PACKAGE_ID = uuid4()

URL = f"/api/v1/admin/packages/{PACKAGE_ID}/content"

PAYLOAD = {
    "short_description": "Explore the Himalayas.",
    "trip_facts": [
        {
            "icon": "globe",
            "label": "Destination",
            "value": "Nepal",
        }
    ],
    "overview": {
        "type": "doc",
        "content": [{"type": "paragraph"}],
    },
}


@pytest.fixture
def content_client():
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

    package = SimpleNamespace(
        id=PACKAGE_ID,
        status="draft",
    )

    now = datetime.now(UTC)

    content = {
        **PAYLOAD,
        "package_id": PACKAGE_ID,
        "created_at": now,
        "updated_at": now,
    }

    db.execute.return_value.scalar_one_or_none.return_value = package

    db.execute.return_value.mappings.return_value.one.return_value = content

    application.dependency_overrides[get_current_staff] = lambda: staff

    application.dependency_overrides[get_staff_db] = lambda: db

    with TestClient(application) as client:
        yield client, db, staff, package, content

    application.dependency_overrides.clear()


def test_new_package_has_empty_content(content_client):
    client, db, _staff, package, _content = content_client

    db.execute.return_value.scalar_one_or_none.side_effect = [
        package,
        None,
    ]

    response = client.get(URL)

    assert response.status_code == 200

    data = response.json()

    assert data["short_description"] == ""
    assert data["trip_facts"] == []
    assert data["updated_at"] is None

    db.commit.assert_not_called()


def test_get_existing_content(content_client):
    client, db, _staff, package, content = content_client

    db.execute.return_value.scalar_one_or_none.side_effect = [
        package,
        content,
    ]

    response = client.get(URL)

    assert response.status_code == 200
    assert response.json()["trip_facts"][0]["value"] == "Nepal"


def test_save_content(content_client):
    client, db, _staff, _package, _content = content_client

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 200

    assert response.json()["short_description"] == (PAYLOAD["short_description"])

    db.commit.assert_called_once()


def test_read_permission_required(content_client):
    client, db, staff, _package, _content = content_client

    staff.permissions = frozenset({"admin.access"})

    response = client.get(URL)

    assert response.status_code == 403

    db.execute.assert_not_called()


def test_update_permission_required(content_client):
    client, db, staff, _package, _content = content_client

    staff.permissions = frozenset(
        {
            "admin.access",
            "packages.read",
        }
    )

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 403

    db.execute.assert_not_called()


@pytest.mark.parametrize("status", ["published", "archived"])
def test_protected_package_content(content_client, status):
    client, db, _staff, package, _content = content_client

    package.status = status

    response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 409

    db.commit.assert_not_called()
    db.rollback.assert_called_once()


@pytest.mark.parametrize("method", ["GET", "PUT"])
def test_package_not_found(content_client, method):
    client, db, _staff, _package, _content = content_client

    db.execute.return_value.scalar_one_or_none.return_value = None

    if method == "GET":
        response = client.get(URL)
    else:
        response = client.put(URL, json=PAYLOAD)

    assert response.status_code == 404

    db.commit.assert_not_called()


def test_invalid_description(content_client):
    client, db, _staff, _package, _content = content_client

    payload = {
        **PAYLOAD,
        "short_description": "word " * 81,
    }

    response = client.put(URL, json=payload)

    assert response.status_code == 422

    db.commit.assert_not_called()


def test_database_failure_rolls_back(content_client):
    client, db, _staff, _package, _content = content_client

    db.execute.return_value.mappings.return_value.one.side_effect = RuntimeError(
        "Database unavailable"
    )

    with pytest.raises(RuntimeError):
        client.put(URL, json=PAYLOAD)

    db.commit.assert_not_called()
    db.rollback.assert_called_once()
