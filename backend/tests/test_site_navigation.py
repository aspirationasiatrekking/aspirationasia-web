from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.site_navigation import router
from app.db.session import get_staff_db
from app.schemas.site_navigation import GROUP_KEYS, NavigationConfig
from app.security.dependencies import get_current_staff


def configuration():
    return {
        "groups": [
            {
                "id": key,
                "label": key,
                "enabled": True,
                "package_ids": [],
                "subgroups": [],
            }
            for key in sorted(GROUP_KEYS)
        ],
        "featured_ids": [],
    }


def test_exactly_five_groups():
    data = configuration()
    data["groups"][0]["id"] = data["groups"][1]["id"]
    with pytest.raises(ValidationError):
        NavigationConfig.model_validate(data)


def test_same_package_allowed_in_different_groups():
    data = configuration()
    pid = str(uuid4())
    data["groups"][0]["package_ids"] = [pid]
    data["groups"][1]["package_ids"] = [pid]
    result = NavigationConfig.model_validate(data)
    assert {str(item) for item in result.assigned_ids()} == {pid}


def test_duplicate_package_rejected():
    data = configuration()
    pid = str(uuid4())
    data["groups"][0]["package_ids"] = [pid, pid]
    with pytest.raises(ValidationError):
        NavigationConfig.model_validate(data)


def test_mixed_group_modes_rejected():
    data = configuration()
    data["groups"][0]["package_ids"] = [str(uuid4())]
    data["groups"][0]["subgroups"] = [
        {"id": str(uuid4()), "label": "Sub", "package_ids": []}
    ]
    with pytest.raises(ValidationError):
        NavigationConfig.model_validate(data)


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(router)
    staff = SimpleNamespace(
        permissions={"admin.access", "packages.read", "navigation.read"}
    )
    db = Mock()
    app.dependency_overrides[get_current_staff] = lambda: staff
    app.dependency_overrides[get_staff_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client, staff, db


def test_read_requires_permission(client):
    api, staff, db = client
    staff.permissions.remove("navigation.read")
    assert api.get("/api/v1/admin/navigation").status_code == 403
    db.get.assert_not_called()


def test_save_requires_manage_permission(client):
    api, _, db = client
    response = api.put(
        "/api/v1/admin/navigation", json={**configuration(), "version": 1}
    )
    assert response.status_code == 403
    db.execute.assert_not_called()


def test_save_conflict(client):
    api, staff, db = client
    staff.permissions.add("navigation.manage")
    db.execute.return_value.rowcount = 0
    response = api.put(
        "/api/v1/admin/navigation", json={**configuration(), "version": 1}
    )
    assert response.status_code == 409
    db.commit.assert_not_called()


def test_save_unknown_package(client):
    api, staff, db = client
    staff.permissions.add("navigation.manage")
    data = configuration()
    data["featured_ids"] = [str(uuid4())]
    db.scalars.return_value.all.return_value = []
    assert (
        api.put("/api/v1/admin/navigation", json={**data, "version": 1}).status_code
        == 422
    )
    db.execute.assert_not_called()


def test_save_success(client):
    api, staff, db = client
    staff.permissions.add("navigation.manage")
    db.execute.return_value.rowcount = 1
    response = api.put(
        "/api/v1/admin/navigation", json={**configuration(), "version": 1}
    )
    assert response.status_code == 200
    assert response.json()["version"] == 2
    db.commit.assert_called_once()
