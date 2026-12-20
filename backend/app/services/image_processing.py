from dataclasses import dataclass
from io import BytesIO
from struct import error as StructError

from PIL import Image, ImageOps

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_INPUT_PIXELS = 36_000_000
MAX_INPUT_DIMENSION = 12_000

MAX_OUTPUT_DIMENSION = 2400
MAX_OUTPUT_BYTES = 4 * 1024 * 1024

WEBP_QUALITY = 85

ALLOWED_FORMATS = (
    "JPEG",
    "PNG",
    "WEBP",
)


class ImageProcessingError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class ProcessedImage:
    data: bytes
    width: int
    height: int
    content_type: str = "image/webp"

    @property
    def size_bytes(self) -> int:
        return len(self.data)


def validate_image(image: Image.Image) -> None:
    width, height = image.size

    if width <= 0 or height <= 0:
        raise ImageProcessingError("Invalid image dimensions.")

    if width > MAX_INPUT_DIMENSION or height > MAX_INPUT_DIMENSION:
        raise ImageProcessingError("Image dimensions exceed the allowed limit.")

    if width * height > MAX_INPUT_PIXELS:
        raise ImageProcessingError("Image contains too many pixels.")

    if getattr(image, "n_frames", 1) != 1:
        raise ImageProcessingError("Animated images are not supported.")


def process_image(data: bytes) -> ProcessedImage:
    if not data:
        raise ImageProcessingError("Image file is empty.")

    if len(data) > MAX_UPLOAD_BYTES:
        raise ImageProcessingError("Image exceeds the maximum upload size.")

    try:
        # Verify the actual file format and structure.
        with Image.open(
            BytesIO(data),
            formats=ALLOWED_FORMATS,
        ) as image:
            validate_image(image)
            image.verify()

        # Reopen the verified image for decoding.
        with Image.open(
            BytesIO(data),
            formats=ALLOWED_FORMATS,
        ) as image:
            validate_image(image)

            image.load()

            ImageOps.exif_transpose(
                image,
                in_place=True,
            )

            has_transparency = "A" in image.getbands() or "transparency" in image.info

            mode = "RGBA" if has_transparency else "RGB"

            with image.convert(mode) as normalized:
                normalized.thumbnail(
                    (
                        MAX_OUTPUT_DIMENSION,
                        MAX_OUTPUT_DIMENSION,
                    ),
                    Image.Resampling.LANCZOS,
                )

                # Remove inherited metadata.
                normalized.info.clear()

                with BytesIO() as output:
                    normalized.save(
                        output,
                        format="WEBP",
                        quality=WEBP_QUALITY,
                        method=4,
                        exif=b"",
                        icc_profile=b"",
                        xmp=b"",
                    )

                    processed_data = output.getvalue()

                width, height = normalized.size

    except (
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ) as exc:
        raise ImageProcessingError("Image exceeds safe processing limits.") from exc

    except (
        OSError,
        ValueError,
        SyntaxError,
        StructError,
    ) as exc:
        raise ImageProcessingError("Invalid, corrupted or unsupported image.") from exc

    if not processed_data:
        raise ImageProcessingError("Image processing produced no output.")

    if len(processed_data) > MAX_OUTPUT_BYTES:
        raise ImageProcessingError("Processed image exceeds the allowed size.")

    return ProcessedImage(
        data=processed_data,
        width=width,
        height=height,
    )
