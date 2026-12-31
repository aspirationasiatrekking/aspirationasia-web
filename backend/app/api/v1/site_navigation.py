from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import ValidationError
from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from app.api.v1.package_details import read_json
from app.db.session import get_db, get_staff_db
from app.models import Package, PackageDetails, PackageGalleryImage, SiteNavigation
from app.schemas.site_navigation import NavigationConfig, NavigationUpdate
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal

router = APIRouter(prefix="/api/v1", tags=["Navigation"])
Staff = Annotated[StaffPrincipal, Depends(get_current_staff)]
StaffDB = Annotated[Session, Depends(get_staff_db)]
PublicDB = Annotated[Session, Depends(get_db)]
NO_STORE = {"Cache-Control": "private, no-store"}


def require_read(staff: Staff) -> None:
    if not {"navigation.read", "packages.read"} <= staff.permissions:
        raise HTTPException(
            403, "Navigation read permission required.", headers=NO_STORE
        )


def require_write(staff: Staff) -> None:
    require_read(staff)
    if "navigation.manage" not in staff.permissions:
        raise HTTPException(
            403, "Navigation manage permission required.", headers=NO_STORE
        )


async def read_update(request: Request) -> NavigationUpdate:
    raw = await read_json(request)
    try:
        return NavigationUpdate.model_validate_json(raw)
    except ValidationError as exc:
        raise HTTPException(
            422, "Invalid navigation structure.", headers=NO_STORE
        ) from exc


@router.get("/admin/navigation", dependencies=[Depends(require_read)])
def get_admin(response: Response, db: StaffDB):
    response.headers.update(NO_STORE)
    row = db.get(SiteNavigation, 1)
    if row is None:
        raise HTTPException(503, "Navigation is not initialized.", headers=NO_STORE)
    return {**row.config, "version": row.version}


@router.put("/admin/navigation", dependencies=[Depends(require_write)])
def save_admin(
    response: Response,
    db: StaffDB,
    payload: Annotated[NavigationUpdate, Depends(read_update)],
):
    response.headers.update(NO_STORE)
    config = NavigationConfig.model_validate(payload.model_dump(exclude={"version"}))
    requested = config.assigned_ids()
    if requested:
        found = set(
            db.scalars(select(Package.id).where(Package.id.in_(requested))).all()
        )
        if found != requested:
            raise HTTPException(422, "Unknown package assignment.", headers=NO_STORE)
    result = db.execute(
        update(SiteNavigation)
        .where(SiteNavigation.id == 1, SiteNavigation.version == payload.version)
        .values(config=config.model_dump(mode="json"), version=payload.version + 1)
    )
    if result.rowcount != 1:
        raise HTTPException(
            409, "Navigation changed elsewhere. Reload before saving.", headers=NO_STORE
        )
    db.commit()
    return {**config.model_dump(mode="json"), "version": payload.version + 1}


def public_cards(db: Session, ids: set[UUID]) -> dict:
    if not ids:
        return {}
    # One cover lookup per package inside SQL, not one HTTP request per card.
    cover = (
        select(PackageGalleryImage.id)
        .where(PackageGalleryImage.package_id == Package.id)
        .order_by(PackageGalleryImage.position)
        .limit(1)
        .correlate(Package)
        .scalar_subquery()
    )
    rows = db.execute(
        select(
            Package.id,
            Package.title,
            Package.slug,
            Package.duration_value,
            cover.label("cover_id"),
            PackageDetails.details,
        )
        .outerjoin(PackageDetails, PackageDetails.package_id == Package.id)
        .where(Package.id.in_(ids), Package.status == "published")
    ).all()
    cards = {}
    for row in rows:
        details = row.details or {}
        prices = details.get("prices", [])
        price = min(
            (tier.get("sale_minor") or tier["price_minor"] for tier in prices),
            default=None,
        )
        regular = min((tier["price_minor"] for tier in prices), default=None)
        cards[str(row.id)] = {
            "id": str(row.id),
            "title": row.title,
            "slug": row.slug,
            "duration_value": row.duration_value,
            "cover_id": str(row.cover_id) if row.cover_id else None,
            "currency": details.get("currency", "USD"),
            "price_minor": price,
            "regular_minor": regular,
        }
    return cards


@router.get("/navigation")
def get_public(response: Response, db: PublicDB):
    response.headers["Cache-Control"] = "no-store"
    config = db.execute(text("SELECT app.public_navigation()")).scalar_one()
    if config is None:
        raise HTTPException(503, "Navigation is not initialized.")
    latest = list(
        db.scalars(
            select(Package.id)
            .where(Package.status == "published")
            .order_by(Package.published_at.desc(), Package.id)
            .limit(18)
        ).all()
    )
    ids = {UUID(pid) for pid in config["featured_ids"]}
    for group in config["groups"]:
        ids.update(UUID(pid) for pid in group["package_ids"])
        for subgroup in group["subgroups"]:
            ids.update(UUID(pid) for pid in subgroup["package_ids"])
    cards = public_cards(db, ids.union(latest))
    for group in config["groups"]:
        group["package_ids"] = [pid for pid in group["package_ids"] if pid in cards]
        for subgroup in group["subgroups"]:
            subgroup["package_ids"] = [
                pid for pid in subgroup["package_ids"] if pid in cards
            ]
    config["featured_ids"] = [pid for pid in config["featured_ids"] if pid in cards]
    return {
        **config,
        "latest_ids": [str(pid) for pid in latest if str(pid) in cards],
        "packages": cards,
    }


@router.get("/catalog")
def catalog(
    response: Response,
    db: PublicDB,
    query: Annotated[str, Query(max_length=200)] = "",
    offset: Annotated[int, Query(ge=0, le=100000)] = 0,
):
    response.headers["Cache-Control"] = "no-store"
    statement = select(Package.id).where(Package.status == "published")
    if query.strip():
        term = query.strip()
        statement = statement.where(
            Package.title.icontains(term, autoescape=True)
            | Package.slug.icontains(term, autoescape=True)
        )
    ids = list(
        db.scalars(
            statement.order_by(Package.published_at.desc(), Package.id)
            .offset(offset)
            .limit(25)
        ).all()
    )
    cards = public_cards(db, set(ids[:24]))
    return {
        "items": [cards[str(pid)] for pid in ids[:24] if str(pid) in cards],
        "has_more": len(ids) > 24,
    }
