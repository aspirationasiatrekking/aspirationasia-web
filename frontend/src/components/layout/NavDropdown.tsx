"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import type { NavItem } from "@/types/navigation";

type NavDropdownProps = {
  item: NavItem;
};

export default function NavDropdown({
  item,
}: NavDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick,
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick,
      );
    };
  }, []);

  return (
    <div
      ref={dropdownRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setIsOpen(false);
          dropdownRef.current
            ?.querySelector("button")
            ?.focus();
        }
      }}
    >
      <div className="flex items-center">
        <Link
          href={item.href}
          className="py-4 text-xs font-semibold uppercase transition-colors hover:text-accent"
        >
          {item.label}
        </Link>

        <button
          type="button"
          aria-label={`Toggle ${item.label} submenu`}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="cursor-pointer p-2"
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {isOpen && item.children && (
        <ul className="absolute left-0 top-full z-50 min-w-56 rounded-b-md border border-border bg-white py-2 text-foreground shadow-lg">
          {item.children.map((child) => (
            <li key={child.href}>
              <Link
                href={child.href}
                onClick={() => setIsOpen(false)}
                className="block px-5 py-3 text-sm transition-colors hover:bg-surface hover:text-secondary"
              >
                {child.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}