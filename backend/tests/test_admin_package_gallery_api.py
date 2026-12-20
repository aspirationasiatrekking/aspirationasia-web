from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.v1 import admin_package_gallery
from app.schemas.package_gallery import (
    GalleryImageAdmin,
    GalleryImageList,
)
from app.security.dependencies import get_current_staff
from app.services.image_processing import (
    ImageProcessingError,
)
from app.services.media_storage import MediaStorageError
from app.services.package_gallery import (
    GalleryImageNotFoundError,
    GalleryLimitError,
    GalleryPackageNotFoundError,
    GalleryReadOnlyError,
    PackageGalleryService,
)


@pytest.fixture
def gallery_client():
    app = FastAPI()

    app.include_router(admin_package_gallery.router)

    service = Mock(spec=PackageGalleryService)

    permissions = {
        "admin.access",
        "packages.read",
        "packages.update",
    }

    app.dependency_overrides[get_current_staff] = lambda: SimpleNamespace(
        permissions=permissions
    )

    app.dependency_overrides[admin_package_gallery.get_gallery_service] = lambda: (
        service
    )

    with TestClient(app) as client:
        yield client, service, permissions


def gallery_url(package_id):
    return f"/api/v1/admin/packages/{package_id}/gallery"


def make_gallery_image(package_id):
    return GalleryImageAdmin(
        id=uuid4(),
        package_id=package_id,
        position=0,
        alt_text="Everest view",
        width=1920,
        height=1080,
        size_bytes=100,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )


def test_list_gallery(gallery_client):
    client, service, _ = gallery_client

    package_id = uuid4()

    image = make_gallery_image(package_id)

    service.list_gallery.return_value = GalleryImageList(items=[image])

    response = client.get(gallery_url(package_id))

    assert response.status_code == 200
    assert len(response.json()["items"]) == 1

    assert response.headers["cache-control"] == "private, no-store"


def test_empty_gallery(gallery_client):
    client, service, _ = gallery_client

    service.list_gallery.return_value = GalleryImageList(items=[])

    response = client.get(gallery_url(uuid4()))

    assert response.status_code == 200
    assert response.json()["items"] == []


def test_missing_read_permission(gallery_client):
    client, service, permissions = gallery_client

    permissions.remove("packages.read")

    response = client.get(gallery_url(uuid4()))

    assert response.status_code == 403

    service.list_gallery.assert_not_called()


def test_upload_image(gallery_client):
    client, service, _ = gallery_client

    package_id = uuid4()

    service.upload_image.return_value = make_gallery_image(package_id)

    response = client.post(
        gallery_url(package_id),
        content=b"test-image",
        headers={
            "Content-Type": "image/jpeg",
        },
    )

    assert response.status_code == 201
    assert response.json()["width"] == 1920

    service.upload_image.assert_called_once()


def test_missing_upload_permission(gallery_client):
    client, service, permissions = gallery_client

    permissions.remove("packages.update")

    response = client.post(
        gallery_url(uuid4()),
        content=b"test-image",
        headers={
            "Content-Type": "image/jpeg",
        },
    )

    assert response.status_code == 403

    service.upload_image.assert_not_called()


def test_unauthenticated_upload(gallery_client):
    client, service, _ = gallery_client

    def deny_authentication():
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
        )

    client.app.dependency_overrides[get_current_staff] = deny_authentication

    response = client.post(
        gallery_url(uuid4()),
        content=b"test-image",
        headers={
            "Content-Type": "image/jpeg",
        },
    )

    assert response.status_code == 401

    service.upload_image.assert_not_called()


def test_empty_upload(gallery_client):
    client, service, _ = gallery_client

    response = client.post(
        gallery_url(uuid4()),
        content=b"",
        headers={
            "Content-Type": "image/png",
        },
    )

    assert response.status_code == 422

    service.upload_image.assert_not_called()


def test_unsupported_content_type(gallery_client):
    client, service, _ = gallery_client

    response = client.post(
        gallery_url(uuid4()),
        content=b"test",
        headers={
            "Content-Type": "text/plain",
        },
    )

    assert response.status_code == 415

    service.upload_image.assert_not_called()


