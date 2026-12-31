"""Private operations API and narrowly scoped public reservation intake."""

from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from typing import Annotated
from uuid import UUID

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, ValidationError
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from app.api.v1.package_details import read_json
from app.db.session import get_db, get_staff_db
from app.models import Package, PackageDetails, Role, StaffAccount, StaffRole
from app.models.operations import (
    bookings,
    customers,
    departure_capacity,
    operations_audit,
    reservation_requests,
)
from app.schemas.operations import (
    BookingChange,
    BookingCreate,
    BookingQuote,
    CustomerChange,
    CustomerCreate,
    DepartureChange,
    EmployeeChange,
    EmployeeLink,
    RequestDecision,
    ReservationRequest,
    SuperAdminAssignment,
)
from app.schemas.package_details import PackageDetailsPublic
from app.security.dependencies import get_current_staff
from app.services.authorization import StaffPrincipal
from app.services.operations import (
    OCCUPIED,
    can_transition,
    capacity_available,
    departure_kind,
    quote,
    today,
    valid_date,
)
from app.services.reservation_protection import verify_turnstile

router = APIRouter(prefix="/api/v1", tags=["Operations"])
Staff = Annotated[StaffPrincipal, Depends(get_current_staff)]
DB = Annotated[Session, Depends(get_staff_db)]
PublicDB = Annotated[Session, Depends(get_db)]
NO_STORE = {"Cache-Control": "private, no-store"}
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=100000)]
Search = Annotated[str, Query(max_length=200)]


def fail(code: int, detail: str) -> HTTPException:
    return HTTPException(code, detail, headers=NO_STORE)


def require(staff: StaffPrincipal, *permissions: str) -> None:
    if not all(p in staff.permissions for p in permissions):
        raise fail(403, "Permission required.")


async def body(request: Request, model: type[BaseModel]):
    raw = await read_json(request)
    if len(raw) > 16384:
        raise fail(413, "Request too large.")
    try:
        return model.model_validate_json(raw)
    except ValidationError as exc:
        location = ".".join(
            str(p)
            for p in exc.errors(
                include_input=False, include_context=False, include_url=False
            )[0]["loc"]
        )
        raise fail(422, f"Check input: {location or 'request'}.") from exc


def audit(db: Session, staff: StaffPrincipal, action: str, entity_id: UUID) -> None:
    db.execute(
        sa.insert(operations_audit).values(
            actor_id=staff.staff_id, action=action, entity_id=entity_id
        )
    )


def one(db: Session, stmt):
    row = db.execute(stmt).mappings().one_or_none()
    return SimpleNamespace(**row) if row is not None else None


