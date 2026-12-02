export type ReviewPlatform = {
  id: string;
  name: string;
  image: string;
  rating: string;
  description: string;
};

// Temporary design data.
// Replace with verified company statistics before deployment.

export const travellerStats = {
  total: "25,000+",
  countries: "90+",
};

export const reviewPlatforms: readonly ReviewPlatform[] = [
  {
    id: "Facebook",
    name: "Facebook",
    image: "/images/trust/facebook.png",
    rating: "4.9 / 5 Rating",
    description: "2,500+ Reviews",
  },
  {
    id: "google",
    name: "Google",
    image: "/images/trust/google.png",
    rating: "4.8 / 5 Rating",
    description: "1,800+ Reviews",
  },
  
];