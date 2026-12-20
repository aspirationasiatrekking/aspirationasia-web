import type { JSONContent } from "@tiptap/core";
import type { TripFact } from "./package-content";
import type { PublicGalleryImage } from "./package-gallery";

export type ItineraryFields = {
  title: string;
  description: JSONContent;
  metrics: TripFact[];
  accommodation: string;
  meals: string;
};

export type ItineraryImage = PublicGalleryImage & {
  itinerary_day_id: string;
  size_bytes: number;
  created_at: string;
  updated_at: string;
};

export type ItineraryDayDisplay = ItineraryFields & {
  id: string;
  day_number: number;
  images: PublicGalleryImage[];
};

export type ItineraryDay = ItineraryFields & {
  id: string;
  package_id: string;
  day_number: number;
  created_at: string;
  updated_at: string;
  images: ItineraryImage[];
};

export type Itinerary = {
  package_id: string;
  duration_value: number;
  items: ItineraryDay[];
  max_images_per_day: number;
  max_metrics_per_day: number;
};
