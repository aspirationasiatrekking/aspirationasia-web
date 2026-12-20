from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from app.repositories.package_itinerary import PackageItineraryRepository
from app.schemas.package_itinerary import ItineraryDayCreate, ItineraryDayReorder
from app.services import package_itinerary
from app.services.image_processing import ProcessedImage
from app.services.media_storage import MediaKind, MediaStorageError, S3MediaStorage
from app.services.package_itinerary import (
    ItineraryConflictError,
    ItineraryNotFoundError,
    PackageItineraryService,
)


@pytest.fixture
def setup(monkeypatch):
    db = Mock(spec=Session)
    storage = Mock(spec=S3MediaStorage)
    service = PackageItineraryService(db, storage)
    repo = Mock(spec=PackageItineraryRepository)
    service.repository = repo
    package = SimpleNamespace(id=uuid4(), status="draft", duration_value=3)
    repo.get_package.return_value = package
    repo.lock_draft.return_value = package
    repo.list_days.return_value = []
    repo.list_images.return_value = []
    repo.list_package_images.return_value = []
    now = datetime.now(UTC)
    day = SimpleNamespace(
        id=uuid4(),
        package_id=package.id,
        day_number=1,
        **ItineraryDayCreate(title="Arrival").model_dump(),
        created_at=now,
        updated_at=now,
    )
    repo.get_day.return_value = day
    repo.add_day.return_value = day
    repo.update_day.return_value = day

    def add_image(**kwargs):
        kwargs.pop("package_id")
        kwargs["itinerary_day_id"] = kwargs.pop("day_id")
        kwargs["id"] = kwargs.pop("image_id")
        return SimpleNamespace(**kwargs, created_at=now, updated_at=now)

    repo.add_image.side_effect = add_image
    monkeypatch.setattr(
        package_itinerary,
        "process_image",
        lambda _: ProcessedImage(data=b"webp", width=100, height=80),
    )
    return service, db, storage, repo, package, day


def test_create_day(setup):
    service, db, _, repo, package, day = setup
    result = service.create_day(package.id, ItineraryDayCreate(title="Arrival"))
    assert result.id == day.id
    assert result.images == []
    assert repo.add_day.call_args.kwargs["day_number"] == 1
    repo.lock_draft.assert_called_once_with(package.id)
    db.commit.assert_called_once()


def test_duration_limit(setup):
    service, db, _, repo, package, day = setup
    repo.list_days.return_value = [day, day, day]
    with pytest.raises(ItineraryConflictError):
        service.create_day(package.id, ItineraryDayCreate(title="Extra"))
    repo.add_day.assert_not_called()
    db.rollback.assert_called_once()


@pytest.mark.parametrize("status", ["published", "archived"])
def test_read_only(setup, status):
    service, db, _, repo, package, _ = setup
    package.status = status
    with pytest.raises(ItineraryConflictError):
        service.create_day(package.id, ItineraryDayCreate(title="Extra"))
    repo.add_day.assert_not_called()
    db.rollback.assert_called_once()


def test_invalid_order(setup):
    service, db, _, repo, package, _ = setup
    repo.reorder_days.side_effect = ValueError("missing day")
    with pytest.raises(ItineraryConflictError):
        service.reorder_days(package.id, ItineraryDayReorder(day_ids=[uuid4()]))
    db.rollback.assert_called_once()


def test_upload(setup):
    service, db, storage, _, package, day = setup
    result = service.upload_image(package.id, day.id, b"original")
    location, processed = storage.upload.call_args.args
    assert location.kind == MediaKind.ITINERARY
    assert location.package_id == package.id
    assert result.itinerary_day_id == day.id
    assert location.image_id == result.id
    assert processed.size_bytes == result.size_bytes
    db.commit.assert_called_once()


def test_upload_missing_day(setup):
    service, db, storage, repo, package, day = setup
    repo.get_day.return_value = None
    with pytest.raises(ItineraryNotFoundError):
        service.upload_image(package.id, day.id, b"original")
    storage.upload.assert_not_called()
    db.rollback.assert_called_once()


def test_maximum_images(setup):
    service, db, storage, repo, package, day = setup
    repo.list_images.return_value = [Mock(), Mock(), Mock()]
    with pytest.raises(ItineraryConflictError):
        service.upload_image(package.id, day.id, b"original")
    storage.upload.assert_not_called()
    db.rollback.assert_called_once()


def test_storage_failure_rolls_back(setup):
    service, db, storage, _, package, day = setup
    storage.upload.side_effect = MediaStorageError("failed")
    with pytest.raises(MediaStorageError):
        service.upload_image(package.id, day.id, b"original")
    db.rollback.assert_called_once()
    storage.delete.assert_called_once_with(storage.upload.call_args.args[0])
    db.commit.assert_not_called()


def test_uncertain_commit_preserves_object(setup):
    service, db, storage, _, package, day = setup
    db.commit.side_effect = RuntimeError("uncertain")
    with pytest.raises(RuntimeError, match="uncertain"):
        service.upload_image(package.id, day.id, b"original")
    db.rollback.assert_called_once()
    storage.delete.assert_not_called()


def test_delete_day_cleans_images_after_commit(setup):
    service, db, storage, repo, package, day = setup
    image_id = uuid4()
    repo.remove_day_images.return_value = [image_id]

    def assert_committed(location):
        db.commit.assert_called_once()
        assert location.image_id == image_id

    storage.delete.side_effect = assert_committed
    service.remove_day(package.id, day.id)
    repo.remove_day_images.assert_called_once_with(package.id, day.id)
    repo.remove_day.assert_called_once_with(package.id, day.id)
    repo.reorder_days.assert_called_once_with(package.id, [])
    storage.delete.assert_called_once()


def test_failed_day_delete_preserves_images(setup):
    service, db, storage, repo, package, day = setup
    repo.remove_day_images.return_value = [uuid4()]
    db.commit.side_effect = RuntimeError("uncertain")
    with pytest.raises(RuntimeError, match="uncertain"):
        service.remove_day(package.id, day.id)
    storage.delete.assert_not_called()
    db.rollback.assert_called_once()


def test_file_scope(setup):
    service, _, storage, repo, package, day = setup
    repo.get_image.return_value = None
    with pytest.raises(ItineraryNotFoundError):
        service.get_image_file(package.id, day.id, uuid4())
    storage.download.assert_not_called()


def test_stored_size_mismatch(setup):
    service, _, storage, repo, package, day = setup
    repo.get_image.return_value = SimpleNamespace(size_bytes=5)
    storage.download.return_value = b"x"
    with pytest.raises(MediaStorageError):
        service.get_image_file(package.id, day.id, uuid4())
