from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.api.v1.packages import get_package_service
from app.main import app
from app.models import Package
from app.repositories.package import PackageRepository
from app.services.package import PackageService


@pytest.fixture
def sample_package():
    return Package(
        id=UUID("550e8400-e29b-41d4-a716-446655440000"),
        title="Everest Base Camp Trek - 10 Days",
        slug="everest-base-camp-trek-10-days",
        duration_value=10,
        duration_unit="days",
        status="published",
        published_at=datetime(2026, 12, 16, tzinfo=UTC),
    )


@pytest.fixture
def api_client(sample_package):
    repository = Mock(spec=PackageRepository)

    repository.list_published.return_value = [sample_package]

    repository.get_published_by_slug.return_value = sample_package

    service = PackageService(repository)

    app.dependency_overrides[get_package_service] = lambda: service

    try:
        with TestClient(app) as client:
            yield client, repository
    finally:
        app.dependency_overrides.pop(
            get_package_service,
            None,
        )


def test_list_packages(api_client):
    client, repository = api_client

    response = client.get("/api/v1/packages")

    assert response.status_code == 200

    packages = response.json()

    assert len(packages) == 1
    assert packages[0]["duration_value"] == 10
    assert packages[0]["slug"] == ("everest-base-camp-trek-10-days")

    repository.list_published.assert_called_once_with(
        limit=20,
        offset=0,
    )


def test_get_package(api_client):
    client, repository = api_client

    response = client.get("/api/v1/packages/everest-base-camp-trek-10-days")

    assert response.status_code == 200

    package = response.json()

    assert package["duration_unit"] == "days"
    assert package["duration_value"] == 10

    repository.get_published_by_slug.assert_called_once_with(
        "everest-base-camp-trek-10-days"
    )


def test_package_not_found(api_client):
    client, repository = api_client

    repository.get_published_by_slug.return_value = None

    response = client.get("/api/v1/packages/nonexistent-package")

    assert response.status_code == 404
    assert response.json() == {"detail": "Package not found."}


def test_empty_package_list(api_client):
    client, repository = api_client

    repository.list_published.return_value = []

    response = client.get("/api/v1/packages")

    assert response.status_code == 200
    assert response.json() == []


def test_pagination(api_client):
    client, repository = api_client

    response = client.get("/api/v1/packages?limit=5&offset=10")

    assert response.status_code == 200

    repository.list_published.assert_called_once_with(
        limit=5,
        offset=10,
    )


@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=101",
        "offset=-1",
        "limit=invalid",
    ],
)
def test_invalid_pagination(api_client, query):
    client, repository = api_client

    response = client.get(f"/api/v1/packages?{query}")

    assert response.status_code == 422

    repository.list_published.assert_not_called()


def test_invalid_slug(api_client):
    client, repository = api_client

    response = client.get("/api/v1/packages/INVALID_SLUG")

    assert response.status_code == 422

    repository.get_published_by_slug.assert_not_called()


def test_public_response_fields(api_client):
    client, _ = api_client

    response = client.get("/api/v1/packages/everest-base-camp-trek-10-days")

    assert response.status_code == 200

    assert set(response.json()) == {
        "id",
        "title",
        "slug",
        "duration_value",
        "duration_unit",
        "published_at",
    }
