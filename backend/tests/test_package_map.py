from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.v1 import package_map as api
from app.models import PackageMap
from app.schemas.package_map import PackageMapAdmin, PackageMapPublic, PackageMapUpdate
from app.security.dependencies import get_current_staff
from app.services import package_map
from app.services.image_processing import ProcessedImage
from app.services.media_storage import MediaKind, MediaStorageError, S3MediaStorage
from app.services.package_map import (
    MapConflictError,
    MapNotFoundError,
    PackageMapService,
)


def make_map(package_id):
    return PackageMap(
        id=uuid4(),
        package_id=package_id,
        alt_text="Route",
        width=100,
        height=80,
        size_bytes=4,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )


@pytest.fixture
def service(monkeypatch):
    db = Mock(spec=Session)
    storage = Mock(spec=S3MediaStorage)
    result = PackageMapService(db, storage)
    db.get.return_value = SimpleNamespace(status="draft")
    result._lock_draft = Mock()
    result._get_map = Mock(return_value=None)

    def refresh(image):
        image.created_at = datetime.now(UTC)
        image.updated_at = datetime.now(UTC)

    db.refresh.side_effect = refresh
    monkeypatch.setattr(
        package_map, "process_image", lambda _: ProcessedImage(b"webp", 100, 80)
    )
    return result, db, storage


def test_create(service):
    svc, db, storage = service
    package_id = uuid4()
    result = svc.save_map(package_id, b"input", None)
    assert result.package_id == package_id
    location, image = storage.upload.call_args.args
    assert location.image_id == result.id
    assert location.kind == MediaKind.MAP
    assert image.size_bytes == result.size_bytes
    db.commit.assert_called_once()
    storage.delete.assert_not_called()


def test_stale_replace(service):
    svc, db, storage = service
    package_id = uuid4()
    svc._get_map.return_value = make_map(package_id)
    with pytest.raises(MapConflictError):
        svc.save_map(package_id, b"input", None)
    db.rollback.assert_called_once()
    storage.upload.assert_not_called()
    storage.delete.assert_not_called()


def test_replace_commits_before_cleanup(service):
    svc, db, storage = service
    package_id = uuid4()
    old = make_map(package_id)
    svc._get_map.return_value = old

    def cleanup(location):
        db.commit.assert_called_once()
        assert location.image_id == old.id

    storage.delete.side_effect = cleanup
    new = svc.save_map(package_id, b"input", old.id)
    assert old.id != new.id
    db.delete.assert_called_once_with(old)
    storage.delete.assert_called_once()


def test_upload_failure_preserves_previous(service):
    svc, db, storage = service
    package_id = uuid4()
    old = make_map(package_id)
    svc._get_map.return_value = old
    storage.upload.side_effect = MediaStorageError("Upload failed")
    with pytest.raises(MediaStorageError):
        svc.save_map(package_id, b"input", old.id)
    db.rollback.assert_called_once()
    db.commit.assert_not_called()
    assert storage.delete.call_args.args[0].image_id != old.id


def test_uncertain_commit_preserves_both_objects(service):
    svc, db, storage = service
    package_id = uuid4()
    old = make_map(package_id)
    svc._get_map.return_value = old
    db.commit.side_effect = RuntimeError("Connection lost")
    with pytest.raises(RuntimeError):
        svc.save_map(package_id, b"input", old.id)
    storage.delete.assert_not_called()


@pytest.mark.parametrize("status", ["published", "archived"])
def test_read_only(service, status):
    svc, db, storage = service
    db.get.return_value.status = status
    with pytest.raises(MapConflictError):
        svc.save_map(uuid4(), b"input", None)
    storage.upload.assert_not_called()


def test_update_alt(service):
    svc, db, _ = service
    package_id = uuid4()
    old = make_map(package_id)
    svc._get_map.return_value = old
    assert (
        svc.update_alt(
            package_id, old.id, PackageMapUpdate(alt_text="New route")
        ).alt_text
        == "New route"
    )
    db.commit.assert_called_once()


