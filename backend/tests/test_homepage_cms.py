from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.homepage import router
from app.db.session import get_db, get_staff_db
from app.schemas.homepage import SECTION_KEYS, HomepageConfig
from app.security.dependencies import get_current_staff
from app.services.media_storage import get_media_storage


def config():
    return {
        "sections": [
            {"key": key, "title": key, "enabled": True}
            for key in ["hero", *sorted(SECTION_KEYS - {"hero"})]
        ],
        "hero": {"headline": "Explore Nepal", "description": "", "image": ""},
        "promotion": {"title": "Offers", "description": ""},
        "trust": [],
        "destinations": [],
        "arrangement": {
            "title": "Travel",
            "description": "",
            "benefits": [],
            "image": "",
        },
        "moments": [],
        "inspiration": [],
        "faqs": [],
        "affiliations": [],
    }


def test_defaults_and_media_refs():
    payload = config()
    image = uuid4()
    payload["hero"]["image"] = str(image)
    payload["arrangement"]["image"] = "/images/about/trekking-team.jpg"
    parsed = HomepageConfig.model_validate(payload)
    assert parsed.media_ids() == {image}


@pytest.mark.parametrize(
    "link",
    [
        "javascript:alert(1)",
        "//evil.test",
        "https://user@evil.test",
        "/%2fexample",
        "/\\evil.test",
    ],
)
def test_invalid_links(link):
    payload = config()
    payload["promotion"]["href"] = link
    with pytest.raises(ValidationError):
        HomepageConfig.model_validate(payload)


def test_naive_promotion_date_rejected():
    payload = config()
    payload["promotion"]["ends_at"] = "2026-12-22T12:00:00"
    with pytest.raises(ValidationError):
        HomepageConfig.model_validate(payload)


def test_hidden_hero_rejected():
    payload = config()
    payload["sections"][0]["enabled"] = False
    with pytest.raises(ValidationError):
        HomepageConfig.model_validate(payload)


def test_duplicate_section_rejected():
    payload = config()
    payload["sections"][1] = payload["sections"][2]
    with pytest.raises(ValidationError):
        HomepageConfig.model_validate(payload)


@pytest.fixture
def cms():
    app = FastAPI()
    app.include_router(router)
    staff = SimpleNamespace(permissions={"admin.access", "homepage.read"})
    old = HomepageConfig.model_validate(config()).model_dump(mode="json")
    row = SimpleNamespace(
        id=1,
        version=1,
        published_version=1,
        published_at=datetime.now(UTC),
        draft=old,
        published=old,
    )
    db = Mock()
    db.execute.return_value.scalar_one_or_none.return_value = row
    public = Mock()
    public.execute.return_value.scalar_one_or_none.return_value = old
    storage = Mock()
    app.dependency_overrides[get_current_staff] = lambda: staff
    app.dependency_overrides[get_staff_db] = lambda: db
    app.dependency_overrides[get_db] = lambda: public
    app.dependency_overrides[get_media_storage] = lambda: storage
    with TestClient(app) as client:
        yield client, staff, db, row, public, storage


def test_public_returns_only_published(cms):
    client, _, _, row, _, _ = cms
    row.draft = {**row.draft, "hero": {"headline": "Secret draft"}}
    response = client.get("/api/v1/homepage")
    assert response.status_code == 200
    assert response.json()["hero"]["headline"] == "Explore Nepal"
    assert "version" not in response.json()


def test_read_only_cannot_save(cms):
    client, _, db, _, _, _ = cms
    assert (
        client.put(
            "/api/v1/admin/homepage", json={"version": 1, "config": config()}
        ).status_code
        == 403
    )
    db.commit.assert_not_called()


def test_save_does_not_publish(cms):
    client, staff, db, row, _, _ = cms
    staff.permissions.add("homepage.manage")
    payload = config()
    payload["hero"]["headline"] = "New headline"
    response = client.put(
        "/api/v1/admin/homepage", json={"version": 1, "config": payload}
    )
    assert response.status_code == 200
    assert row.version == 2
    assert row.published["hero"]["headline"] == "Explore Nepal"
    assert response.json()["has_unpublished_changes"] is True
    db.commit.assert_called_once()


def test_conflict(cms):
    client, staff, db, _, _, _ = cms
    staff.permissions.add("homepage.manage")
    assert (
        client.put(
            "/api/v1/admin/homepage", json={"version": 2, "config": config()}
        ).status_code
        == 409
    )
    db.commit.assert_not_called()


def test_publish_requires_separate_permission(cms):
    client, staff, db, _, _, _ = cms
    staff.permissions.add("homepage.manage")
    assert (
        client.post("/api/v1/admin/homepage/publish", json={"version": 1}).status_code
        == 403
    )
    db.commit.assert_not_called()


def test_publish_saved_revision(cms):
    client, staff, _, row, _, _ = cms
    staff.permissions.add("homepage.publish")
    row.version = 2
    payload = config()
    payload["hero"]["headline"] = "Published headline"
    row.draft = HomepageConfig.model_validate(payload).model_dump(mode="json")
    result = client.post("/api/v1/admin/homepage/publish", json={"version": 2})
    assert result.status_code == 200
    assert row.published_version == 2
    assert row.published["hero"]["headline"] == "Published headline"


def test_missing_media_rejected(cms):
    client, staff, db, _, _, _ = cms
    staff.permissions.add("homepage.manage")
    payload = config()
    payload["hero"]["image"] = str(uuid4())
    db.scalars.return_value.all.return_value = []
    assert (
        client.put(
            "/api/v1/admin/homepage", json={"version": 1, "config": payload}
        ).status_code
        == 422
    )
    db.commit.assert_not_called()


def test_referenced_media_cannot_be_deleted(cms):
    client, staff, db, row, _, storage = cms
    staff.permissions.add("homepage.manage")
    image_id = uuid4()
    payload = config()
    payload["hero"]["image"] = str(image_id)
    row.published = HomepageConfig.model_validate(payload).model_dump(mode="json")
    result = client.delete(f"/api/v1/admin/homepage/media/{image_id}")
    assert result.status_code == 409
    db.delete.assert_not_called()
    storage.delete.assert_not_called()


def test_public_missing_image_does_not_touch_storage(cms):
    client, _, _, _, public, storage = cms
    public.get.return_value = None
    assert client.get(f"/api/v1/homepage/media/{uuid4()}/file").status_code == 404
    storage.download.assert_not_called()


def test_review_defaults_are_blank():
    parsed = HomepageConfig.model_validate(config())
    assert parsed.reviews.travellers is None
    assert all(item.score is None for item in parsed.reviews.platforms)


@pytest.mark.parametrize("score", [0, 5.1, -1, "5", True])
def test_invalid_review_scores(score):
    payload = config()
    payload["reviews"] = {"platforms": [{"platform": "google", "score": score}]}
    with pytest.raises(ValidationError):
        HomepageConfig.model_validate(payload)


def test_valid_reviews_and_unique_platforms():
    payload = config()
    payload["reviews"] = {
        "travellers": 120,
        "countries": 9,
        "platforms": [
            {
                "platform": "google",
                "score": 4.8,
                "review_count": 24,
                "href": "https://example.com/reviews",
            }
        ],
    }
    parsed = HomepageConfig.model_validate(payload)
    assert parsed.reviews.platforms[0].score == 4.8
    payload["reviews"]["platforms"].append(payload["reviews"]["platforms"][0])
    with pytest.raises(ValidationError):
        HomepageConfig.model_validate(payload)
