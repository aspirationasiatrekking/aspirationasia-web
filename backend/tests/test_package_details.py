from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.api.v1 import package_details as api
from app.db.session import get_db, get_staff_db
from app.schemas.admin_package import PackageAdmin
from app.schemas.package_details import (
    Departure,
    PackageDetailsAdmin,
    PackageDetailsPublic,
    PackageDetailsUpdate,
    PackageTransition,
    PriceTier,
    transition_permission,
)
from app.security.dependencies import get_current_staff
from app.services import package_details as service
from app.services.package_update import PackageNotEditableError


def tier(low=1, high=3, price=100000, sale=None):
    return {
        "min_people": low,
        "max_people": high,
        "price_minor": price,
        "sale_minor": sale,
    }


@pytest.mark.parametrize(
    "value",
    [
        tier(3, 1),
        tier(0, 3),
        tier(1, 1001),
        tier(price=0),
        tier(price="1000"),
        tier(sale=100000),
        tier(sale=200000),
    ],
)
def test_invalid_prices(value):
    with pytest.raises(ValidationError):
        PriceTier.model_validate(value)


def test_price_sort_and_discount():
    result = PackageDetailsPublic.model_validate(
        {"prices": [tier(4, 6, sale=80000), tier()]}
    )
    assert result.prices[0].min_people == 1
    assert result.prices[1].sale_minor == 80000


def test_overlapping_prices():
    with pytest.raises(ValidationError):
        PackageDetailsPublic.model_validate({"prices": [tier(1, 3), tier(3, 4)]})


@pytest.mark.parametrize(
    "value", ["2027-02-29", "2027-13-01", "2027-1-1", "0000-01-01"]
)
def test_invalid_dates(value):
    with pytest.raises(ValidationError):
        Departure(start_date=value)


def test_duplicate_departure_dates():
    with pytest.raises(ValidationError):
        PackageDetailsPublic(departures=[Departure(start_date="2028-01-01")] * 2)


def test_unknown_fields():
    with pytest.raises(ValidationError):
        PackageDetailsUpdate.model_validate({"version": 0, "status": "published"})


@pytest.mark.parametrize(
    ("expected", "target", "permission"),
    [
        ("draft", "published", "packages.publish"),
        ("published", "draft", "packages.publish"),
        ("draft", "archived", "packages.archive"),
        ("published", "archived", "packages.archive"),
        ("archived", "draft", "packages.archive"),
        ("archived", "published", None),
        ("draft", "draft", None),
    ],
)
def test_transition_matrix(expected, target, permission):
    assert (
        transition_permission(PackageTransition(expected=expected, target=target))
        == permission
    )


def test_stale_details():
    db = Mock(spec=Session)
    db.scalars.return_value.one_or_none.return_value = SimpleNamespace(status="draft")
    db.get.return_value = SimpleNamespace(version=2)
    with pytest.raises(service.DetailsConflictError):
        service.save_admin(db, uuid4(), PackageDetailsUpdate(version=1))
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_published_not_editable():
    db = Mock(spec=Session)
    db.scalars.return_value.one_or_none.return_value = None
    db.get.return_value = SimpleNamespace(status="published")
    with pytest.raises(PackageNotEditableError):
        service.save_admin(db, uuid4(), PackageDetailsUpdate(version=0))
    db.commit.assert_not_called()


def test_transition_conflict():
    db = Mock(spec=Session)
    db.execute.return_value.scalar_one.return_value = False
    db.get.return_value = SimpleNamespace(status="published")
    with pytest.raises(service.DetailsConflictError):
        service.transition(
            db, uuid4(), PackageTransition(expected="draft", target="published")
        )
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


@pytest.fixture
def client(monkeypatch):
    app = FastAPI()
    app.include_router(api.admin_router)
    app.include_router(api.public_router)
    permissions = {"admin.access", "packages.read", "packages.update"}
    db = Mock(spec=Session)
    app.dependency_overrides[get_current_staff] = lambda: SimpleNamespace(
        permissions=permissions
    )
    app.dependency_overrides[get_staff_db] = lambda: db
    app.dependency_overrides[get_db] = lambda: db
    save = Mock()
    transition = Mock()
    monkeypatch.setattr(api, "save_admin", save)
    monkeypatch.setattr(api, "transition", transition)
    with TestClient(app) as http:
        yield http, permissions, db, save, transition


def test_details_save(client):
    http, _, _, save, _ = client
    package_id = uuid4()
    save.return_value = PackageDetailsAdmin(
        package_id=package_id, version=1, updated_at=None
    )
    response = http.put(
        f"/api/v1/admin/packages/{package_id}/details", json={"version": 0}
    )
    assert response.status_code == 200
    assert response.json()["version"] == 1
    save.assert_called_once()


def test_details_write_permission(client):
    http, permissions, _, save, _ = client
    permissions.remove("packages.update")
    response = http.put(
        f"/api/v1/admin/packages/{uuid4()}/details", json={"version": 0}
    )
    assert response.status_code == 403
    save.assert_not_called()


def test_public_draft_not_found(client):
    http, _, db, _, _ = client
    db.scalars.return_value.one_or_none.return_value = None
    response = http.get("/api/v1/packages/test-draft/details")
    assert response.status_code == 404


def test_public_fields(client):
    http, _, db, _, _ = client
    db.scalars.return_value.one_or_none.return_value = uuid4()
    db.get.return_value = SimpleNamespace(details={"prices": [tier()]})
    response = http.get("/api/v1/packages/test-published/details")
    assert response.status_code == 200
    assert set(response.json()) == {
        "currency",
        "prices",
        "departures",
        "booking_notes",
        "faqs",
    }


def test_publish_permission(client):
    http, permissions, _, _, change = client
    permissions.add("packages.archive")
    response = http.put(
        f"/api/v1/admin/packages/{uuid4()}/status",
        json={"expected": "draft", "target": "published"},
    )
    assert response.status_code == 403
    change.assert_not_called()


def test_publish_allowed(client):
    http, permissions, db, _, change = client
    permissions.add("packages.publish")
    package_id = uuid4()
    now = datetime.now(UTC)
    change.return_value = PackageAdmin(
        id=package_id,
        title="Trip",
        slug="trip",
        duration_value=3,
        duration_unit="days",
        status="published",
        created_at=now,
        updated_at=now,
        published_at=now,
    )
    response = http.put(
        f"/api/v1/admin/packages/{package_id}/status",
        json={"expected": "draft", "target": "published"},
    )
    assert response.status_code == 200
    change.assert_called_once()
    assert change.call_args.args[:2] == (db, package_id)


def test_archive_permission(client):
    http, permissions, _, _, change = client
    permissions.add("packages.publish")
    response = http.put(
        f"/api/v1/admin/packages/{uuid4()}/status",
        json={"expected": "published", "target": "archived"},
    )
    assert response.status_code == 403
    change.assert_not_called()
