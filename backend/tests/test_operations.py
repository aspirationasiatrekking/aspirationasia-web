import json
from datetime import date, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.operations import BookingCreate, CustomerCreate, ReservationRequest
from app.schemas.package_details import Departure, PackageDetailsPublic, PriceTier
from app.services.operations import (
    can_transition,
    capacity_available,
    departure_kind,
    quote,
    valid_date,
)


def test_customer_normalization():
    assert (
        CustomerCreate(name="Example", email=" PERSON@EXAMPLE.COM ").email
        == "person@example.com"
    )


@pytest.mark.parametrize("email", ["invalid", "person@example", "one@two@three.com"])
def test_customer_invalid_email(email):
    with pytest.raises(ValidationError):
        CustomerCreate(name="Example", email=email)


def test_quote_uses_sale_tier():
    details = PackageDetailsPublic(
        prices=[
            PriceTier(min_people=2, max_people=4, price_minor=120000, sale_minor=100000)
        ]
    )
    assert quote(details, 2) == 100000
    assert quote(details, 5) is None


def test_departures_and_capacity():
    start = date(2027, 1, 10)
    details = PackageDetailsPublic(
        departures=[Departure(start_date=start.isoformat(), status="available")]
    )
    assert departure_kind(details, start) == "fixed"
    assert departure_kind(details, start + timedelta(days=1)) == "private"
    details.departures[0].status = "sold_out"
    with pytest.raises(ValueError):
        departure_kind(details, start)
    assert capacity_available(5, 2, 3)
    assert not capacity_available(5, 2, 4)
    assert not capacity_available(None, 0, 1)


def test_dates_and_status():
    start = date(2027, 1, 10)
    assert valid_date(start, start)
    assert valid_date(start + timedelta(days=730), start)
    assert not valid_date(start - timedelta(days=1), start)
    assert not valid_date(start + timedelta(days=731), start)
    assert can_transition("pending", "confirmed")
    assert can_transition("confirmed", "cancelled")
    assert not can_transition("cancelled", "confirmed")
    assert not can_transition("pending", "completed")


@pytest.mark.parametrize(
    "bad",
    [
        {"people": True},
        {"source": "website"},
        {"custom_unit_minor": 5000},
        {"start_date": "2027-02-31"},
    ],
)
def test_invalid_manual_booking(bad):
    payload = {
        "customer_id": str(uuid4()),
        "package_id": str(uuid4()),
        "start_date": "2027-01-10",
        "people": 2,
        "source": "whatsapp",
    }
    payload.update(bad)
    with pytest.raises(ValidationError):
        BookingCreate.model_validate_json(json.dumps(payload))


def test_public_request_cannot_set_status():
    payload = {
        "submission_id": str(uuid4()),
        "slug": "example-trek",
        "name": "Example",
        "email": "test@example.com",
        "phone": "+9779812345678",
        "country": "Nepal",
        "start_date": "2027-01-10",
        "people": 2,
    }
    assert ReservationRequest.model_validate_json(json.dumps(payload)).people == 2
    payload["status"] = "confirmed"
    with pytest.raises(ValidationError):
        ReservationRequest.model_validate_json(json.dumps(payload))


def test_api_denies_staff_without_permission():
    from unittest.mock import MagicMock

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.api.v1.operations import router
    from app.db.session import get_staff_db
    from app.security.dependencies import get_current_staff
    from app.services.authorization import StaffPrincipal

    app = FastAPI()
    app.include_router(router)
    db = MagicMock()
    staff = StaffPrincipal(
        uuid4(), uuid4(), "Test", "test@example.com", frozenset({"admin.access"})
    )
    app.dependency_overrides[get_staff_db] = lambda: db
    app.dependency_overrides[get_current_staff] = lambda: staff
    with TestClient(app) as client:
        for route in ("customers", "bookings", "employees", "requests", "capacity"):
            assert client.get("/api/v1/admin/operations/" + route).status_code == 403
        assert (
            client.post(
                "/api/v1/admin/operations/customers",
                json={"name": "Test", "email": "test@example.com"},
            ).status_code
            == 403
        )
    db.execute.assert_not_called()
    db.commit.assert_not_called()


def test_public_intake_returns_reference_not_contact_information():
    from unittest.mock import MagicMock

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.api.v1.operations import router
    from app.db.session import get_db
    from app.services.operations import today

    app = FastAPI()
    app.include_router(router)
    db = MagicMock()
    reference = uuid4()
    db.scalar.return_value = reference
    app.dependency_overrides[get_db] = lambda: db
    payload = {
        "submission_id": str(reference),
        "slug": "example-trek",
        "name": "Example",
        "email": "test@example.com",
        "phone": "+9779812345678",
        "country": "Nepal",
        "start_date": (today() + timedelta(days=1)).isoformat(),
        "people": 2,
    }
    with TestClient(app) as client:
        response = client.post("/api/v1/reservations", json=payload)
    assert response.status_code == 201
    assert response.json() == {"reference": str(reference), "status": "pending"}
    db.commit.assert_called_once()
