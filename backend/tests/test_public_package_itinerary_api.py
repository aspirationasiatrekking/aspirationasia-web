from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1 import public_package_itinerary
from app.db.session import get_db
from app.schemas.package_itinerary import (
    ItineraryAdminList,
    ItineraryDayAdmin,
    ItineraryDayCreate,
    ItineraryImageAdmin,
)
from app.services.media_storage import get_media_storage
from app.services.package_itinerary import ItineraryNotFoundError


@pytest.fixture
def public_setup(monkeypatch):
    app = FastAPI()
    app.include_router(public_package_itinerary.router)
    db = Mock()
    storage = Mock()
    repo = Mock()
    service = Mock()
    monkeypatch.setattr(public_package_itinerary, "PackageRepository", lambda _: repo)
    monkeypatch.setattr(
        public_package_itinerary, "PackageItineraryService", lambda *_: service
    )
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_media_storage] = lambda: storage
    package_id, day_id, image_id = uuid4(), uuid4(), uuid4()
    repo.get_published_by_slug.return_value.id = package_id
    now = datetime.now(UTC)
    image = ItineraryImageAdmin(
        id=image_id,
        itinerary_day_id=day_id,
        position=0,
        alt_text="View",
        width=10,
        height=10,
        size_bytes=4,
        created_at=now,
        updated_at=now,
    )
    day = ItineraryDayAdmin(
        id=day_id,
        package_id=package_id,
        day_number=1,
        **ItineraryDayCreate(title="Arrival").model_dump(),
        created_at=now,
        updated_at=now,
        images=[image],
    )
    service.list_itinerary.return_value = ItineraryAdminList(
        package_id=package_id,
        duration_value=3,
        items=[day],
    )
    service.get_image_file.return_value = b"webp"
    with TestClient(app) as client:
        yield client, repo, service, package_id, day_id, image_id


def test_public_fields(public_setup):
    client, _, _, _, _, _ = public_setup
    result = client.get("/api/v1/packages/test-trip/itinerary")
    assert result.status_code == 200
    day = result.json()["items"][0]
    assert "package_id" not in day
    assert "created_at" not in day
    assert set(day["images"][0]) == {"id", "position", "alt_text", "width", "height"}


def test_unpublished_package(public_setup):
    client, repo, service, _, day_id, image_id = public_setup
    repo.get_published_by_slug.return_value = None
    base = "/api/v1/packages/test-trip/itinerary"
    assert client.get(base).status_code == 404
    assert client.get(f"{base}/{day_id}/images/{image_id}/file").status_code == 404
    service.list_itinerary.assert_not_called()
    service.get_image_file.assert_not_called()


def test_image_scope(public_setup):
    client, _, service, package_id, day_id, image_id = public_setup
    service.get_image_file.side_effect = ItineraryNotFoundError("Image not found.")
    assert (
        client.get(
            f"/api/v1/packages/test-trip/itinerary/{day_id}/images/{image_id}/file"
        ).status_code
        == 404
    )
    service.get_image_file.assert_called_once_with(package_id, day_id, image_id)