def paged(db: Session, stmt, limit: int, offset: int) -> dict:
    total = db.scalar(
        sa.select(sa.func.count()).select_from(stmt.order_by(None).subquery())
    )
    rows = db.execute(stmt.limit(limit).offset(offset)).mappings().all()
    return {
        "items": [dict(row) for row in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def search_filter(column, value: str):
    return column.icontains(value, autoescape=True)


def row_or_404(db: Session, table, key: UUID, *, lock: bool = False):
    stmt = sa.select(table).where(table.c.id == key)
    row = one(db, stmt.with_for_update() if lock else stmt)
    if row is None:
        raise fail(404, "Record not found.")
    return row


def staff_manager(db: Session, staff: StaffPrincipal) -> None:
    require(staff, "staff.read", "staff.manage", "roles.manage")
    is_super = db.scalar(
        sa.select(
            sa.exists().where(
                StaffRole.staff_account_id == staff.staff_id,
                StaffRole.role_id == Role.id,
                Role.code == "super_admin",
                Role.is_active.is_(True),
            )
        )
    )
    if not is_super:
        raise fail(403, "Only a super administrator may manage employees.")
    if not db.scalar(
        sa.text(
            "SELECT to_regprocedure('app_auth_guard.staff_identity_matches(uuid,text)') IS NOT NULL"
        )
    ):
        raise fail(
            503, "Install the staff operations guard in Supabase SQL Editor first."
        )


@router.get("/admin/operations/employees")
def list_employees(
    response: Response,
    staff: Staff,
    db: DB,
    limit: Limit = 50,
    offset: Offset = 0,
    search: Search = "",
):
    require(staff, "staff.read")
    response.headers.update(NO_STORE)
    role_names = (
        sa.select(sa.func.array_agg(Role.code))
        .select_from(Role)
        .join(StaffRole, Role.id == StaffRole.role_id)
        .where(StaffRole.staff_account_id == StaffAccount.id)
        .correlate(StaffAccount)
        .scalar_subquery()
    )
    stmt = sa.select(
        StaffAccount.id,
        StaffAccount.display_name,
        StaffAccount.email,
        StaffAccount.status,
        StaffAccount.created_at,
        StaffAccount.updated_at,
        role_names.label("roles"),
    )
    if search:
        stmt = stmt.where(
            sa.or_(
                search_filter(StaffAccount.display_name, search),
                search_filter(StaffAccount.email, search),
            )
        )
    return paged(
        db, stmt.order_by(StaffAccount.display_name, StaffAccount.id), limit, offset
    )


def manage_employee(
    db: Session,
    staff: StaffPrincipal,
    target: UUID | None,
    auth_id: UUID | None,
    name: str,
    email: str,
    role: str,
    status: str,
    expected_at: datetime | None = None,
):
    try:
        result = db.scalar(
            sa.text(
                "SELECT app.manage_employee(:actor,:target,:auth_id,:name,:email,:role,:status,:expected_at)"
            ),
            {
                "actor": staff.staff_id,
                "target": target,
                "auth_id": auth_id,
                "name": name,
                "email": email,
                "role": role,
                "status": status,
                "expected_at": expected_at,
            },
        )
        if result is None:
            raise fail(409, "Employee changed or no longer exists. Reload.")
        db.commit()
        return {"id": result}
    except IntegrityError as exc:
        db.rollback()
        raise fail(409, "Account is already linked or the role is invalid.") from exc
    except DBAPIError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "42501":
            raise fail(403, "Protected employee account.") from exc
        raise fail(503, "Employee operation unavailable.") from exc


@router.post("/admin/operations/employees", status_code=201)
async def link_employee(request: Request, response: Response, staff: Staff, db: DB):
    staff_manager(db, staff)
    response.headers.update(NO_STORE)
    payload = await body(request, EmployeeLink)
    if not db.scalar(
        sa.text("SELECT app_auth_guard.staff_identity_matches(:id,:email)"),
        {"id": payload.auth_user_id, "email": payload.email},
    ):
        raise fail(
            422, "Use the ID and verified email of a confirmed Supabase Auth user."
        )
    return manage_employee(
        db,
        staff,
        None,
        payload.auth_user_id,
        payload.name,
        payload.email,
        payload.role,
        "active",
    )


@router.get("/admin/operations/super-admin/eligibility")
def super_admin_assignment_eligibility(response: Response, staff: Staff, db: DB):
    staff_manager(db, staff)
    response.headers.update(NO_STORE)
    return {"eligible": True}


@router.post("/admin/operations/super-admin/assign", status_code=201)
async def assign_super_admin(
    request: Request, response: Response, staff: Staff, db: DB
):
    staff_manager(db, staff)
    response.headers.update(NO_STORE)
    payload = await body(request, SuperAdminAssignment)

    try:
        result = db.scalar(
            sa.text("SELECT app.assign_super_admin(:actor,:auth_id,:email,:name)"),
            {
                "actor": staff.staff_id,
                "auth_id": payload.auth_user_id,
                "email": payload.email,
                "name": payload.name,
            },
        )
        if result is None:
            db.rollback()
            raise fail(503, "Super Admin assignment unavailable.")
        db.commit()
        return {"status": "assigned"}
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23514":
            raise fail(
                422, "Target must be a confirmed, non-anonymous Auth user."
            ) from exc
        raise fail(409, "The Auth account is already linked.") from exc
    except DBAPIError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "42501":
            raise fail(403, "Super Admin assignment denied.") from exc
        raise fail(503, "Super Admin assignment unavailable.") from exc


@router.put("/admin/operations/employees/{employee_id}")
async def change_employee(
    employee_id: UUID, request: Request, response: Response, staff: Staff, db: DB
):
    staff_manager(db, staff)
    response.headers.update(NO_STORE)
    payload = await body(request, EmployeeChange)
    return manage_employee(
        db,
        staff,
        employee_id,
        None,
        payload.name,
        "",
        payload.role,
        payload.status,
        payload.expected_updated_at,
    )


@router.get("/admin/operations/customers")
def list_customers(
    response: Response,
    staff: Staff,
    db: DB,
    limit: Limit = 50,
    offset: Offset = 0,
    search: Search = "",
):
    require(staff, "customers.read")
    response.headers.update(NO_STORE)
    count = (
        sa.select(sa.func.count())
        .select_from(bookings)
        .where(bookings.c.customer_id == customers.c.id)
        .correlate(customers)
        .scalar_subquery()
    )
    stmt = sa.select(customers, count.label("booking_count"))
    if search:
        stmt = stmt.where(
            sa.or_(
                *(
                    search_filter(customers.c[k], search)
                    for k in ("name", "email", "phone", "country")
                )
            )
        )
    return paged(
        db, stmt.order_by(customers.c.created_at.desc(), customers.c.id), limit, offset
    )


@router.post("/admin/operations/customers", status_code=201)
async def create_customer(request: Request, response: Response, staff: Staff, db: DB):
    require(staff, "customers.read", "customers.manage")
    response.headers.update(NO_STORE)
    payload = await body(request, CustomerCreate)
    result = db.scalar(
        insert(customers)
        .values(**payload.model_dump())
        .on_conflict_do_nothing(index_elements=[customers.c.email])
        .returning(customers.c.id)
    )
    if result is None:
        raise fail(409, "A customer with this email already exists.")
    audit(db, staff, "customer.create", result)
    db.commit()
    return {"id": result}


@router.put("/admin/operations/customers/{customer_id}")
async def update_customer(
    customer_id: UUID, request: Request, response: Response, staff: Staff, db: DB
):
    require(staff, "customers.read", "customers.manage")
    response.headers.update(NO_STORE)
    payload = await body(request, CustomerChange)
    try:
        result = db.scalar(
            sa.update(customers)
            .where(
                customers.c.id == customer_id, customers.c.version == payload.version
            )
            .values(
                **payload.model_dump(exclude={"version"}),
                version=customers.c.version + 1,
                updated_at=datetime.now(UTC),
            )
            .returning(customers.c.id)
        )
        if result is None:
            raise fail(409, "Customer changed or no longer exists. Reload.")
        audit(db, staff, "customer.update", result)
        db.commit()
        return {"id": result}
    except IntegrityError as exc:
        db.rollback()
        raise fail(409, "Email already belongs to another customer.") from exc


def lock_package(db: Session, package_id: UUID) -> tuple[Package, PackageDetailsPublic]:
    if not db.scalar(
        sa.text("SELECT app.lock_booking_package(:id)"), {"id": package_id}
    ):
        raise fail(
            409, "Only published packages can receive new or confirmed bookings."
        )
    pkg = db.get(Package, package_id, populate_existing=True)
    if pkg is None:
        raise fail(404, "Package not found.")
    info = db.get(PackageDetails, package_id, populate_existing=True)
    return pkg, PackageDetailsPublic.model_validate(
        info.details
    ) if info else PackageDetailsPublic()


def new_booking(
    db: Session,
    staff: StaffPrincipal,
    *,
    customer_id: UUID,
    package_id: UUID,
    start: date,
    people: int,
    source: str,
    notes: str = "",
    request_id: UUID | None = None,
    custom: int | None = None,
) -> UUID:
    if not valid_date(start, today()):
        raise fail(
            422,
            "Choose a departure between today and two years from today (Nepal time).",
        )
    pkg, details = lock_package(db, package_id)
    row_or_404(db, customers, customer_id)
    try:
        kind = departure_kind(details, start)
    except ValueError as exc:
        raise fail(409, str(exc)) from exc
    price = custom if custom is not None else quote(details, people)
    result = db.scalar(
        sa.insert(bookings)
        .values(
            customer_id=customer_id,
            package_id=package_id,
            request_id=request_id,
            package_title=pkg.title,
            start_date=start,
            end_date=start + timedelta(days=pkg.duration_value - 1),
            people=people,
            source=source,
            departure_kind=kind,
            currency=details.currency,
            unit_minor=price,
            notes=notes,
        )
        .returning(bookings.c.id)
    )
    audit(db, staff, "booking.create", result)
    return result


def booking_query():
    return (
        sa.select(
            bookings,
            customers.c.name.label("customer_name"),
            customers.c.email.label("customer_email"),
        )
        .select_from(bookings)
        .join(customers, bookings.c.customer_id == customers.c.id)
    )


@router.get("/admin/operations/bookings")
def list_bookings(
    response: Response,
    staff: Staff,
    db: DB,
    limit: Limit = 50,
    offset: Offset = 0,
    search: Search = "",
    customer_id: UUID | None = None,
    status: Annotated[
        str, Query(pattern="^(pending|confirmed|in_progress|completed|cancelled)?$")
    ] = "",
):
    require(staff, "bookings.read")
    response.headers.update(NO_STORE)
    stmt = booking_query()
    if customer_id:
        stmt = stmt.where(bookings.c.customer_id == customer_id)
    if status:
        stmt = stmt.where(bookings.c.status == status)
    if search:
        stmt = stmt.where(
            sa.or_(
                search_filter(bookings.c.package_title, search),
                search_filter(customers.c.name, search),
                search_filter(customers.c.email, search),
                search_filter(sa.cast(bookings.c.id, sa.String), search),
            )
        )
    return paged(
        db, stmt.order_by(bookings.c.created_at.desc(), bookings.c.id), limit, offset
    )


@router.post("/admin/operations/bookings", status_code=201)
async def create_booking(request: Request, response: Response, staff: Staff, db: DB):
    require(staff, "bookings.read", "bookings.manage", "customers.read")
    response.headers.update(NO_STORE)
    payload = await body(request, BookingCreate)
    result = new_booking(
        db,
        staff,
        customer_id=payload.customer_id,
        package_id=payload.package_id,
        start=payload.start_date,
        people=payload.people,
        source=payload.source,
        notes=payload.notes,
        custom=payload.custom_unit_minor,
    )
    db.commit()
    return {"id": result}


def seats(db: Session, package_id: UUID, start: date) -> int:
    return db.scalar(
        sa.select(sa.func.coalesce(sa.func.sum(bookings.c.people), 0)).where(
            bookings.c.package_id == package_id,
            bookings.c.start_date == start,
            bookings.c.departure_kind == "fixed",
            bookings.c.status.in_(OCCUPIED),
        )
    )


@router.put("/admin/operations/bookings/{booking_id}")
async def change_booking(
    booking_id: UUID, request: Request, response: Response, staff: Staff, db: DB
):
    require(staff, "bookings.read", "bookings.manage")
    response.headers.update(NO_STORE)
    payload = await body(request, BookingChange)
    # Lock package first for confirmation/capacity changes; then lock booking.
    previous = row_or_404(db, bookings, booking_id)
    details = None
    if payload.target == "confirmed":
        _, details = lock_package(db, previous.package_id)
    row = row_or_404(db, bookings, booking_id, lock=True)
    if row.version != payload.version or not can_transition(row.status, payload.target):
        raise fail(409, "Invalid or outdated booking transition. Reload.")
    if payload.target == "confirmed":
        if row.unit_minor is None or row.start_date < today():
            raise fail(409, "A quoted price and non-past departure are required.")
        try:
            if departure_kind(details, row.start_date) != row.departure_kind:
                raise fail(
                    409, "Departure changed. Cancel and create a replacement booking."
                )
        except ValueError as exc:
            raise fail(409, str(exc)) from exc
        if row.departure_kind == "fixed":
            capacity = db.scalar(
                sa.select(departure_capacity.c.capacity).where(
                    departure_capacity.c.package_id == row.package_id,
                    departure_capacity.c.start_date == row.start_date,
                )
            )
            if not capacity_available(
                capacity, seats(db, row.package_id, row.start_date), row.people
            ):
                raise fail(
                    409,
                    "Set departure capacity or reduce group size; insufficient seats.",
                )
    if payload.target == "in_progress" and row.start_date > today():
        raise fail(409, "Trip has not started.")
    if payload.target == "completed" and row.end_date > today():
        raise fail(409, "Trip has not ended.")
    db.execute(
        sa.update(bookings)
        .where(bookings.c.id == booking_id)
        .values(
            status=payload.target, version=row.version + 1, updated_at=datetime.now(UTC)
        )
    )
    audit(db, staff, "booking." + payload.target, booking_id)
    db.commit()
    return {"id": booking_id}


@router.put("/admin/operations/bookings/{booking_id}/quote")
async def edit_quote(
    booking_id: UUID, request: Request, response: Response, staff: Staff, db: DB
):
    require(staff, "bookings.read", "bookings.manage")
    response.headers.update(NO_STORE)
    payload = await body(request, BookingQuote)
    row = row_or_404(db, bookings, booking_id, lock=True)
    if row.status != "pending" or row.version != payload.version:
        raise fail(409, "Only current pending bookings can be quoted.")
    db.execute(
        sa.update(bookings)
        .where(bookings.c.id == booking_id)
        .values(
            unit_minor=payload.unit_minor,
            notes=payload.notes,
            version=row.version + 1,
            updated_at=datetime.now(UTC),
        )
    )
    audit(db, staff, "booking.quote", booking_id)
    db.commit()
    return {"id": booking_id}


@router.get("/admin/operations/capacity")
def list_capacity(
    response: Response,
    staff: Staff,
    db: DB,
    limit: Limit = 50,
    offset: Offset = 0,
    package_id: UUID | None = None,
):
    require(staff, "bookings.read")
    response.headers.update(NO_STORE)
    query = """
        SELECT p.id AS package_id,p.title AS package_title,(d->>'start_date')::date AS start_date,
            d->>'status' AS status,coalesce(d->>'note','') AS note,c.capacity,
            coalesce(b.used,0) AS occupied
        FROM app.packages p JOIN app.package_details pd ON pd.package_id=p.id
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(pd.details->'departures','[]'::jsonb)) d
        LEFT JOIN app.departure_capacity c ON c.package_id=p.id AND c.start_date::text=d->>'start_date'
        LEFT JOIN LATERAL (SELECT sum(people) AS used FROM app.bookings b
            WHERE b.package_id=p.id AND b.start_date::text=d->>'start_date' AND b.departure_kind='fixed'
            AND b.status IN ('confirmed','in_progress','completed')) b ON true
        WHERE p.status='published' AND (CAST(:package_id AS uuid) IS NULL OR p.id=CAST(:package_id AS uuid))
    """
    args = {"package_id": package_id}
    total = db.scalar(sa.text("SELECT count(*) FROM (" + query + ") departures"), args)
    rows = db.execute(
        sa.text(query + " ORDER BY start_date,package_id LIMIT :limit OFFSET :offset"),
        {**args, "limit": limit, "offset": offset},
    ).mappings()
    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.put("/admin/operations/capacity")
async def set_capacity(request: Request, response: Response, staff: Staff, db: DB):
    require(staff, "bookings.read", "bookings.manage")
    response.headers.update(NO_STORE)
    payload = await body(request, DepartureChange)
    if not valid_date(payload.start_date, today()):
        raise fail(422, "Choose a valid future date.")
    result = db.scalar(
        sa.text(
            "SELECT app.manage_departure(:package_id,:start_date,:capacity,:status,:note)"
        ),
        payload.model_dump(),
    )
    if not result:
        raise fail(
            409,
            "Departure cannot be saved. Check capacity, active bookings, package status and date.",
        )
    audit(db, staff, "departure.manage", payload.package_id)
    db.commit()
    return {"ok": True}


@router.get("/packages/{slug}/departures")
def public_departures(slug: str, response: Response, db: PublicDB):
    response.headers.update(NO_STORE)
    if not 1 <= len(slug) <= 200:
        raise fail(404, "Package not found.")
    return db.scalar(sa.text("SELECT app.public_departures(:slug)"), {"slug": slug})


@router.get("/admin/operations/requests")
def list_requests(
    response: Response,
    staff: Staff,
    db: DB,
    limit: Limit = 50,
    offset: Offset = 0,
    status: Annotated[str, Query(pattern="^(pending|accepted|declined)?$")] = "pending",
):
    require(staff, "bookings.read", "customers.read")
    response.headers.update(NO_STORE)
    stmt = (
        sa.select(reservation_requests, Package.title.label("package_title"))
        .select_from(reservation_requests)
        .join(Package, reservation_requests.c.package_id == Package.id)
    )
    if status:
        stmt = stmt.where(reservation_requests.c.status == status)
    return paged(
        db,
        stmt.order_by(
            reservation_requests.c.created_at.desc(), reservation_requests.c.id
        ),
        limit,
        offset,
    )


@router.put("/admin/operations/requests/{request_id}")
async def decide_request(
    request_id: UUID, request: Request, response: Response, staff: Staff, db: DB
):
    require(
        staff, "bookings.read", "bookings.manage", "customers.read", "customers.manage"
    )
    response.headers.update(NO_STORE)
    payload = await body(request, RequestDecision)
    row = row_or_404(db, reservation_requests, request_id, lock=True)
    if row.status != "pending":
        raise fail(409, "Request already reviewed.")
    if not payload.accept:
        db.execute(
            sa.update(reservation_requests)
            .where(reservation_requests.c.id == request_id)
            .values(status="declined")
        )
        audit(db, staff, "request.decline", request_id)
        db.commit()
        return {"id": request_id}
    # Accept only after staff confirms the sender. Match by normalized email,
    # never overwrite existing contact data based on an unverified public form.
    customer_id = db.scalar(
        insert(customers)
        .values(name=row.name, email=row.email, phone=row.phone, country=row.country)
        .on_conflict_do_nothing(index_elements=[customers.c.email])
        .returning(customers.c.id)
    )
    if customer_id is None:
        customer_id = db.scalar(
            sa.select(customers.c.id).where(customers.c.email == row.email)
        )
    else:
        audit(db, staff, "customer.create", customer_id)
    result = new_booking(
        db,
        staff,
        customer_id=customer_id,
        package_id=row.package_id,
        start=row.start_date,
        people=row.people,
        source="website",
        notes=row.message,
        request_id=request_id,
    )
    db.execute(
        sa.update(reservation_requests)
        .where(reservation_requests.c.id == request_id)
        .values(status="accepted")
    )
    audit(db, staff, "request.accept", request_id)
    db.commit()
    return {"id": result}


@router.get("/admin/operations/summary")
def summary(response: Response, staff: Staff, db: DB):
    response.headers.update(NO_STORE)
    require(staff, "admin.access")
    result: dict = {}
    if staff.has_permission("customers.read"):
        result["customers"] = db.scalar(
            sa.select(sa.func.count()).select_from(customers)
        )
    if staff.has_permission("bookings.read"):
        result["statuses"] = dict(
            db.execute(
                sa.select(bookings.c.status, sa.func.count()).group_by(
                    bookings.c.status
                )
            )
            .tuples()
            .all()
        )
        result["pending_requests"] = db.scalar(
            sa.select(sa.func.count())
            .select_from(reservation_requests)
            .where(reservation_requests.c.status == "pending")
        )
        result["top_packages"] = [
            dict(r)
            for r in db.execute(
                sa.select(
                    bookings.c.package_title.label("title"),
                    sa.func.count().label("count"),
                )
                .where(bookings.c.status.in_(OCCUPIED))
                .group_by(bookings.c.package_title)
                .order_by(sa.func.count().desc(), bookings.c.package_title)
                .limit(5)
            ).mappings()
        ]
    return result


@router.post("/reservations", status_code=201)
async def public_request(request: Request, response: Response, db: PublicDB):
    response.headers.update(NO_STORE)
    payload = await body(request, ReservationRequest)
    if not valid_date(payload.start_date, today()):
        raise fail(422, "Choose a valid future travel date.")
    await verify_turnstile(payload.turnstile_token)
    result = db.scalar(
        sa.text(
            "SELECT app.submit_reservation_v2(:submission_id,:slug,:name,:email,:phone,:country,:start_date,:people,:message)"
        ),
        payload.model_dump(exclude={"turnstile_token"}),
    )
    if result is None:
        raise fail(
            409,
            "Request unavailable or already pending for this trip. Contact our team for changes.",
        )
    db.commit()
    return {"reference": result, "status": "pending"}
