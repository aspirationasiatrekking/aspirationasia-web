"""Optional local development, fail-closed challenge validation when configured."""

import os

import httpx
from fastapi import HTTPException

from app.core.config import get_settings


async def verify_turnstile(token: str | None) -> None:
    secret = os.getenv("TURNSTILE_SECRET_KEY", "")
    hostname = os.getenv("TURNSTILE_EXPECTED_HOSTNAME", "")
    if not secret:
        if get_settings().app_env == "production" or os.getenv(
            "TURNSTILE_REQUIRED", ""
        ).lower() in {"1", "true", "yes"}:
            raise HTTPException(503, "Reservation verification unavailable.")
        return
    if not token or not hostname:
        raise HTTPException(422, "Please complete verification.")
    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
            response = await client.post(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                data={"secret": secret, "response": token},
            )
            response.raise_for_status()
            result = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(503, "Reservation verification unavailable.") from exc
    if (
        result.get("success") is not True
        or result.get("hostname") != hostname
        or result.get("action") != "reservation"
    ):
        raise HTTPException(422, "Verification failed. Please retry.")
