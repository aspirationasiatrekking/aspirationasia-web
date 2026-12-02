import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock3 } from "lucide-react";

import type { BlogPost } from "@/types/blog";

type BlogCardProps = {
  post: BlogPost;
  variant?: "featured" | "compact";
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export default function BlogCard({
  post,
  variant = "compact",
}: BlogCardProps) {
  const isFeatured = variant === "featured";

  const formattedDate = dateFormatter.format(
    new Date(post.publishedAt),
  );

  return (
    <Link
      href={`/blog/${post.slug}`}
      className={`group ${
        isFeatured
          ? "block"
          : "flex items-start gap-2.5"
      }`}
    >
      {/* Article photograph */}
      <div
        className={`relative shrink-0 overflow-hidden rounded-md bg-surface ${
          isFeatured
            ? "aspect-video w-full"
            : "aspect-[4/3] w-[88px]"
        }`}
      >
        <Image
          src={post.image}
          alt=""
          fill
          sizes={
            isFeatured
              ? "(min-width: 1024px) 350px, 100vw"
              : "88px"
          }
          className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
        />
      </div>

      {/* Article information */}
      <div
        className={`min-w-0 ${
          isFeatured ? "mt-2" : ""
        }`}
      >
        <h3
          className={`font-bold leading-tight text-foreground transition-colors group-hover:text-secondary ${
            isFeatured ? "text-base" : "text-xs"
          }`}
        >
          {post.title}
        </h3>

        {/* Article metadata */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
          <span className="flex items-center gap-1">
            <CalendarDays
              size={12}
              aria-hidden="true"
            />

            <time dateTime={post.publishedAt}>
              {formattedDate}
            </time>
          </span>

          {isFeatured && (
            <span className="flex items-center gap-1">
              <Clock3 size={12} aria-hidden="true" />

              {post.readingTime} min read
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}