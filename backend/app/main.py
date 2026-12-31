from fastapi import FastAPI

from app.api.v1.admin import router as admin_router
from app.api.v1.admin_package_content import (
    router as admin_package_content_router,
)
from app.api.v1.admin_package_gallery import (
    router as admin_package_gallery_router,
)
from app.api.v1.admin_package_itinerary import (
    router as admin_package_itinerary_router,
)
from app.api.v1.admin_packages import (
    router as admin_packages_router,
)
from app.api.v1.customer_portal import router as customer_portal_router
from app.api.v1.homepage import router as homepage_router
from app.api.v1.operations import router as operations_router
from app.api.v1.package_details import admin_router as admin_package_details_router
from app.api.v1.package_details import public_router as public_package_details_router
from app.api.v1.package_inclusions import (
    admin_router as admin_package_inclusions_router,
)
from app.api.v1.package_inclusions import (
    public_router as public_package_inclusions_router,
)
from app.api.v1.package_map import admin_router as admin_package_map_router
from app.api.v1.package_map import public_router as public_package_map_router
from app.api.v1.packages import router as packages_router
from app.api.v1.public_package_gallery import (
    router as public_package_gallery_router,
)
from app.api.v1.public_package_itinerary import (
    router as public_package_itinerary_router,
)
from app.api.v1.site_navigation import router as navigation_router
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="Backend API for the Aspiration Asia website.",
    version=settings.app_version,
    debug=settings.app_debug,
)

app.include_router(
    packages_router,
    prefix="/api/v1",
)
app.include_router(
    admin_router,
    prefix="/api/v1",
)

app.include_router(admin_package_details_router)
app.include_router(public_package_details_router)
app.include_router(admin_packages_router)
app.include_router(admin_package_content_router)
app.include_router(admin_package_inclusions_router)
app.include_router(public_package_inclusions_router)
app.include_router(admin_package_gallery_router)
app.include_router(admin_package_itinerary_router)
app.include_router(public_package_gallery_router)
app.include_router(public_package_itinerary_router)
app.include_router(admin_package_map_router)
app.include_router(public_package_map_router)
app.include_router(navigation_router)
app.include_router(homepage_router)
app.include_router(operations_router)
app.include_router(customer_portal_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
