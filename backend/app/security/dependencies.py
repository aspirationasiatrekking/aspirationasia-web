from typing import Annotated

from fastapi import Depends, HTTPException
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)
from sqlalchemy.orm import Session

from app.db.session import get_staff_db
from app.repositories.staff import StaffRepository
from app.security.jwt import (
    AuthenticationError,
    AuthenticationUnavailableError,
    JWTVerifier,
    VerifiedIdentity,
    get_jwt_verifier,
)
from app.services.authorization import (
    AuthorizationService,
    StaffPrincipal,
)

bearer_scheme = HTTPBearer(auto_error=False)


def get_verified_staff_identity(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    verifier: Annotated[
        JWTVerifier,
        Depends(get_jwt_verifier),
    ],
) -> VerifiedIdentity:
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        identity = verifier.verify(credentials.credentials)

    except AuthenticationError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    except AuthenticationUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail="Authentication service unavailable.",
        ) from exc

    if identity.aal != "aal2":
        raise HTTPException(
            status_code=403,
            detail="Multi-factor authentication required.",
        )

    return identity


def get_current_staff(
    identity: Annotated[
        VerifiedIdentity,
        Depends(get_verified_staff_identity),
    ],
    db: Annotated[Session, Depends(get_staff_db)],
) -> StaffPrincipal:
    repository = StaffRepository(db)

    if not repository.is_session_active(
        session_id=identity.session_id,
        auth_user_id=identity.user_id,
    ):
        raise HTTPException(
            status_code=401,
            detail="Session expired or revoked.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    service = AuthorizationService(repository)

    staff = service.resolve_staff(identity.user_id)

    if staff is None:
        raise HTTPException(
            status_code=403,
            detail="Staff access denied.",
        )

    return staff
