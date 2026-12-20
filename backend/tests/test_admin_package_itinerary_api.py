from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.v1.admin_package_itinerary import get_itinerary_service, router
from app.schemas.package_itinerary import (
    ItineraryAdminList,
    ItineraryDayAdmin,
    ItineraryDayCreate,
    ItineraryImageAdmin,
)
from app.security.dependencies import get_current_staff
from app.services.package_itinerary import (
    ItineraryConflictError,
    ItineraryNotFoundError,
    PackageItineraryService,
)

PACKAGE = uuid4()
DAY = uuid4()
IMAGE = uuid4()
URL = f"/api/v1/admin/packages/{PACKAGE}/itinerary"


@pytest.fixture
def client_setup():
    app = FastAPI()
    app.include_router(router)
    service = Mock(spec=PackageItineraryService)
    permissions = {"packages.read", "packages.update"}
    app.dependency_overrides[get_current_staff] = lambda: SimpleNamespace(
        permissions=permissions
    )
    app.dependency_overrides[get_itinerary_service] = lambda: service
    now = datetime.now(UTC)
    day = ItineraryDayAdmin(
        id=DAY,
        package_id=PACKAGE,
        day_number=1,
        **ItineraryDayCreate(title="Arrival").model_dump(),
        created_at=now,
        updated_at=now,
        images=[],
    )
    image = ItineraryImageAdmin(
        id=IMAGE,
        itinerary_day_id=DAY,
        position=0,
        alt_text="",
        width=100,
        height=100,
        size_bytes=4,
        created_at=now,
        updated_at=now,
    )
    service.list_itinerary.return_value = ItineraryAdminList(
        package_id=PACKAGE,
        duration_value=3,
        items=[day],
    )
    service.reorder_days.return_value = service.list_itinerary.return_value
    service.create_day.return_value = day
    service.update_day.return_value = day
    service.upload_image.return_value = image
    service.update_image.return_value = image
    service.reorder_images.return_value = [image]
    service.get_image_file.return_value = b"webp"
    with TestClient(app) as client:
        yield client, service, permissions, app


def test_list(client_setup):
    client, _, _, _ = client_setup
    response = client.get(URL)
    assert response.status_code == 200
    assert response.json()["items"][0]["id"] == str(DAY)
    assert response.headers["cache-control"] == "private, no-store"


def test_create_and_update(client_setup):
    client, service, _, _ = client_setup
    assert client.post(URL, json={"title": "Arrival"}).status_code == 201
    assert (
        client.put(
            f"{URL}/{DAY}", json=ItineraryDayCreate(title="Arrival").model_dump()
        ).status_code
        == 200
    )
    service.create_day.assert_called_once()
    service.update_day.assert_called_once()


def test_day_reorder_and_delete(client_setup):
    client, service, _, _ = client_setup
    assert client.put(URL + "/order", json={"day_ids": [str(DAY)]}).status_code == 200
    assert client.delete(f"{URL}/{DAY}").status_code == 204
    service.remove_day.assert_called_once_with(PACKAGE, DAY)


def test_image_operations(client_setup):
    client, service, _, _ = client_setup
    base = f"{URL}/{DAY}/images"
    assert (
        client.post(
            base, content=b"original", headers={"content-type": "image/jpeg"}
        ).status_code
        == 201
    )
    assert (
        client.put(base + "/order", json={"image_ids": [str(IMAGE)]}).status_code == 200
    )
    assert client.patch(f"{base}/{IMAGE}", json={"alt_text": "View"}).status_code == 200
    file = client.get(f"{base}/{IMAGE}/file")
    assert file.content == b"webp"
    assert file.headers["content-type"] == "image/webp"
    assert file.headers["x-content-type-options"] == "nosniff"
    assert client.delete(f"{base}/{IMAGE}").status_code == 204
    service.get_image_file.assert_called_once_with(PACKAGE, DAY, IMAGE)


def test_read_only_staff(client_setup):
    client, service, permissions, _ = client_setup
    permissions.remove("packages.update")
    assert client.get(URL).status_code == 200
    assert client.post(URL, json={"title": "Unauthorized"}).status_code == 403
    assert (
        client.post(
            f"{URL}/{DAY}/images", content=b"x", headers={"content-type": "image/jpeg"}
        ).status_code
        == 403
    )
    service.create_day.assert_not_called()
    service.upload_image.assert_not_called()


def test_missing_auth(client_setup):
    client, service, _, app = client_setup

    def reject():
        raise HTTPException(401, "Authentication required.")

    app.dependency_overrides[get_current_staff] = reject
    assert client.get(URL).status_code == 401
    service.list_itinerary.assert_not_called()


def test_missing_day(client_setup):
    client, service, _, _ = client_setup
    service.remove_day.side_effect = ItineraryNotFoundError("Day not found.")
    assert client.delete(f"{URL}/{DAY}").status_code == 404


def test_conflict(client_setup):
    client, service, _, _ = client_setup
    service.create_day.side_effect = ItineraryConflictError("Duration reached.")
    assert client.post(URL, json={"title": "Extra"}).status_code == 409


def test_invalid_upload(client_setup):
    client, service, _, _ = client_setup
    assert (
        client.post(
            f"{URL}/{DAY}/images",
            content=b"x",
            headers={"content-type": "image/svg+xml"},
        ).status_code
        == 415
    )
    service.upload_image.assert_not_called()
