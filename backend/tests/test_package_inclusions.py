from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.schemas.package_inclusions import (
    MAX_GROUPS,
    MAX_TOTAL_ITEMS,
    PackageInclusionsPublic,
    PackageInclusionsUpdate,
)
from app.services import package_inclusions
from app.services.package_inclusions import InclusionsConflictError
from app.services.package_update import PackageNotEditableError, PackageNotFoundError


def test_empty_sections_are_valid():
    result = PackageInclusionsUpdate(version=0, inclusions=[], exclusions=[])
    assert result.inclusions == result.exclusions == []


def test_group_order_and_whitespace():
    result = PackageInclusionsUpdate(
        version=1,
        inclusions=[
            {"title": " Hotels ", "items": [" Room ", " Breakfast "]},
            {"title": "Transport", "items": ["Airport pickup"]},
        ],
        exclusions=[],
    )
    assert result.inclusions[0].title == "Hotels"
    assert result.inclusions[0].items == ["Room", "Breakfast"]
    assert result.inclusions[1].title == "Transport"


@pytest.mark.parametrize(
    "group",
    [
        {"title": "", "items": ["Room"]},
        {"title": "Hotel", "items": []},
        {"title": "Hotel", "items": ["  "]},
        {"title": "Hotel", "items": [2]},
        {"title": "Hotel", "items": ["x" * 501]},
        {"title": "x" * 121, "items": ["Room"]},
        {"title": "Hotel", "items": ["Room\x00"]},
        {"title": "Hotel", "items": ["\ud800"]},
        {"title": "Hotel", "items": ["Room"], "id": "unexpected"},
    ],
)
def test_invalid_groups(group):
    with pytest.raises(ValidationError):
        PackageInclusionsUpdate(version=0, inclusions=[group], exclusions=[])


@pytest.mark.parametrize("version", [-1, "0", True])
def test_invalid_version(version):
    with pytest.raises(ValidationError):
        PackageInclusionsUpdate(version=version, inclusions=[], exclusions=[])


def test_protected_fields():
    with pytest.raises(ValidationError):
        PackageInclusionsUpdate.model_validate(
            {
                "version": 0,
                "inclusions": [],
                "exclusions": [],
                "package_id": str(uuid4()),
            }
        )


def test_group_limit():
    group = {"title": "Hotel", "items": ["Room"]}
    with pytest.raises(ValidationError):
        PackageInclusionsUpdate(
            version=0, inclusions=[group] * (MAX_GROUPS + 1), exclusions=[]
        )


def test_total_limit():
    group = {"title": "Hotel", "items": ["Room"] * 100}
    with pytest.raises(ValidationError):
        PackageInclusionsUpdate(
            version=0,
            inclusions=[group] * (MAX_TOTAL_ITEMS // 100),
            exclusions=[group],
        )


def test_public_serialization_hides_private_fields():
    row = SimpleNamespace(
        package_id=uuid4(),
        version=3,
        updated_at=datetime.now(UTC),
        inclusions=[{"title": "Hotel", "items": ["Room"]}],
        exclusions=[],
    )
    result = PackageInclusionsPublic.model_validate(row).model_dump()
    assert set(result) == {"inclusions", "exclusions"}


def test_missing_content_returns_empty():
    db = Mock(spec=Session)
    pkg_id = uuid4()
    db.get.side_effect = [SimpleNamespace(id=pkg_id), None]
    result = package_inclusions.read_admin(db, pkg_id)
    assert result.version == 0
    assert result.package_id == pkg_id
    assert result.inclusions == result.exclusions == []


def test_stale_save_rolls_back():
    db = Mock(spec=Session)
    pkg_id = uuid4()
    db.scalars.return_value.one_or_none.return_value = SimpleNamespace(id=pkg_id)
    db.get.return_value = SimpleNamespace(version=2)
    with pytest.raises(InclusionsConflictError):
        package_inclusions.save_admin(
            db, pkg_id, PackageInclusionsUpdate(version=1, inclusions=[], exclusions=[])
        )
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_update_existing_content():
    db = Mock(spec=Session)
    pkg_id = uuid4()
    db.scalars.return_value.one_or_none.return_value = SimpleNamespace(id=pkg_id)
    row = SimpleNamespace(
        package_id=pkg_id,
        version=2,
        inclusions=[],
        exclusions=[],
        updated_at=datetime.now(UTC),
    )
    db.get.return_value = row
    result = package_inclusions.save_admin(
        db,
        pkg_id,
        PackageInclusionsUpdate(
            version=2,
            inclusions=[{"title": "Hotel", "items": ["Room"]}],
            exclusions=[],
        ),
    )
    assert result.version == 3
    assert result.inclusions[0].items == ["Room"]
    db.commit.assert_called_once()


def test_non_draft_rejected():
    db = Mock(spec=Session)
    db.scalars.return_value.one_or_none.return_value = None
    db.get.return_value = SimpleNamespace(status="published")
    with pytest.raises(PackageNotEditableError):
        package_inclusions.save_admin(
            db,
            uuid4(),
            PackageInclusionsUpdate(version=0, inclusions=[], exclusions=[]),
        )
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_public_slug_must_exist():
    db = Mock(spec=Session)
    db.scalars.return_value.one_or_none.return_value = None
    with pytest.raises(PackageNotFoundError):
        package_inclusions.read_public(db, "draft")
    db.get.assert_not_called()
