"use client";

import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Menu,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type {
  PublicNavigation,
  NavigationGroup,
} from "@/types/site-navigation";

const fixedLinks = [
  { label: "About Us", href: "/about-us" },
  { label: "Blog", href: "/blog" },
  { label: "Reviews", href: "/reviews" },
  { label: "Contact Us", href: "/contact-us" },
];

const groupHref = (id: string) =>
  `/trips/groups/${encodeURIComponent(id)}`;

function MegaMenu({
  group,
  data,
  onClose,
}: {
  group: NavigationGroup;
  data: PublicNavigation;
  onClose: () => void;
}) {
  const [active, setActive] = useState("all");

  const allIds = [
    ...new Set([
      ...group.package_ids,
      ...group.subgroups.flatMap(
        (subgroup) => subgroup.package_ids
      ),
    ]),
  ];

  const selectedIds =
    active === "all"
      ? allIds
      : group.subgroups.find(
          (subgroup) => subgroup.id === active
        )?.package_ids ?? [];

  const packages = selectedIds
    .map((id) => data.packages[id])
    .filter(Boolean);

  const categories = [
    { id: "all", label: "All trips" },
    ...group.subgroups,
  ];

  return (
    <div className="flex min-h-64 overflow-hidden rounded-b-xl border border-slate-200 bg-white text-slate-900 shadow-xl">

      {group.subgroups.length > 0 && (
        <div className="w-64 shrink-0 border-r border-slate-200 bg-slate-50 p-3">

          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={active === category.id}
              onMouseEnter={() =>
                setActive(category.id)
              }
              onFocus={() =>
                setActive(category.id)
              }
              onClick={() =>
                setActive(category.id)
              }
              className={`mb-1 flex w-full items-center justify-between rounded-md px-4 py-2.5 text-left text-sm font-medium transition-colors ${
                active === category.id
                  ? "bg-blue-100 text-blue-800"
                  : "text-slate-600 hover:bg-blue-50"
              }`}
            >
              {category.label}

              <ChevronRight size={15} />
            </button>
          ))}

        </div>
      )}

      <div className="min-w-0 flex-1">

        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">

          <h3 className="font-semibold text-slate-800">
            {active === "all"
              ? group.label
              : categories.find(
                  (category) =>
                    category.id === active
                )?.label}
          </h3>

          <Link
            href={groupHref(group.id)}
            onClick={onClose}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Explore destination
          </Link>

        </div>

        <div className="max-h-[420px] overflow-y-auto p-5">

          {packages.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-8 xl:grid-cols-2 2xl:grid-cols-3">

              {packages.map((pkg) => (
                <Link
                  key={pkg.id}
                  href={`/trips/${encodeURIComponent(
                    pkg.slug
                  )}`}
                  onClick={onClose}
                  className="rounded-md px-3 py-2 text-sm leading-relaxed text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-800"
                >
                  {pkg.title}
                </Link>
              ))}

            </div>
          ) : (
            <p className="py-8 text-sm text-slate-500">
              No trips available yet.
            </p>
          )}

        </div>

      </div>
    </div>
  );
}

