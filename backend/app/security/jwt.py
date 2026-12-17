import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal
from uuid import UUID

import jwt
from jwt import PyJWKClient
from jwt.exceptions import (
    InvalidTokenError,
    PyJWKClientConnectionError,
    PyJWKClientError,
)

from app.core.config import get_auth_settings

logger = logging.getLogger(__name__)


class AuthenticationError(Exception):
    pass


class AuthenticationUnavailableError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class VerifiedIdentity:
    user_id: UUID
    session_id: UUID
    aal: Literal["aal1", "aal2"]


class JWTVerifier:
    def __init__(
        self,
        issuer: str,
        audience: str,
        jwks_url: str,
    ):
        self.issuer = issuer
        self.audience = audience

        self.jwks_client = PyJWKClient(
            jwks_url,
            cache_jwk_set=True,
            lifespan=300,
            timeout=5,
        )

    def verify(self, token: str) -> VerifiedIdentity:
        if not token or len(token) > 16384:
            raise AuthenticationError("Invalid access token.")

        try:
            header = jwt.get_unverified_header(token)

            if header.get("alg") != "ES256":
                raise AuthenticationError("Unsupported signing algorithm.")

            kid = header.get("kid")

            if not isinstance(kid, str) or not kid:
                raise AuthenticationError("Invalid signing key identifier.")

            signing_key = self.jwks_client.get_signing_key_from_jwt(token)

            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256"],
                audience=self.audience,
                issuer=self.issuer,
                options={
                    "require": [
                        "sub",
                        "iss",
                        "aud",
                        "exp",
                        "iat",
                        "aal",
                        "session_id",
                        "role",
                        "is_anonymous",
                    ]
                },
            )

        except PyJWKClientConnectionError as exc:
            raise AuthenticationUnavailableError(
                "Authentication service unavailable."
            ) from exc

        except (InvalidTokenError, PyJWKClientError) as exc:
            logger.warning(
                "JWT verification rejected: %s",
                type(exc).__name__,
            )

            raise AuthenticationError("Invalid or expired access token.") from exc

        if claims["role"] != "authenticated":
            raise AuthenticationError("Invalid authentication role.")

        if claims["is_anonymous"] is not False:
            raise AuthenticationError("Anonymous access is not allowed.")

        aal = claims["aal"]

        if aal not in ("aal1", "aal2"):
            raise AuthenticationError("Invalid authentication assurance level.")

        user_id = claims["sub"]
        session_id = claims["session_id"]

        if not isinstance(user_id, str):
            raise AuthenticationError("Invalid user identifier.")

        if not isinstance(session_id, str):
            raise AuthenticationError("Invalid session identifier.")

        try:
            return VerifiedIdentity(
                user_id=UUID(user_id),
                session_id=UUID(session_id),
                aal=aal,
            )

        except ValueError as exc:
            raise AuthenticationError("Invalid identity claims.") from exc


@lru_cache
def get_jwt_verifier() -> JWTVerifier:
    settings = get_auth_settings()

    return JWTVerifier(
        issuer=settings.issuer,
        audience=settings.audience,
        jwks_url=settings.jwks_url,
    )
