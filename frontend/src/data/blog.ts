import type { BlogPost } from "@/types/blog";

// Temporary content from the design reference.

export const blogPosts: readonly BlogPost[] = [
  {
    id: 1,
    slug: "best-time-to-trek-in-nepal",
    title: "Best Time to Trek in Nepal",
    image: "/images/destinations/nepal.jfif",
    publishedAt: "2025-03-10",
    readingTime: 5,
  },
  {
    id: 2,
    slug: "complete-guide-to-everest-base-camp",
    title: "A Complete Guide to Everest Base Camp Trek",
    image: "/images/destinations/kailas.jfif",
    publishedAt: "2025-03-05",
    readingTime: 8,
  },
  {
    id: 3,
    slug: "top-10-trekking-routes-in-nepal",
    title: "Top 10 Trekking Routes in Nepal",
    image: "/images/destinations/india.jfif",
    publishedAt: "2025-02-28",
    readingTime: 7,
  },
  {
    id: 4,
    slug: "cultural-highlights-of-bhutan",
    title: "Cultural Highlights of Bhutan",
    image: "/images/destinations/bhutan.jfif",
    publishedAt: "2025-02-20",
    readingTime: 6,
  },
];