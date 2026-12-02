import Link from "next/link";
import { ArrowRight } from "lucide-react";

import BlogCard from "@/components/blog/BlogCard";
import { blogPosts } from "@/data/blog";

export default function TravelBlog() {
  const [featuredPost, ...remainingPosts] = blogPosts;

  return (
    <section aria-labelledby="travel-blog-heading">

      {/* Section heading */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="travel-blog-heading"
          className="text-xl font-bold text-primary"
        >
          Explore our Travel Blog
        </h2>

        <Link
          href="/blog"
          className="flex items-center gap-2 text-xs font-semibold text-primary transition-colors hover:text-secondary"
        >
          Explore Knowledge

          <ArrowRight
            size={15}
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Blog articles */}
      <div className="grid gap-4 sm:grid-cols-[1.2fr_1fr]">

        {/* Featured article */}
        {featuredPost && (
          <BlogCard
            post={featuredPost}
            variant="featured"
          />
        )}

        {/* Smaller articles */}
        <div className="flex flex-col gap-3">
          {remainingPosts.slice(0, 3).map((post) => (
            <BlogCard
              key={post.id}
              post={post}
              variant="compact"
            />
          ))}
        </div>

      </div>
    </section>
  );
}