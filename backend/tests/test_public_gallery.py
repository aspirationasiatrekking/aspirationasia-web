from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.v1.public_package_gallery import (
    get_public_gallery_service,
    router,
)
from app.repositories.package import PackageRepository
from app.repositories.package_gallery import (
    PackageGalleryRepository,
)
from app.schemas.public_gallery import GalleryPublicList
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
)
from app.services.public_gallery import (
    PublicGalleryNotFoundError,
    PublicGalleryService,
)


@pytest.fixture
def gallery_service():
    db = Mock(spec=Session)
    storage = Mock(spec=S3MediaStorage)

    service = PublicGalleryService(
        db,
        storage,
    )

    packages = Mock(spec=PackageRepository)

    galleries = Mock(spec=PackageGalleryRepository)

    service.package_repository = packages
    service.gallery_repository = galleries

    return service, packages, galleries, storage


def test_public_gallery(gallery_service):
    service, packages, galleries, _ = gallery_service

    packages.get_published_by_slug.return_value = SimpleNamespace(id=uuid4())

    image = SimpleNamespace(
        id=uuid4(),
        position=0,
        alt_text="Everest view",
        width=1920,
        height=1080,
    )

    galleries.list_images.return_value = [image]

    result = service.get_gallery("everest-trek")

    assert len(result.items) == 1
    assert result.items[0].id == image.id

    assert set(result.items[0].model_dump()) == {
        "id",
        "position",
        "alt_text",
        "width",
        "height",
    }


def test_empty_gallery(gallery_service):
    service, packages, galleries, _ = gallery_service

    packages.get_published_by_slug.return_value = SimpleNamespace(id=uuid4())

    galleries.list_images.return_value = []

    result = service.get_gallery("everest-trek")

    assert result.items == []


def test_unpublished_package_hidden(gallery_service):
    service, packages, galleries, storage = gallery_service

    packages.get_published_by_slug.return_value = None

    with pytest.raises(PublicGalleryNotFoundError):
        service.get_gallery("draft-package")

    galleries.list_images.assert_not_called()
    storage.download.assert_not_called()


def test_public_image_download(gallery_service):
    service, packages, galleries, storage = gallery_service

    package_id = uuid4()
    image_id = uuid4()

    packages.get_published_by_slug.return_value = SimpleNamespace(id=package_id)

    galleries.get_image.return_value = SimpleNamespace(
        id=image_id,
        size_bytes=5,
    )

    storage.download.return_value = b"image"

    result = service.get_image_file(
        "everest-trek",
        image_id,
    )

    assert result == b"image"

    galleries.get_image.assert_called_once_with(
        package_id,
        image_id,
    )

    location = storage.download.call_args.args[0]

    assert location.package_id == package_id
    assert location.image_id == image_id


def test_unpublished_image_hidden(gallery_service):
    service, packages, galleries, storage = gallery_service

    packages.get_published_by_slug.return_value = None

    with pytest.raises(PublicGalleryNotFoundError):
        service.get_image_file(
            "draft-package",
            uuid4(),
        )

    galleries.get_image.assert_not_called()
    storage.download.assert_not_called()


def test_wrong_package_image_hidden(gallery_service):
    service, packages, galleries, storage = gallery_service

    packages.get_published_by_slug.return_value = SimpleNamespace(id=uuid4())

    galleries.get_image.return_value = None

    with pytest.raises(PublicGalleryNotFoundError):
        service.get_image_file(
            "everest-trek",
            uuid4(),
        )

    storage.download.assert_not_called()


def test_image_metadata_mismatch(gallery_service):
    service, packages, galleries, storage = gallery_service

    image_id = uuid4()

    packages.get_published_by_slug.return_value = SimpleNamespace(id=uuid4())

    galleries.get_image.return_value = SimpleNamespace(
        id=image_id,
        size_bytes=100,
    )

    storage.download.return_value = b"image"

    with pytest.raises(MediaStorageError):
        service.get_image_file(
            "everest-trek",
            image_id,
        )


@pytest.fixture
def public_client():
    app = FastAPI()

    app.include_router(router)

    service = Mock(spec=PublicGalleryService)

    app.dependency_overrides[get_public_gallery_service] = lambda: service

    with TestClient(app) as client:
        yield client, service


def test_gallery_endpoint(public_client):
    client, service = public_client

    service.get_gallery.return_value = GalleryPublicList(items=[])

    response = client.get("/api/v1/packages/everest-trek/gallery")

    assert response.status_code == 200
    assert response.json() == {"items": []}

    assert response.headers["cache-control"] == "no-store"


def test_invalid_slug(public_client):
    client, service = public_client

    response = client.get("/api/v1/packages/Invalid_Slug/gallery")

    assert response.status_code == 422

    service.get_gallery.assert_not_called()


def test_gallery_not_found(public_client):
    client, service = public_client

    service.get_gallery.side_effect = PublicGalleryNotFoundError("Package not found.")

    response = client.get("/api/v1/packages/draft-package/gallery")

    assert response.status_code == 404


def test_image_endpoint(public_client):
    client, service = public_client

    service.get_image_file.return_value = b"image"

    response = client.get(f"/api/v1/packages/everest-trek/gallery/{uuid4()}/file")

    assert response.status_code == 200
    assert response.content == b"image"

    assert response.headers["content-type"] == "image/webp"

    assert response.headers["x-content-type-options"] == "nosniff"


def test_image_not_found(public_client):
    client, service = public_client

    service.get_image_file.side_effect = PublicGalleryNotFoundError("Image not found.")

    response = client.get(f"/api/v1/packages/everest-trek/gallery/{uuid4()}/file")

    assert response.status_code == 404


def test_storage_unavailable(public_client):
    client, service = public_client

    service.get_image_file.side_effect = MediaStorageError("Storage unavailable.")

    response = client.get(f"/api/v1/packages/everest-trek/gallery/{uuid4()}/file")

    assert response.status_code == 503

    assert response.json() == {"detail": "Image temporarily unavailable."}
