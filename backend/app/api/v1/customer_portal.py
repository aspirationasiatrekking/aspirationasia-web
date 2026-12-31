from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.api.v1.operations import NO_STORE, PublicDB, body, fail
from app.schemas.operations import CustomerProfile
from app.security.dependencies import bearer_scheme
from app.security.jwt import (
    AuthenticationError,
    AuthenticationUnavailableError,
    JWTVerifier,
    get_jwt_verifier,
)

router = APIRouter(prefix="/api/v1/account", tags=["Customer account"])
Credential = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)]
Verifier = Annotated[JWTVerifier, Depends(get_jwt_verifier)]


def identity(db: PublicDB, credentials: Credential, verifier: Verifier):
    if credentials is None:
        raise fail(401, "Sign in to your customer account.")
    try:
        user = verifier.verify(credentials.credentials)
    except AuthenticationError as exc:
        raise fail(401, "Customer session expired.") from exc
    except AuthenticationUnavailableError as exc:
        raise fail(503, "Authentication unavailable.") from exc
    try:
        email = db.scalar(
            text("SELECT app_auth_guard.customer_session_email(:session,:user_id)"),
            {"session": user.session_id, "user_id": user.user_id},
        )
    except DBAPIError as exc:
        raise fail(503, "Customer account service unavailable.") from exc
    if not email:
        raise fail(403, "A verified non-staff customer account is required.")
    return user.user_id, email


CustomerIdentity = Annotated[tuple, Depends(identity)]


@router.get("")
def account(response: Response, db: PublicDB, customer: CustomerIdentity):
    response.headers.update(NO_STORE)
    result = db.scalar(
        text("SELECT app.customer_portal_read(:id,:email)"),
        {"id": customer[0], "email": customer[1]},
    )
    if result is None:
        raise fail(409, "Contact support to update your account email.")
    return result


@router.put("")
async def update_account(
    request: Request, response: Response, db: PublicDB, customer: CustomerIdentity
):
    response.headers.update(NO_STORE)
    payload = await body(request, CustomerProfile)
    if not db.scalar(
        text("SELECT app.customer_portal_save(:id,:email,:name,:phone,:country)"),
        {"id": customer[0], "email": customer[1], **payload.model_dump()},
    ):
        raise fail(409, "Unable to save customer profile.")
    db.commit()
    return {"ok": True}
