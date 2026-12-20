from io import BytesIO
from uuid import uuid4

from PIL import Image

from app.services.image_processing import process_image
from app.services.media_storage import (
    MediaLocation,
    MediaNotFoundError,
    get_media_storage,
)


def main() -> None:
    storage = get_media_storage()

    location = MediaLocation(
        package_id=uuid4(),
        image_id=uuid4(),
    )

    # Generate a temporary image locally.
    with (
        Image.new("RGB", (1920, 1080), "blue") as image,
        BytesIO() as output,
    ):
        image.save(output, format="PNG")
        original = output.getvalue()

    processed = process_image(original)

    print("PASS: Temporary image processed")
    print("Original size:", len(original), "bytes")
    print("Processed size:", processed.size_bytes, "bytes")

    try:
        storage.upload(
            location,
            processed,
        )

        print("PASS: Image uploaded")

        print("Object key:", location.key)

        downloaded = storage.download(location)

        if downloaded != processed.data:
            raise RuntimeError("Downloaded image content mismatch.")

        print("PASS: Image downloaded")

        with Image.open(BytesIO(downloaded)) as image:
            if image.format != "WEBP":
                raise RuntimeError("Unexpected stored image format.")

            if image.size != (1920, 1080):
                raise RuntimeError("Unexpected stored image dimensions.")

        print("PASS: Stored image format verified")
        print("PASS: Stored image dimensions verified")
        print("PASS: Stored image content verified")

    finally:
        storage.delete(location)

        print("PASS: Temporary image deleted")

    try:
        storage.download(location)

    except MediaNotFoundError:
        print("PASS: Deleted image is unavailable")

    else:
        raise RuntimeError("Deleted image is still accessible.")

    print("\nALL MEDIA STORAGE CHECKS PASSED")


if __name__ == "__main__":
    main()
