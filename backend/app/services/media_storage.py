from dataclasses import dataclass
from enum import StrEnum
from functools import lru_cache
from uuid import UUID

import boto3
from botocore.client import BaseClient
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.core.storage_config import get_storage_settings
from app.services.image_processing import (
    MAX_OUTPUT_BYTES,
    ProcessedImage,
)


class MediaStorageError(Exception):
    pass


class MediaNotFoundError(MediaStorageError):
    pass


class MediaKind(StrEnum):
    GALLERY = "gallery"
    ITINERARY = "itinerary"
    MAP = "maps"


@dataclass(frozen=True, slots=True)
class MediaLocation:
    package_id: UUID
    image_id: UUID
    kind: MediaKind = MediaKind.GALLERY

    @property
    def key(self) -> str:
        return f"packages/{self.package_id}/{self.kind.value}/{self.image_id}.webp"


@dataclass(frozen=True, slots=True)
class HomepageLocation:
    image_id: UUID

    @property
    def key(self) -> str:
        return f"homepage/{self.image_id}.webp"


class S3MediaStorage:
    def __init__(
        self,
        client: BaseClient,
        bucket: str,
    ):
        self.client = client
        self.bucket = bucket

    def upload(
        self,
        location: MediaLocation | HomepageLocation,
        image: ProcessedImage,
    ) -> None:
        if image.content_type != "image/webp":
            raise MediaStorageError("Unsupported processed image format.")

        if not image.data or image.size_bytes > MAX_OUTPUT_BYTES:
            raise MediaStorageError("Invalid processed image size.")

        try:
            self.client.put_object(
                Bucket=self.bucket,
                Key=location.key,
                Body=image.data,
                ContentType="image/webp",
                ContentLength=image.size_bytes,
                CacheControl="no-store",
            )

        except (ClientError, BotoCoreError) as exc:
            raise MediaStorageError("Unable to upload image.") from exc

    def download(
        self,
        location: MediaLocation | HomepageLocation,
    ) -> bytes:
        try:
            response = self.client.get_object(
                Bucket=self.bucket,
                Key=location.key,
            )

            body = response["Body"]

            try:
                content_length = response.get("ContentLength", 0)

                if not (0 < content_length <= MAX_OUTPUT_BYTES):
                    raise MediaStorageError("Invalid stored image size.")

                if response.get("ContentType") != "image/webp":
                    raise MediaStorageError("Invalid stored image format.")

                data = body.read(MAX_OUTPUT_BYTES + 1)

                if len(data) != content_length:
                    raise MediaStorageError("Stored image size mismatch.")

                return data

            finally:
                body.close()

        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code")

            if code in (
                "NoSuchKey",
                "NotFound",
                "404",
            ):
                raise MediaNotFoundError("Image not found.") from exc

            raise MediaStorageError("Unable to download image.") from exc

        except BotoCoreError as exc:
            raise MediaStorageError("Unable to download image.") from exc

    def delete(
        self,
        location: MediaLocation | HomepageLocation,
    ) -> None:
        try:
            self.client.delete_object(
                Bucket=self.bucket,
                Key=location.key,
            )

        except (ClientError, BotoCoreError) as exc:
            raise MediaStorageError("Unable to delete image.") from exc


@lru_cache
def get_media_storage() -> S3MediaStorage:
    settings = get_storage_settings()

    client = boto3.client(
        "s3",
        endpoint_url=str(settings.endpoint_url),
        region_name=settings.region,
        aws_access_key_id=(settings.access_key_id.get_secret_value()),
        aws_secret_access_key=(settings.secret_access_key.get_secret_value()),
        config=Config(
            signature_version="s3v4",
            connect_timeout=5,
            read_timeout=15,
            max_pool_connections=10,
            retries={
                "mode": "standard",
                "total_max_attempts": 3,
            },
            s3={
                "addressing_style": "path",
            },
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
        ),
    )

    return S3MediaStorage(
        client=client,
        bucket=settings.bucket,
    )
