from fastapi import FastAPI

from app.api.v1.admin import router as admin_router
from app.api.v1.admin_package_content import (
    router as admin_package_content_router,
)
from app.api.v1.admin_packages import (
    router as admin_packages_router,
)
from app.api.v1.packages import router as packages_router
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

app.include_router(admin_packages_router)
app.include_router(admin_package_content_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
