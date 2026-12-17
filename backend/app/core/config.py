from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class DatabaseSettings(BaseSettings):
    db_host: str
    db_port: int = Field(default=5432, ge=1, le=65535)
    db_name: str
    db_user: str
    db_password: SecretStr

    db_sslmode: Literal["verify-full"] = "verify-full"
    db_sslrootcert: Path
    db_schema: Literal["app"] = "app"

    @property
    def certificate_path(self) -> Path:
        return (BACKEND_DIR / self.db_sslrootcert).resolve()


class Settings(DatabaseSettings):
    app_name: str = "Aspiration Asia API"
    app_version: str = "0.1.0"
    app_env: Literal["development", "testing", "production"]
    app_debug: bool = False

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="forbid",
        hide_input_in_errors=True,
    )


class MigrationSettings(DatabaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env.migration",
        env_file_encoding="utf-8",
        extra="forbid",
        hide_input_in_errors=True,
    )


class StaffSettings(DatabaseSettings):
    db_user: str = Field(pattern=r"^aspiration_staff(\.[a-z0-9]+)?$")

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env.staff",
        env_prefix="STAFF_",
        env_file_encoding="utf-8",
        extra="forbid",
        hide_input_in_errors=True,
    )


class AuthSettings(BaseSettings):
    issuer: str = Field(pattern=r"^https://[a-z0-9]+\.supabase\.co/auth/v1$")

    audience: Literal["authenticated"] = "authenticated"

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env.auth",
        env_prefix="AUTH_",
        env_file_encoding="utf-8",
        extra="forbid",
        hide_input_in_errors=True,
    )

    @property
    def jwks_url(self) -> str:
        return f"{self.issuer}/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()


@lru_cache
def get_staff_settings() -> StaffSettings:
    return StaffSettings()


@lru_cache
def get_auth_settings() -> AuthSettings:
    return AuthSettings()
