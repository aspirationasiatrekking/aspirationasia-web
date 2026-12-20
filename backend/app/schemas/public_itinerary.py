from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.package_itinerary import ItineraryDayUpdate
from app.schemas.public_gallery import GalleryImagePublic


class PublicItineraryDay(ItineraryDayUpdate):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    day_number: int
    images: list[GalleryImagePublic]


class PublicItinerary(BaseModel):
    items: list[PublicItineraryDay]
