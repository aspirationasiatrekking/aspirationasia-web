"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import MegaMenu from "@/components/layout/MegaMenu";
import { megaMenus } from "@/config/megaMenu";

import type { NavItem } from "@/types/navigation";

type DesktopNavigationProps = {
  items: readonly NavItem[];
};

export default function DesktopNavigation({
  items,
}: DesktopNavigationProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(
    null,
  );

  const navigationRef = useRef<HTMLDivElement>(null);

  const activeConfig = openMenu
    ? megaMenus[openMenu]
    : undefined;

  function closeMenu() {
    setOpenMenu(null);
  }

  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !navigationRef.current?.contains(event.target)
      ) {
        setOpenMenu(null);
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
      ref={navigationRef}
      className="relative hidden xl:block"
      onMouseLeave={closeMenu}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget,
          )
        ) {
          closeMenu();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && openMenu) {
          event.preventDefault();

          const trigger =
            navigationRef.current?.querySelector<HTMLButtonElement>(
              '[aria-expanded="true"]',
            );

          closeMenu();
          trigger?.focus();
        }
      }}
    >
      {/* Main navigation */}
      <ul className="flex items-center justify-between gap-3">
        {items.map((item, index) => {
          const hasMegaMenu = Boolean(
            megaMenus[item.href],
          );

          const isOpen = openMenu === item.href;
          const menuId = `desktop-mega-menu-${index}`;

          return (
            <li
              key={item.href}
              onMouseEnter={() =>
                setOpenMenu(
                  hasMegaMenu ? item.href : null,
                )
              }
              className="flex items-center"
            >
              <Link
                href={item.href}
                onClick={closeMenu}
                onFocus={() => {
                  if (!hasMegaMenu) {
                    closeMenu();
                  }
                }}
                className={`block py-4 text-xs font-semibold uppercase transition-colors hover:text-white/75 ${
                  isOpen
                    ? "text-white/80"
                    : "text-white"
                }`}
              >
                {item.label}
              </Link>

              {hasMegaMenu && (
                <button
                  type="button"
                  aria-label={`Toggle ${item.label} menu`}
                  aria-expanded={isOpen}
                  aria-controls={
                    isOpen ? menuId : undefined
                  }
                  onClick={() =>
                    setOpenMenu(
                      isOpen ? null : item.href,
                    )
                  }
                  className="flex items-center px-1 py-4 text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {/* Full-width mega menu */}
      {openMenu && activeConfig && (
        <div className="absolute inset-x-0 top-full z-50">
          <MegaMenu
            key={openMenu}
            id={`desktop-mega-menu-${items.findIndex(
              (item) => item.href === openMenu,
            )}`}
            config={activeConfig}
            onClose={closeMenu}
          />
        </div>
      )}
    </div>
  );
}