def test_upload_size_limit(
    gallery_client,
    monkeypatch,
):
    client, service, _ = gallery_client

    monkeypatch.setattr(
        admin_package_gallery,
        "MAX_UPLOAD_BYTES",
        8,
    )

    response = client.post(
        gallery_url(uuid4()),
        content=b"123456789",
        headers={
            "Content-Type": "image/jpeg",
        },
    )

    assert response.status_code == 413

    service.upload_image.assert_not_called()


def test_streamed_upload_size_limit(
    gallery_client,
    monkeypatch,
):
    client, service, _ = gallery_client

    monkeypatch.setattr(
        admin_package_gallery,
        "MAX_UPLOAD_BYTES",
        8,
    )

    response = client.post(
        gallery_url(uuid4()),
        content=iter([b"12345", b"67890"]),
        headers={
            "Content-Type": "image/jpeg",
        },
    )

    assert response.status_code == 413

    service.upload_image.assert_not_called()


@pytest.mark.parametrize(
    ("error", "expected_status"),
    [
        (
            GalleryPackageNotFoundError("Package not found."),
            404,
        ),
        (
            GalleryReadOnlyError("Gallery is read-only."),
            409,
        ),
        (
            GalleryLimitError("Gallery is full."),
            409,
        ),
        (
            ImageProcessingError("Invalid image."),
            422,
        ),
        (
            MediaStorageError("Storage unavailable."),
            503,
        ),
    ],
)
def test_upload_errors(
    gallery_client,
    error,
    expected_status,
):
    client, service, _ = gallery_client

    service.upload_image.side_effect = error

    response = client.post(
        gallery_url(uuid4()),
        content=b"test-image",
        headers={
            "Content-Type": "image/jpeg",
        },
    )

    assert response.status_code == expected_status


def test_reorder_gallery(gallery_client):
    client, service, _ = gallery_client

    package_id = uuid4()

    image = make_gallery_image(package_id)

    service.reorder_gallery.return_value = GalleryImageList(items=[image])

    response = client.put(
        f"{gallery_url(package_id)}/order",
        json={
            "image_ids": [str(image.id)],
        },
    )

    assert response.status_code == 200

    service.reorder_gallery.assert_called_once()


def test_duplicate_reorder_ids(gallery_client):
    client, service, _ = gallery_client

    image_id = str(uuid4())

    response = client.put(
        f"{gallery_url(uuid4())}/order",
        json={
            "image_ids": [
                image_id,
                image_id,
            ],
        },
    )

    assert response.status_code == 422

    service.reorder_gallery.assert_not_called()


def test_update_alt_text(gallery_client):
    client, service, _ = gallery_client

    package_id = uuid4()

    image = make_gallery_image(package_id)

    service.update_image.return_value = image

    response = client.patch(
        f"{gallery_url(package_id)}/{image.id}",
        json={
            "alt_text": "Everest view",
        },
    )

    assert response.status_code == 200

    assert response.json()["alt_text"] == "Everest view"


def test_update_rejects_extra_fields(
    gallery_client,
):
    client, service, _ = gallery_client

    response = client.patch(
        f"{gallery_url(uuid4())}/{uuid4()}",
        json={
            "alt_text": "Everest",
            "package_id": str(uuid4()),
        },
    )

    assert response.status_code == 422

    service.update_image.assert_not_called()


def test_delete_image(gallery_client):
    client, service, _ = gallery_client

    package_id = uuid4()
    image_id = uuid4()

    response = client.delete(f"{gallery_url(package_id)}/{image_id}")

    assert response.status_code == 204

    service.remove_image.assert_called_once_with(
        package_id,
        image_id,
    )


def test_download_image(gallery_client):
    client, service, _ = gallery_client

    service.get_image_file.return_value = b"webp-image-data"

    response = client.get(f"{gallery_url(uuid4())}/{uuid4()}/file")

    assert response.status_code == 200
    assert response.content == b"webp-image-data"

    assert response.headers["content-type"] == "image/webp"

    assert response.headers["cache-control"] == "private, no-store"

    assert response.headers["x-content-type-options"] == "nosniff"


def test_missing_image(gallery_client):
    client, service, _ = gallery_client

    service.get_image_file.side_effect = GalleryImageNotFoundError("Image not found.")

    response = client.get(f"{gallery_url(uuid4())}/{uuid4()}/file")

    assert response.status_code == 404
