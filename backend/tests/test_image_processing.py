from io import BytesIO

import pytest
from PIL import Image

from app.services import image_processing
from app.services.image_processing import (
    ImageProcessingError,
    process_image,
)


def create_image(
    image_format: str = "JPEG",
    size: tuple[int, int] = (800, 600),
    mode: str = "RGB",
) -> bytes:
    with Image.new(mode, size, "blue") as image, BytesIO() as output:
        image.save(
            output,
            format=image_format,
        )
        return output.getvalue()


@pytest.mark.parametrize(
    "image_format",
    ["JPEG", "PNG", "WEBP"],
)
def test_supported_image_formats(image_format):
    original = create_image(image_format=image_format)

    result = process_image(original)

    assert result.width == 800
    assert result.height == 600
    assert result.content_type == "image/webp"
    assert result.size_bytes == len(result.data)

    with Image.open(BytesIO(result.data)) as image:
        assert image.format == "WEBP"


def test_large_landscape_image_resized():
    original = create_image(size=(4000, 3000))

    result = process_image(original)

    assert result.width == 2400
    assert result.height == 1800


def test_large_portrait_image_resized():
    original = create_image(size=(3000, 4000))

    result = process_image(original)

    assert result.width == 1800
    assert result.height == 2400


def test_small_image_not_upscaled():
    original = create_image(size=(320, 240))

    result = process_image(original)

    assert result.width == 320
    assert result.height == 240


def test_empty_image_rejected():
    with pytest.raises(ImageProcessingError):
        process_image(b"")


def test_invalid_image_rejected():
    with pytest.raises(ImageProcessingError):
        process_image(b"This is not an image")


def test_unsupported_format_rejected():
    original = create_image(image_format="GIF")

    with pytest.raises(ImageProcessingError):
        process_image(original)


def test_svg_rejected():
    original = b'<svg xmlns="http://www.w3.org/2000/svg"></svg>'

    with pytest.raises(ImageProcessingError):
        process_image(original)


def test_corrupted_image_rejected():
    original = create_image(image_format="JPEG")

    corrupted = original[: len(original) // 2]

    with pytest.raises(ImageProcessingError):
        process_image(corrupted)


def test_upload_size_limit(monkeypatch):
    original = create_image()

    monkeypatch.setattr(
        image_processing,
        "MAX_UPLOAD_BYTES",
        100,
    )

    with pytest.raises(
        ImageProcessingError,
        match="maximum upload size",
    ):
        process_image(original)


def test_upload_limit_is_3_mib():
    assert image_processing.MAX_UPLOAD_BYTES == 3 * 1024 * 1024

    # Trailing bytes after the JPEG data let the file hit an exact size.
    original = create_image()
    at_limit = original.ljust(3 * 1024 * 1024, b"\0")

    assert process_image(at_limit).width == 800

    with pytest.raises(
        ImageProcessingError,
        match="maximum upload size",
    ):
        process_image(at_limit + b"\0")


def test_dimension_limit(monkeypatch):
    original = create_image(size=(200, 100))

    monkeypatch.setattr(
        image_processing,
        "MAX_INPUT_DIMENSION",
        150,
    )

    with pytest.raises(
        ImageProcessingError,
        match="dimensions",
    ):
        process_image(original)


def test_pixel_limit(monkeypatch):
    original = create_image(size=(200, 200))

    monkeypatch.setattr(
        image_processing,
        "MAX_INPUT_PIXELS",
        30_000,
    )

    with pytest.raises(
        ImageProcessingError,
        match="too many pixels",
    ):
        process_image(original)


def test_output_size_limit(monkeypatch):
    original = create_image()

    monkeypatch.setattr(
        image_processing,
        "MAX_OUTPUT_BYTES",
        1,
    )

    with pytest.raises(
        ImageProcessingError,
        match="Processed image exceeds",
    ):
        process_image(original)


def test_transparency_preserved():
    with (
        Image.new(
            "RGBA",
            (100, 100),
            (0, 0, 0, 0),
        ) as image,
        BytesIO() as output,
    ):
        image.save(output, format="PNG")
        original = output.getvalue()

    result = process_image(original)

    with Image.open(BytesIO(result.data)) as image:
        assert image.mode == "RGBA"
        assert image.getpixel((0, 0))[3] == 0


def test_exif_orientation_and_metadata_removed():
    with Image.new(
        "RGB",
        (80, 40),
        "blue",
    ) as image:
        exif = image.getexif()

        # Orientation: rotate 90 degrees clockwise.
        exif[274] = 6

        # Camera make.
        exif[271] = "Temporary Camera"

        with BytesIO() as output:
            image.save(
                output,
                format="JPEG",
                exif=exif,
            )

            original = output.getvalue()

    result = process_image(original)

    assert result.width == 40
    assert result.height == 80

    with Image.open(BytesIO(result.data)) as image:
        assert not image.getexif()
        assert not image.info.get("xmp")
        assert not image.info.get("icc_profile")


def test_animated_image_rejected():
    with (
        Image.new("RGB", (100, 100), "red") as first,
        Image.new("RGB", (100, 100), "blue") as second,
        BytesIO() as output,
    ):
        first.save(
            output,
            format="WEBP",
            save_all=True,
            append_images=[second],
            duration=100,
            loop=0,
        )

        original = output.getvalue()

    with pytest.raises(
        ImageProcessingError,
        match="Animated images",
    ):
        process_image(original)