export default function ManagedNavigation({
  data,
}: {
  data: PublicNavigation | null;
}) {
  const [open, setOpen] =
    useState<string | null>(null);

  const [mobile, setMobile] =
    useState(false);

  const navigationRef =
    useRef<HTMLDivElement>(null);

  const groups = data?.groups ?? [];

  const activeGroup = groups.find(
    (group) => group.id === open
  );

  function closeMenu() {
    setOpen(null);
    setMobile(false);
  }

  useEffect(() => {
    function handleOutsideClick(
      event: PointerEvent
    ) {
      if (
        event.target instanceof Node &&
        !navigationRef.current?.contains(
          event.target
        )
      ) {
        setOpen(null);
        setMobile(false);
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    return () =>
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );
  }, []);

  return (
    <div
      ref={navigationRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          const trigger =
            navigationRef.current?.querySelector<HTMLButtonElement>(
              '[aria-expanded="true"]'
            );

          closeMenu();
          trigger?.focus();
        }
      }}
    >
      {/* Desktop navigation */}

      <div
        className="relative hidden xl:block"
        onMouseLeave={() => setOpen(null)}
        onBlur={(event) => {
          if (
            !event.currentTarget.contains(
              event.relatedTarget
            )
          ) {
            setOpen(null);
          }
        }}
      >
        <ul className="flex items-center justify-between gap-3">

          {groups.map((group) => (
            <li
              key={group.id}
              onMouseEnter={() =>
                setOpen(group.id)
              }
            >
              <button
                type="button"
                aria-expanded={open === group.id}
                aria-controls={
                  open === group.id
                    ? "managed-mega-menu"
                    : undefined
                }
                onClick={(event) =>
                  setOpen(
                    event.detail === 0 &&
                      open === group.id
                      ? null
                      : group.id
                  )
                }
                className={`flex items-center gap-1.5 py-4 text-xs font-semibold uppercase transition-colors ${
                  open === group.id
                    ? "text-blue-200"
                    : "text-white hover:text-blue-200"
                }`}
              >
                {group.label}

                <ChevronDown
                  size={14}
                  className={`transition-transform ${
                    open === group.id
                      ? "rotate-180"
                      : ""
                  }`}
                />
              </button>
            </li>
          ))}

          {fixedLinks.map((item) => (
            <li
              key={item.href}
              onMouseEnter={() => setOpen(null)}
            >
              <Link
                href={item.href}
                onClick={closeMenu}
                onFocus={() => setOpen(null)}
                className="block py-4 text-xs font-semibold uppercase transition-colors hover:text-blue-200"
              >
                {item.label}
              </Link>
            </li>
          ))}

        </ul>

        {activeGroup && data && (
          <div
            id="managed-mega-menu"
            className="absolute inset-x-0 top-full z-50"
          >
            <MegaMenu
              key={activeGroup.id}
              group={activeGroup}
              data={data}
              onClose={closeMenu}
            />
          </div>
        )}

      </div>

      {/* Mobile navigation */}

      <div className="xl:hidden">

        <button
          type="button"
          aria-expanded={mobile}
          onClick={() => {
            setMobile(!mobile);
            setOpen(null);
          }}
          className="flex w-full items-center justify-between py-3 text-sm font-semibold uppercase"
        >
          Menu

          {mobile ? <X /> : <Menu />}
        </button>

        {mobile && (
          <div className="max-h-[70vh] overflow-y-auto pb-4">

            {groups.map((group) => {
              const sections =
                group.subgroups.length > 0
                  ? group.subgroups
                  : [
                      {
                        id: group.id,
                        label: group.label,
                        package_ids:
                          group.package_ids,
                      },
                    ];

              return (
                <div
                  key={group.id}
                  className="border-b border-white/20"
                >
                  <button
                    type="button"
                    aria-expanded={
                      open === group.id
                    }
                    onClick={() =>
                      setOpen(
                        open === group.id
                          ? null
                          : group.id
                      )
                    }
                    className="flex w-full items-center justify-between py-3 text-left text-sm font-semibold"
                  >
                    {group.label}

                    <ChevronDown size={16} />
                  </button>

                  {open === group.id && (
                    <div className="mb-3 space-y-4 rounded-lg bg-white p-4 text-slate-700">

                      {sections.map((section) => (
                        <div key={section.id}>

                          {group.subgroups.length >
                            0 && (
                            <h3 className="mb-2 text-sm font-semibold text-blue-800">
                              {section.label}
                            </h3>
                          )}

                          {section.package_ids.map(
                            (id) => {
                              const pkg =
                                data?.packages[id];

                              if (!pkg) return null;

                              return (
                                <Link
                                  key={id}
                                  href={`/trips/${encodeURIComponent(
                                    pkg.slug
                                  )}`}
                                  onClick={
                                    closeMenu
                                  }
                                  className="block rounded-md px-2 py-2 text-sm hover:bg-blue-50"
                                >
                                  {pkg.title}
                                </Link>
                              );
                            }
                          )}

                        </div>
                      ))}

                      <Link
                        href={groupHref(group.id)}
                        onClick={closeMenu}
                        className="block text-sm font-semibold text-blue-700"
                      >
                        View all trips
                      </Link>

                    </div>
                  )}
                </div>
              );
            })}

            {fixedLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMenu}
                className="block border-b border-white/20 py-3 text-sm"
              >
                {item.label}
              </Link>
            ))}

          </div>
        )}

      </div>
    </div>
  );
}