from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.api.v1.admin_packages import router
from app.db.session import get_staff_db
from app.security.dependencies import get_current_staff
from app.services.package_creation import generate_slug


@pytest.fixture
def creation_client(monkeypatch):
    app = FastAPI()
    app.include_router(router)

    staff = SimpleNamespace(
        permissions=frozenset(
            {
                "admin.access",
                "packages.read",
                "packages.create",
            }
        )
    )

    db = Mock()
    repository = Mock()

    now = datetime.now(UTC)

    repository.create_draft.return_value = {
        "id": uuid4(),
        "title": "Everest Trek",
        "slug": "everest-trek",
        "duration_value": 10,
        "duration_unit": "days",
        "status": "draft",
        "created_at": now,
        "updated_at": now,
        "published_at": None,
    }

    monkeypatch.setattr(
        "app.services.package_creation.AdminPackageRepository",
        lambda db: repository,
    )

    app.dependency_overrides[get_current_staff] = lambda: staff

    app.dependency_overrides[get_staff_db] = lambda: db

    with TestClient(app) as client:
        yield client, staff, db, repository


def test_create_package(creation_client):
    client, _, db, repository = creation_client

    response = client.post(
        "/api/v1/admin/packages",
        json={
            "title": "  Everest Trek  ",
            "duration_value": 10,
        },
    )

    assert response.status_code == 201

    data = response.json()

    assert data["status"] == "draft"
    assert data["slug"] == "everest-trek"
    assert data["published_at"] is None

    repository.create_draft.assert_called_once_with(
        title="Everest Trek",
        slug="everest-trek",
        duration_value=10,
    )

    db.commit.assert_called_once()


def test_missing_creation_permission(creation_client):
    client, staff, db, repository = creation_client

    staff.permissions = frozenset({"admin.access", "packages.read"})

    response = client.post(
        "/api/v1/admin/packages",
        json={
            "title": "Everest Trek",
            "duration_value": 10,
        },
    )

    assert response.status_code == 403

    repository.create_draft.assert_not_called()
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    "payload",
    [
        {"title": "", "duration_value": 10},
        {"title": "   ", "duration_value": 10},
        {"title": "a" * 201, "duration_value": 10},
        {"title": "Everest", "duration_value": 0},
        {"title": "Everest", "duration_value": 366},
        {"title": "Everest", "duration_value": "10"},
        {
            "title": "Everest",
            "duration_value": 10,
            "status": "published",
        },
    ],
)
def test_invalid_package_creation(
    creation_client,
    payload,
):
    client, _, db, repository = creation_client

    response = client.post(
        "/api/v1/admin/packages",
        json=payload,
    )

    assert response.status_code == 422

    repository.create_draft.assert_not_called()
    db.commit.assert_not_called()


def test_duplicate_slug(creation_client):
    client, _, db, repository = creation_client

    class DuplicateError(Exception):
        sqlstate = "23505"

        diag = SimpleNamespace(constraint_name="uq_packages_slug")

    repository.create_draft.side_effect = IntegrityError(
        None,
        None,
        DuplicateError(),
    )

    response = client.post(
        "/api/v1/admin/packages",
        json={
            "title": "Everest Trek",
            "duration_value": 10,
        },
    )

    assert response.status_code == 409

    db.rollback.assert_called_once()
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("Everest Trek", "everest-trek"),
        ("Nepal & Bhutan", "nepal-bhutan"),
        ("Mt. KAILASH - 10 Days", "mt-kailash-10-days"),
    ],
)
def test_slug_generation(title, expected):
    assert generate_slug(title) == expected


def test_invalid_slug_title(creation_client):
    client, _, db, repository = creation_client

    response = client.post(
        "/api/v1/admin/packages",
        json={
            "title": "!!!",
            "duration_value": 10,
        },
    )

    assert response.status_code == 422

    repository.create_draft.assert_not_called()
    db.commit.assert_not_called()
