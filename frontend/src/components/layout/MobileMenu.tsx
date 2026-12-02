"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X, ChevronDown } from "lucide-react";

import { navigation } from "@/config/navigation";
import type { NavItem } from "@/types/navigation";

const items: readonly NavItem[] = navigation;

export default function MobileMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [expandedItem, setExpandedItem] =
    useState<string | null>(null);

  function closeMenu() {
    setIsOpen(false);
    setExpandedItem(null);
  }

  return (
    <div
      className="xl:hidden"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          closeMenu();
        }
      }}
    >
      <button
        type="button"
        onClick={() => {
          if (isOpen) {
            closeMenu();
          } else {
            setIsOpen(true);
          }
        }}
        aria-expanded={isOpen}
        aria-controls="mobile-navigation"
        className="flex w-full cursor-pointer items-center justify-between py-3"
      >
        <span className="text-sm font-semibold uppercase">
          Menu
        </span>

        {isOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {isOpen && (
        <ul
          id="mobile-navigation"
          className="max-h-[65vh] overflow-y-auto border-t border-white/20 pb-4"
        >
          {items.map((item) => (
            <li
              key={item.href}
              className="border-b border-white/10"
            >
              <div className="flex items-center justify-between">
                <Link
                  href={item.href}
                  onClick={closeMenu}
                  className="flex-1 py-3 text-sm font-medium"
                >
                  {item.label}
                </Link>

                {item.children && (
                  <button
                    type="button"
                    aria-label={`Toggle ${item.label} submenu`}
                    aria-expanded={
                      expandedItem === item.href
                    }
                    onClick={() =>
                      setExpandedItem(
                        expandedItem === item.href
                          ? null
                          : item.href,
                      )
                    }
                    className="cursor-pointer p-3"
                  >
                    <ChevronDown
                      size={18}
                      aria-hidden="true"
                      className={`transition-transform ${
                        expandedItem === item.href
                          ? "rotate-180"
                          : ""
                      }`}
                    />
                  </button>
                )}
              </div>

              {expandedItem === item.href &&
                item.children && (
                  <ul className="mb-3 rounded-md bg-white/10 px-4">
                    {item.children.map((child) => (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          onClick={closeMenu}
                          className="block py-3 text-sm text-white/90"
                        >
                          {child.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}