from functools import lru_cache

from pydantic import AnyHttpUrl, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class StorageSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env.storage",
        env_prefix="STORAGE_",
        extra="forbid",
    )

    endpoint_url: AnyHttpUrl
    region: str = Field(min_length=1)
    access_key_id: SecretStr = Field(min_length=1)
    secret_access_key: SecretStr = Field(min_length=1)

    bucket: str = Field(
        default="package-media",
        min_length=3,
        max_length=63,
        pattern=r"^[a-z0-9][a-z0-9-]*[a-z0-9]$",
    )

    @field_validator("endpoint_url")
    @classmethod
    def validate_endpoint(
        cls,
        value: AnyHttpUrl,
    ) -> AnyHttpUrl:
        if value.scheme != "https":
            raise ValueError("Storage endpoint must use HTTPS.")

        if value.username or value.password or value.query or value.fragment:
            raise ValueError("Invalid storage endpoint.")

        return value


@lru_cache
def get_storage_settings() -> StorageSettings:
    return StorageSettings()
