export type DealCategory =
  | "top-deals"
  | "featured-treks"
  | "top-tours"
  | "about-nepal"
  | "adventure-deals"
  | "group-offers";

export type Difficulty =
  | "Easy"
  | "Moderate"
  | "Challenging";

export type Deal = {
  id: number;
  slug: string;
  title: string;
  image: string;
  duration: number;
  difficulty: Difficulty;
  originalPrice: number;
  discountedPrice: number;
  categories: readonly DealCategory[];

  rating?: number;
  reviewCount?: number;
};