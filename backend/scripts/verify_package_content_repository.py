from uuid import uuid4

from app.db.session import get_staff_session_factory
from app.repositories.admin_package import AdminPackageRepository
from app.repositories.package_content import PackageContentRepository
from app.schemas.package_content import PackageContentUpdate


def main() -> None:
    db = get_staff_session_factory()()

    try:
        packages = AdminPackageRepository(db)
        contents = PackageContentRepository(db)

        package = packages.create_draft(
            title="Temporary content repository test",
            slug=f"content-repository-test-{uuid4()}",
            duration_value=10,
        )

        package_id = package["id"]

        assert contents.get_by_package_id(package_id) is None

        print("PASS: New package has no content")

        payload = PackageContentUpdate(
            short_description="Explore the Himalayas.",
            trip_facts=[
                {
                    "icon": "globe",
                    "label": "Destination",
                    "value": "Nepal",
                }
            ],
            overview={
                "type": "doc",
                "content": [
                    {
                        "type": "paragraph",
                        "content": [
                            {
                                "type": "text",
                                "text": "An unforgettable adventure.",
                                "marks": [{"type": "bold"}],
                            }
                        ],
                    }
                ],
            },
        )

        created = contents.upsert(
            package_id=package_id,
            payload=payload,
        )

        assert created["package_id"] == package_id

        assert created["trip_facts"][0]["value"] == "Nepal"

        assert created["overview"] == payload.overview

        print("PASS: Validated JSONB content inserted")

        payload.short_description = "Experience an amazing mountain adventure."

        updated = contents.upsert(
            package_id=package_id,
            payload=payload,
        )

        assert updated["package_id"] == package_id

        assert updated["short_description"] == (payload.short_description)

        assert updated["created_at"] == created["created_at"]

        print("PASS: Existing content updated without duplication")

        stored = contents.get_by_package_id(package_id)

        assert stored is not None

        assert stored.short_description == (payload.short_description)

        assert stored.trip_facts[0]["label"] == "Destination"

        assert stored.overview == payload.overview

        print("PASS: Stored content retrieved successfully")

    finally:
        db.rollback()
        db.close()

    print("PASS: Temporary package and content rolled back")
    print("\nALL CONTENT REPOSITORY CHECKS PASSED")


if __name__ == "__main__":
    main()
