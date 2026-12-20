from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy.orm import Session

from app.schemas.package_details import Departure, PackageDetailsUpdate
from app.services import package_details as service


def test_new_past_departure_rejected():
    db = Mock(spec=Session)
    db.scalars.return_value.one_or_none.return_value = SimpleNamespace(status="draft")
    db.get.return_value = None
    yesterday = (
        datetime.now(ZoneInfo("Asia/Kathmandu")).date() - timedelta(days=1)
    ).isoformat()

    with pytest.raises(service.DetailsConflictError, match="New departures"):
        service.save_admin(
            db,
            uuid4(),
            PackageDetailsUpdate(
                version=0, departures=[Departure(start_date=yesterday)]
            ),
        )

    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_existing_past_departure_can_be_retained():
    db = Mock(spec=Session)
    db.scalars.return_value.one_or_none.return_value = SimpleNamespace(status="draft")
    yesterday = (
        datetime.now(ZoneInfo("Asia/Kathmandu")).date() - timedelta(days=1)
    ).isoformat()
    row = SimpleNamespace(
        version=1, details={"departures": [{"start_date": yesterday}]}, updated_at=None
    )
    db.get.return_value = row

    result = service.save_admin(
        db,
        uuid4(),
        PackageDetailsUpdate(
            version=1, departures=[Departure(start_date=yesterday, status="cancelled")]
        ),
    )

    assert result.departures[0].status == "cancelled"
    db.commit.assert_called_once()