def test_wrong_id_cannot_delete_or_download(service):
    svc, db, storage = service
    package_id = uuid4()
    svc._get_map.return_value = make_map(package_id)
    with pytest.raises(MapNotFoundError):
        svc.remove_map(package_id, uuid4())
    with pytest.raises(MapNotFoundError):
        svc.get_file(package_id, uuid4())
    db.delete.assert_not_called()
    storage.delete.assert_not_called()
    storage.download.assert_not_called()


def test_file_size_mismatch(service):
    svc, _, storage = service
    package_id = uuid4()
    image = make_map(package_id)
    svc._get_map.return_value = image
    storage.download.return_value = b"wrong size"
    with pytest.raises(MediaStorageError):
        svc.get_file(package_id, image.id)


def test_unpublished_package_not_found(service):
    svc, db, storage = service
    db.scalars.return_value.one_or_none.return_value = None
    with pytest.raises(MapNotFoundError):
        svc.read_public("draft-package")
    storage.download.assert_not_called()


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(api.admin_router)
    app.include_router(api.public_router)
    service = Mock(spec=PackageMapService)
    permissions = {"admin.access", "packages.read", "packages.update"}
    app.dependency_overrides[get_current_staff] = lambda: SimpleNamespace(
        permissions=permissions
    )
    app.dependency_overrides[api.get_admin_service] = lambda: service
    app.dependency_overrides[api.get_public_service] = lambda: service
    with TestClient(app) as test_client:
        yield test_client, service, permissions


def test_admin_empty(client):
    http, svc, _ = client
    svc.read_admin.return_value = None
    response = http.get(f"/api/v1/admin/packages/{uuid4()}/map")
    assert response.status_code == 200
    assert response.json() is None
    assert response.headers["cache-control"] == "private, no-store"


def test_admin_upload(client):
    http, svc, _ = client
    package_id = uuid4()
    old_id = uuid4()
    svc.save_map.return_value = PackageMapAdmin.model_validate(make_map(package_id))
    response = http.post(
        f"/api/v1/admin/packages/{package_id}/map?expected_id={old_id}",
        content=b"test",
        headers={"Content-Type": "image/jpeg"},
    )
    assert response.status_code == 201
    svc.save_map.assert_called_once_with(package_id, b"test", old_id)


def test_admin_write_permission(client):
    http, svc, permissions = client
    permissions.remove("packages.update")
    response = http.post(
        f"/api/v1/admin/packages/{uuid4()}/map",
        content=b"test",
        headers={"Content-Type": "image/jpeg"},
    )
    assert response.status_code == 403
    svc.save_map.assert_not_called()


def test_public_projection(client):
    http, svc, _ = client
    svc.read_public.return_value = PackageMapPublic.model_validate(make_map(uuid4()))
    response = http.get("/api/v1/packages/test-package/map")
    assert response.status_code == 200
    assert set(response.json()) == {"id", "alt_text", "width", "height"}


def test_public_file(client):
    http, svc, _ = client
    package_id, image_id = uuid4(), uuid4()
    svc.published_package_id.return_value = package_id
    svc.get_file.return_value = b"webp"
    response = http.get(f"/api/v1/packages/test-package/map/{image_id}/file")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/webp"
    svc.get_file.assert_called_once_with(package_id, image_id)


def test_upload_conflict(client):
    http, svc, _ = client
    svc.save_map.side_effect = MapConflictError(
        "Trip map changed elsewhere. Refresh and try again."
    )
    response = http.post(
        f"/api/v1/admin/packages/{uuid4()}/map",
        content=b"test",
        headers={"Content-Type": "image/jpeg"},
    )
    assert response.status_code == 409


def test_bad_upload_type(client):
    http, svc, _ = client
    response = http.post(
        f"/api/v1/admin/packages/{uuid4()}/map",
        content=b"test",
        headers={"Content-Type": "image/svg+xml"},
    )
    assert response.status_code == 415
    svc.save_map.assert_not_called()


def test_public_hidden_file(client):
    http, svc, _ = client
    svc.published_package_id.side_effect = MapNotFoundError("Package not found.")
    response = http.get(f"/api/v1/packages/draft-package/map/{uuid4()}/file")
    assert response.status_code == 404
    svc.get_file.assert_not_called()
