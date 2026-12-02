import Image from "next/image";
import { FaInstagram as Instagram } from "react-icons/fa6";

import { instagramPosts } from "@/data/instagram";
import { siteConfig } from "@/config/site";

export default function InstagramGallery() {
  return (
    <section aria-labelledby="instagram-heading">

      {/* Instagram heading */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Instagram
            size={22}
            className="shrink-0 text-[#e1306c]"
            aria-hidden="true"
          />

          <h2
            id="instagram-heading"
            className="text-sm font-bold text-primary sm:text-base"
          >
            @aspiration_asia_trekking
          </h2>
        </div>

        {/* Follow button */}
        <a
          href={siteConfig.social.instagram}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-3 py-2 text-[10px] font-semibold text-white transition-colors hover:bg-primary"
        >
          <Instagram
            size={13}
            aria-hidden="true"
          />

          Follow on Instagram
        </a>
      </div>

      {/* Instagram photographs */}
      <div className="grid grid-cols-3 gap-2">
        {instagramPosts.map((post) => (
          <a
            key={post.id}
            href={siteConfig.social.instagram}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${post.alt} — visit Instagram`}
            className="group relative block aspect-video overflow-hidden rounded-md bg-surface"
          >
            <Image
              src={post.image}
              alt=""
              fill
              sizes="(min-width: 1024px) 220px, 33vw"
              className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
            />

            {/* Hover overlay */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Instagram
                size={24}
                className="text-white"
                aria-hidden="true"
              />
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}