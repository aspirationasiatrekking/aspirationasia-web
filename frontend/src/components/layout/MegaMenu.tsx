"use client";

import { useState } from "react";
import Link from "next/link";

import type { MegaMenuConfig } from "@/types/megaMenu";

type MegaMenuProps = {
  id: string;
  config: MegaMenuConfig;
  onClose: () => void;
};

export default function MegaMenu({
  id,
  config,
  onClose,
}: MegaMenuProps) {
  const [activeCategoryId, setActiveCategoryId] =
    useState(config.categories[0]?.id ?? "");

  const activeCategory =
    config.categories.find(
      (category) => category.id === activeCategoryId,
    ) ?? config.categories[0];

  if (!activeCategory) {
    return null;
  }

  return (
    <div
      id={id}
      className="grid min-h-[420px] max-h-[70vh] grid-cols-[240px_minmax(0,1fr)] overflow-y-auto rounded-b-xl border border-border bg-white text-foreground shadow-xl"
    >
      {/* Left sidebar */}
      <div
        aria-label="Trip categories"
        className="border-r border-border py-4 pl-5"
      >
        {config.categories.map((category) => {
          const isActive =
            category.id === activeCategory.id;

          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={isActive}
              onMouseEnter={() =>
                setActiveCategoryId(category.id)
              }
              onFocus={() =>
                setActiveCategoryId(category.id)
              }
              onClick={() =>
                setActiveCategoryId(category.id)
              }
              className={`block w-full border-r-[3px] px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-secondary ${
                isActive
                  ? "border-secondary bg-secondary/15 text-secondary"
                  : "border-transparent text-foreground/80 hover:bg-surface"
              }`}
            >
              {category.label}
            </button>
          );
        })}
      </div>

      {/* Right package listing */}
      <div className="min-w-0 p-6">
        <ul className="columns-3 gap-8">
          {activeCategory.links.map((link) => (
            <li
              key={link.href}
              className="mb-2 break-inside-avoid"
            >
              <Link
                href={link.href}
                onClick={onClose}
                className="block text-sm leading-relaxed text-foreground/85 transition-colors hover:text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-secondary"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}