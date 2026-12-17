from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.packages import get_package_service, router
from app.services.package import PackageService


@pytest.fixture
def detail_client():
    application = FastAPI()
    application.include_router(router)

    repository = MagicMock()
    service = PackageService(repository)

    package = SimpleNamespace(
        id=uuid4(),
        title="Everest Base Camp Trek",
        slug="everest-test-trek",
        duration_value=10,
        duration_unit="days",
        published_at=datetime.now(UTC),
        status="published",
    )

    content = SimpleNamespace(
        package_id=package.id,
        short_description="Explore the Himalayas.",
        trip_facts=[
            {
                "icon": "globe",
                "label": "Destination",
                "value": "Nepal",
            }
        ],
        overview={
            "type": "doc",
            "content": [{"type": "paragraph"}],
        },
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )

    repository.get_published_detail_by_slug.return_value = (
        package,
        content,
    )

    application.dependency_overrides[get_package_service] = lambda: service

    with TestClient(application) as client:
        yield client, repository, package

    application.dependency_overrides.clear()


def test_package_detail(detail_client):
    client, _repository, _package = detail_client

    response = client.get("/packages/everest-test-trek/detail")

    assert response.status_code == 200

    data = response.json()

    assert data["title"] == "Everest Base Camp Trek"

    assert data["content"]["trip_facts"][0]["value"] == "Nepal"


def test_package_without_content(detail_client):
    client, repository, package = detail_client

    repository.get_published_detail_by_slug.return_value = (
        package,
        None,
    )

    response = client.get("/packages/everest-test-trek/detail")

    assert response.status_code == 200
    assert response.json()["content"] is None


def test_package_detail_not_found(detail_client):
    client, repository, _package = detail_client

    repository.get_published_detail_by_slug.return_value = None

    response = client.get("/packages/missing-package/detail")

    assert response.status_code == 404


def test_public_content_fields(detail_client):
    client, _repository, _package = detail_client

    response = client.get("/packages/everest-test-trek/detail")

    data = response.json()

    assert "status" not in data

    assert set(data["content"]) == {
        "short_description",
        "trip_facts",
        "overview",
    }


def test_invalid_slug(detail_client):
    client, repository, _package = detail_client

    response = client.get("/packages/INVALID/detail")

    assert response.status_code == 422

    repository.get_published_detail_by_slug.assert_not_called()
