import type { JSONContent } from "@tiptap/core";

export interface TripFact {
  icon: string;
  label: string;
  value: string;
}

export interface PackageContent {
  package_id: string;
  short_description: string;
  trip_facts: TripFact[];
  overview: JSONContent;
  created_at: string | null;
  updated_at: string | null;
}