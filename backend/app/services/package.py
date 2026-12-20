from app.repositories.package import PackageRepository
from app.schemas.package import (
    PackageContentPublic,
    PackagePublic,
    PackagePublicDetail,
)


class PackageService:
    def __init__(self, repository: PackageRepository):
        self.repository = repository

    def list_published(
        self,
        limit: int = 20,
        offset: int = 0,
    ) -> list[PackagePublic]:
        packages = self.repository.list_published(
            limit=limit,
            offset=offset,
        )

        return [PackagePublic.model_validate(package) for package in packages]

    def get_published_by_slug(
        self,
        slug: str,
    ) -> PackagePublic | None:
        package = self.repository.get_published_by_slug(slug)

        if package is None:
            return None

        return PackagePublic.model_validate(package)

    def get_published_detail_by_slug(
        self,
        slug: str,
    ) -> PackagePublicDetail | None:
        result = self.repository.get_published_detail_by_slug(slug)

        if result is None:
            return None

        package, content = result

        public_package = PackagePublic.model_validate(package)

        public_content = (
            PackageContentPublic.model_validate(content)
            if content is not None
            else None
        )

        return PackagePublicDetail(
            **public_package.model_dump(),
            content=public_content,
        )
