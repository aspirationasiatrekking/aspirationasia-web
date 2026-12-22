import json
from datetime import timedelta
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.customer_portal import router as account_router
from app.api.v1.operations import router
from app.db.session import get_db
from app.schemas.operations import DepartureChange, ReservationRequest
from app.security.jwt import VerifiedIdentity, get_jwt_verifier
from app.services.operations import today


def payload():
    return {
        "submission_id": str(uuid4()),
        "slug": "example-trek",
        "name": "Traveller",
        "email": "test@example.com",
        "phone": "+977 981-234-5678",
        "country": "Nepal",
        "start_date": (today() + timedelta(days=2)).isoformat(),
        "people": 2,
    }


@pytest.mark.parametrize(
    "field,value",
    [
        ("phone", ""),
        ("phone", "abc1234567"),
        ("phone", "123"),
        ("country", ""),
        ("country", " "),
    ],
)
def test_required_contact(field, value):
    values = payload()
    values[field] = value
    with pytest.raises(ValidationError):
        ReservationRequest.model_validate_json(json.dumps(values))


def test_phone_normalization():
    assert (
        ReservationRequest.model_validate_json(json.dumps(payload())).phone
        == "+9779812345678"
    )


def test_departure_input_validation():
    fields = {
        "package_id": str(uuid4()),
        "start_date": payload()["start_date"],
        "capacity": 10,
        "status": "available",
        "note": "",
    }
    assert DepartureChange.model_validate_json(json.dumps(fields)).capacity == 10
    fields["capacity"] = 0
    with pytest.raises(ValidationError):
        DepartureChange.model_validate_json(json.dumps(fields))


def test_duplicate_or_unavailable_request(monkeypatch):
    monkeypatch.delenv("TURNSTILE_SECRET_KEY", raising=False)
    monkeypatch.delenv("TURNSTILE_REQUIRED", raising=False)
    app = FastAPI()
    app.include_router(router)
    db = MagicMock()
    db.scalar.return_value = None
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client:
        assert client.post("/api/v1/reservations", json=payload()).status_code == 409
    db.commit.assert_not_called()


def test_required_challenge_fails_closed(monkeypatch):
    monkeypatch.delenv("TURNSTILE_SECRET_KEY", raising=False)
    monkeypatch.setenv("TURNSTILE_REQUIRED", "true")
    app = FastAPI()
    app.include_router(router)
    db = MagicMock()
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client:
        assert client.post("/api/v1/reservations", json=payload()).status_code == 503
    db.scalar.assert_not_called()


def test_account_scope_uses_verified_session():
    app = FastAPI()
    app.include_router(account_router)
    db = MagicMock()
    verifier = MagicMock()
    user = VerifiedIdentity(uuid4(), uuid4(), "aal1")
    verifier.verify.return_value = user
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_jwt_verifier] = lambda: verifier
    auth = {"Authorization": "Bearer token"}
    with TestClient(app) as client:
        assert client.get("/api/v1/account").status_code == 401
        db.scalar.return_value = None
        assert client.get("/api/v1/account", headers=auth).status_code == 403
        db.scalar.side_effect = [
            "verified@example.com",
            {
                "email": "verified@example.com",
                "profile": None,
                "bookings": [],
                "requests": [],
            },
        ]
        assert (
            client.get("/api/v1/account", headers=auth).json()["email"]
            == "verified@example.com"
        )
    assert db.scalar.call_args.args[1] == {
        "id": user.user_id,
        "email": "verified@example.com",
    }
