from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.admin_packages import router
from app.db.session import get_staff_db
from app.repositories.admin_package import AdminPackageRepository
from app.security.dependencies import get_current_staff


@pytest.fixture
def admin_client(monkeypatch):
    test_app = FastAPI()
    test_app.include_router(router)

    staff = SimpleNamespace(
        permissions=frozenset(
            {
                "admin.access",
                "packages.read",
            }
        )
    )

    repository = Mock(spec=AdminPackageRepository)

    package = SimpleNamespace(
        id=uuid4(),
        title="Everest Base Camp Trek",
        slug="everest-base-camp-trek",
        duration_value=10,
        duration_unit="days",
        status="draft",
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
        published_at=None,
    )

    repository.list_packages.return_value = (
        [package],
        1,
    )

    monkeypatch.setattr(
        "app.api.v1.admin_packages.AdminPackageRepository",
        lambda db: repository,
    )

    test_app.dependency_overrides[get_current_staff] = lambda: staff

    test_app.dependency_overrides[get_staff_db] = lambda: Mock()

    with TestClient(test_app) as client:
        yield client, staff, repository


def test_list_admin_packages(admin_client):
    client, _, repository = admin_client

    response = client.get("/api/v1/admin/packages")

    assert response.status_code == 200

    data = response.json()

    assert data["total"] == 1
    assert data["limit"] == 20
    assert data["offset"] == 0

    assert len(data["items"]) == 1
    assert data["items"][0]["status"] == "draft"

    assert response.headers["cache-control"] == ("private, no-store")

    repository.list_packages.assert_called_once_with(
        limit=20,
        offset=0,
        status=None,
        search=None,
    )


def test_package_filters_and_pagination(admin_client):
    client, _, repository = admin_client

    response = client.get(
        "/api/v1/admin/packages",
        params={
            "status": "draft",
            "search": "everest",
            "limit": 10,
            "offset": 5,
        },
    )

    assert response.status_code == 200

    repository.list_packages.assert_called_once_with(
        limit=10,
        offset=5,
        status="draft",
        search="everest",
    )


def test_missing_package_permission(admin_client):
    client, staff, repository = admin_client

    staff.permissions = frozenset({"admin.access"})

    response = client.get("/api/v1/admin/packages")

    assert response.status_code == 403

    assert response.json() == {"detail": "Package read permission required."}

    repository.list_packages.assert_not_called()


def test_empty_package_list(admin_client):
    client, _, repository = admin_client

    repository.list_packages.return_value = (
        [],
        0,
    )

    response = client.get("/api/v1/admin/packages")

    assert response.status_code == 200

    assert response.json() == {
        "items": [],
        "total": 0,
        "limit": 20,
        "offset": 0,
    }


@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=101",
        "offset=-1",
        "limit=invalid",
        "status=deleted",
        "search=" + ("a" * 201),
    ],
)
def test_invalid_query_parameters(
    admin_client,
    query,
):
    client, _, repository = admin_client

    response = client.get(f"/api/v1/admin/packages?{query}")

    assert response.status_code == 422

    repository.list_packages.assert_not_called()


def test_active_package_filter(admin_client):
    client, _, repository = admin_client

    response = client.get(
        "/api/v1/admin/packages",
        params={"status": "active", "limit": 10, "offset": 10},
    )

    assert response.status_code == 200
    repository.list_packages.assert_called_once_with(
        limit=10,
        offset=10,
        status="active",
        search=None,
    )


def test_active_filter_applies_to_count_and_items():
    db = Mock()
    db.execute.return_value.scalar_one.return_value = 0
    db.scalars.return_value.all.return_value = []

    result = AdminPackageRepository(db).list_packages(status="active")

    assert result == ([], 0)
    count_statement = db.execute.call_args.args[0]
    list_statement = db.scalars.call_args.args[0]

    for statement in (count_statement, list_statement):
        compiled = statement.compile()
        assert "status IN" in str(compiled)
        assert ["draft", "published"] in compiled.params.values()
