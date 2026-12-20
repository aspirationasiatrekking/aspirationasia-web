from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from app.models import PackageGalleryImage
from app.repositories.package_gallery import (
    InvalidGalleryOrderError,
    PackageGalleryRepository,
)
from app.schemas.package_gallery import (
    MAX_GALLERY_IMAGES,
    GalleryImageUpdate,
    GalleryReorder,
)
from app.services import package_gallery
from app.services.image_processing import (
    ImageProcessingError,
    ProcessedImage,
)
from app.services.media_storage import (
    MediaStorageError,
    S3MediaStorage,
)
from app.services.package_gallery import (
    GalleryImageNotFoundError,
    GalleryLimitError,
    GalleryPackageNotFoundError,
    GalleryReadOnlyError,
    PackageGalleryService,
)


@pytest.fixture
def gallery_service(monkeypatch):
    db = Mock(spec=Session)
    storage = Mock(spec=S3MediaStorage)

    service = PackageGalleryService(
        db,
        storage,
    )

    repository = Mock(spec=PackageGalleryRepository)

    service.repository = repository

    repository.get_package_status.return_value = "draft"
    repository.lock_draft.return_value = True
    repository.list_images.return_value = []

    def add_image(image):
        image.created_at = datetime.now(UTC)
        image.updated_at = datetime.now(UTC)

        return image

    repository.add_image.side_effect = add_image

    monkeypatch.setattr(
        package_gallery,
        "process_image",
        lambda _: ProcessedImage(
            data=b"processed-test-image",
            width=1920,
            height=1080,
        ),
    )

    return service, db, storage, repository


def make_image(package_id):
    return PackageGalleryImage(
        id=uuid4(),
        package_id=package_id,
        position=0,
        alt_text="Test image",
        width=1920,
        height=1080,
        size_bytes=5,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )


def test_empty_gallery(gallery_service):
    service, _, _, _ = gallery_service

    result = service.list_gallery(uuid4())

    assert result.items == []
    assert result.max_images == MAX_GALLERY_IMAGES


def test_package_not_found(gallery_service):
    service, _, _, repository = gallery_service

    repository.get_package_status.return_value = None

    with pytest.raises(GalleryPackageNotFoundError):
        service.list_gallery(uuid4())


def test_upload_image(gallery_service):
    service, db, storage, repository = gallery_service

    package_id = uuid4()

    result = service.upload_image(
        package_id,
        b"original-image",
        GalleryImageUpdate(alt_text="Everest view"),
    )

    assert result.package_id == package_id
    assert result.position == 0
    assert result.alt_text == "Everest view"
    assert result.width == 1920
    assert result.height == 1080

    repository.lock_draft.assert_called_once_with(package_id)

    repository.add_image.assert_called_once()

    storage.upload.assert_called_once()

    location, processed = storage.upload.call_args.args

    assert location.image_id == result.id
    assert location.package_id == package_id
    assert processed.size_bytes == result.size_bytes

    db.commit.assert_called_once()

    db.rollback.assert_not_called()


@pytest.mark.parametrize(
    "status",
    ["published", "archived"],
)
def test_read_only_package(
    gallery_service,
    status,
):
    service, db, storage, repository = gallery_service

    repository.get_package_status.return_value = status

    with pytest.raises(GalleryReadOnlyError):
        service.upload_image(
            uuid4(),
            b"original",
            GalleryImageUpdate(alt_text=""),
        )

    storage.upload.assert_not_called()

    db.commit.assert_not_called()
    db.rollback.assert_called_once()


def test_gallery_capacity(gallery_service):
    service, db, storage, repository = gallery_service

    package_id = uuid4()

    repository.list_images.return_value = [
        make_image(package_id) for _ in range(MAX_GALLERY_IMAGES)
    ]

    with pytest.raises(GalleryLimitError):
        service.upload_image(
            package_id,
            b"original",
            GalleryImageUpdate(alt_text=""),
        )

    storage.upload.assert_not_called()
    repository.add_image.assert_not_called()
    db.rollback.assert_called_once()


def test_invalid_image(gallery_service, monkeypatch):
    service, db, storage, repository = gallery_service

    def reject_image(_):
        raise ImageProcessingError("Invalid image.")

    monkeypatch.setattr(
        package_gallery,
        "process_image",
        reject_image,
    )

    with pytest.raises(ImageProcessingError):
        service.upload_image(
            uuid4(),
            b"invalid",
            GalleryImageUpdate(alt_text=""),
        )

    repository.add_image.assert_not_called()
    storage.upload.assert_not_called()
    db.rollback.assert_called_once()


