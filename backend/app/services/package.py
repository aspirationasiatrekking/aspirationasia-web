from app.repositories.package import PackageRepository
from app.schemas.package import PackagePublic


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
