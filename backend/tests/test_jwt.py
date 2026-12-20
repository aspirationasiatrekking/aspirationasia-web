from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.security.jwt import (
    AuthenticationError,
    JWTVerifier,
)

ISSUER = "https://test-project.supabase.co/auth/v1"
AUDIENCE = "authenticated"


@pytest.fixture
def private_key():
    return ec.generate_private_key(ec.SECP256R1())


@pytest.fixture
def verifier(private_key):
    verifier = JWTVerifier(
        issuer=ISSUER,
        audience=AUDIENCE,
        jwks_url=f"{ISSUER}/.well-known/jwks.json",
    )

    verifier.jwks_client = Mock()

    verifier.jwks_client.get_signing_key_from_jwt.return_value = SimpleNamespace(
        key=private_key.public_key()
    )

    return verifier


@pytest.fixture
def claims():
    now = datetime.now(UTC)

    return {
        "sub": str(uuid4()),
        "session_id": str(uuid4()),
        "iss": ISSUER,
        "aud": AUDIENCE,
        "iat": now,
        "exp": now + timedelta(minutes=10),
        "role": "authenticated",
        "aal": "aal2",
        "is_anonymous": False,
    }


def create_token(private_key, claims):
    return jwt.encode(
        claims,
        private_key,
        algorithm="ES256",
        headers={"kid": "test-key"},
    )


def test_valid_token(verifier, private_key, claims):
    token = create_token(private_key, claims)

    identity = verifier.verify(token)

    assert str(identity.user_id) == claims["sub"]
    assert str(identity.session_id) == claims["session_id"]
    assert identity.aal == "aal2"


def test_malformed_token(verifier):
    with pytest.raises(AuthenticationError):
        verifier.verify("invalid-token")


def test_invalid_signature(verifier, claims):
    different_key = ec.generate_private_key(ec.SECP256R1())

    token = create_token(different_key, claims)

    with pytest.raises(AuthenticationError):
        verifier.verify(token)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("exp", 1),
        ("iss", "https://incorrect.example.com"),
        ("aud", "incorrect-audience"),
        ("role", "service_role"),
        ("is_anonymous", True),
        ("aal", "invalid-level"),
        ("sub", "invalid-uuid"),
        ("session_id", "invalid-uuid"),
    ],
)
def test_invalid_claims(
    verifier,
    private_key,
    claims,
    field,
    value,
):
    claims[field] = value

    token = create_token(private_key, claims)

    with pytest.raises(AuthenticationError):
        verifier.verify(token)


def test_missing_required_claim(
    verifier,
    private_key,
    claims,
):
    del claims["exp"]

    token = create_token(private_key, claims)

    with pytest.raises(AuthenticationError):
        verifier.verify(token)


def test_unsupported_algorithm(verifier, claims):
    token = jwt.encode(
        claims,
        "test-only-signing-secret-at-least-32-bytes",
        algorithm="HS256",
        headers={"kid": "test-key"},
    )

    with pytest.raises(AuthenticationError):
        verifier.verify(token)

    verifier.jwks_client.get_signing_key_from_jwt.assert_not_called()


def test_aal1_identity(verifier, private_key, claims):
    claims["aal"] = "aal1"

    token = create_token(private_key, claims)

    identity = verifier.verify(token)

    assert identity.aal == "aal1"