def test_storage_upload_failure(gallery_service):
    service, db, storage, _ = gallery_service

    storage.upload.side_effect = MediaStorageError("Storage unavailable.")

    with pytest.raises(MediaStorageError):
        service.upload_image(
            uuid4(),
            b"original",
            GalleryImageUpdate(alt_text=""),
        )

    db.rollback.assert_called_once()
    db.commit.assert_not_called()

    storage.delete.assert_called_once()

    uploaded_location = storage.upload.call_args.args[0]
    deleted_location = storage.delete.call_args.args[0]

    assert uploaded_location == deleted_location


def test_database_insert_failure(gallery_service):
    service, db, storage, repository = gallery_service

    repository.add_image.side_effect = RuntimeError("Database insert failed.")

    with pytest.raises(RuntimeError):
        service.upload_image(
            uuid4(),
            b"original",
            GalleryImageUpdate(alt_text=""),
        )

    db.rollback.assert_called_once()

    storage.upload.assert_not_called()
    storage.delete.assert_not_called()


def test_uncertain_commit_preserves_object(
    gallery_service,
):
    service, db, storage, _ = gallery_service

    db.commit.side_effect = RuntimeError("Database connection lost.")

    with pytest.raises(RuntimeError):
        service.upload_image(
            uuid4(),
            b"original",
            GalleryImageUpdate(alt_text=""),
        )

    storage.upload.assert_called_once()
    storage.delete.assert_not_called()

    db.rollback.assert_called_once()


def test_update_image(gallery_service):
    service, db, _, repository = gallery_service

    package_id = uuid4()

    image = make_image(package_id)
    image.alt_text = "Updated description"

    repository.update_alt_text.return_value = image

    result = service.update_image(
        package_id,
        image.id,
        GalleryImageUpdate(alt_text="Updated description"),
    )

    assert result.alt_text == "Updated description"

    db.commit.assert_called_once()


def test_invalid_reorder(gallery_service):
    service, db, _, repository = gallery_service

    repository.reorder_images.side_effect = InvalidGalleryOrderError("Invalid order.")

    with pytest.raises(InvalidGalleryOrderError):
        service.reorder_gallery(
            uuid4(),
            GalleryReorder(image_ids=[uuid4()]),
        )

    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_remove_image(gallery_service):
    service, db, storage, repository = gallery_service

    package_id = uuid4()
    image_id = uuid4()

    repository.remove_image.return_value = True

    service.remove_image(
        package_id,
        image_id,
    )

    repository.reorder_images.assert_called_once_with(
        package_id,
        [],
    )

    db.commit.assert_called_once()

    storage.delete.assert_called_once()

    location = storage.delete.call_args.args[0]

    assert location.image_id == image_id


def test_remove_missing_image(gallery_service):
    service, db, storage, repository = gallery_service

    repository.remove_image.return_value = False

    with pytest.raises(GalleryImageNotFoundError):
        service.remove_image(
            uuid4(),
            uuid4(),
        )

    storage.delete.assert_not_called()
    db.commit.assert_not_called()
    db.rollback.assert_called_once()


def test_remove_database_failure(gallery_service):
    service, db, storage, repository = gallery_service

    repository.remove_image.return_value = True

    db.commit.side_effect = RuntimeError("Database unavailable.")

    with pytest.raises(RuntimeError):
        service.remove_image(
            uuid4(),
            uuid4(),
        )

    storage.delete.assert_not_called()
    db.rollback.assert_called_once()


def test_cleanup_failure(gallery_service):
    service, db, storage, repository = gallery_service

    repository.remove_image.return_value = True

    storage.delete.side_effect = MediaStorageError("Storage unavailable.")

    service.remove_image(
        uuid4(),
        uuid4(),
    )

    db.commit.assert_called_once()
    storage.delete.assert_called_once()


def test_download_image(gallery_service):
    service, _, storage, repository = gallery_service

    package_id = uuid4()
    image = make_image(package_id)

    repository.get_image.return_value = image

    storage.download.return_value = b"image"

    result = service.get_image_file(
        package_id,
        image.id,
    )

    assert result == b"image"


def test_download_size_mismatch(gallery_service):
    service, _, storage, repository = gallery_service

    package_id = uuid4()
    image = make_image(package_id)

    repository.get_image.return_value = image

    storage.download.return_value = b"invalid-size"

    with pytest.raises(MediaStorageError):
        service.get_image_file(
            package_id,
            image.id,
        )
