"""Server-authoritative quotes and booking lifecycle rules."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.schemas.package_details import PackageDetailsPublic

TRANSITIONS = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"in_progress", "cancelled"},
    "in_progress": {"completed"},
    "completed": set(),
    "cancelled": set(),
}
OCCUPIED = ("confirmed", "in_progress", "completed")


def today() -> date:
    return datetime.now(ZoneInfo("Asia/Kathmandu")).date()


def valid_date(start: date, current: date) -> bool:
    return current <= start <= current + timedelta(days=730)


def departure_kind(details: PackageDetailsPublic, start: date) -> str:
    departure = next(
        (d for d in details.departures if d.start_date == start.isoformat()), None
    )
    if departure is None:
        return "private"
    if departure.status in ("sold_out", "cancelled"):
        raise ValueError("This departure is not available.")
    return "fixed"


def quote(details: PackageDetailsPublic, people: int) -> int | None:
    tier = next(
        (p for p in details.prices if p.min_people <= people <= p.max_people), None
    )
    return (tier.sale_minor or tier.price_minor) if tier else None


def can_transition(current: str, target: str) -> bool:
    return target in TRANSITIONS.get(current, set())


def capacity_available(capacity: int | None, occupied: int, people: int) -> bool:
    return capacity is not None and occupied + people <= capacity
