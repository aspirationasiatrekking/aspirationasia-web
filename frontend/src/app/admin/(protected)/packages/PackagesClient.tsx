"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useAdmin } from "@/components/admin/AdminContext";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";

import type {
  AdminPackageList,
  PackageStatus,
} from "@/types/admin-package";

const PAGE_SIZE = 10;

const statusStyles: Record<PackageStatus, string> = {
  published: "bg-green-50 text-green-700",
  draft: "bg-amber-50 text-amber-700",
  archived: "bg-slate-100 text-slate-600",
};

interface PackageQuery {
  search: string;
  status: string;
  offset: number;
}

export default function AdminPackagesPage() {
  const router = useRouter();
  const staff = useAdmin();

  const [result, setResult] =
    useState<AdminPackageList | null>(null);

  const [searchInput, setSearchInput] = useState("");

  const [query, setQuery] = useState<PackageQuery>({
    search: "",
    status: "",
    offset: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadPackages() {
      try {
        const params = new URLSearchParams({
          limit: String(PAGE_SIZE),
          offset: String(query.offset),
        });

        if (query.status) {
          params.set("status", query.status);
        }

        if (query.search) {
          params.set("search", query.search);
        }

        const response = await fetch(
          `/api/admin/packages?${params.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          router.replace("/admin/login");
          return;
        }

        if (response.status === 403) {
          setError("You do not have access to packages.");
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load packages.");
        }

        const data: AdminPackageList =
          await response.json();

        if (!controller.signal.aborted) {
          setResult(data);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to load packages.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadPackages();

    return () => controller.abort();
  }, [query, router]);

  function updateQuery(nextQuery: PackageQuery) {
    setLoading(true);
    setError("");
    setQuery(nextQuery);
  }

  function handleSearch(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    updateQuery({
      ...query,
      search: searchInput.trim(),
      offset: 0,
    });
  }

  const total = result?.total ?? 0;

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-8">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/admin"
          className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-800"
        >
          <ArrowLeft size={16} />
          Dashboard
        </Link>

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Packages
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage your travel packages.
            </p>
          </div>

          {staff.permissions.includes("packages.create") && (
            <Link
              href="/admin/packages/new"
              className="rounded-md bg-sky-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-sky-900"
            >
              + New package
            </Link>
          )}
        </header>

        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">

          {/* Search and filters */}
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">

            <form
              onSubmit={handleSearch}
              className="flex flex-1 items-center gap-2"
            >
              <div className="flex min-w-40 flex-1 items-center gap-2 rounded-md border border-slate-300 px-3">
                <Search
                  size={16}
                  className="text-slate-400"
                />

                <input
                  type="search"
                  aria-label="Search packages"
                  value={searchInput}
                  maxLength={200}
                  onChange={(event) =>
                    setSearchInput(event.target.value)
                  }
                  placeholder="Search packages..."
                  className="w-full py-2.5 text-sm outline-none"
                />
              </div>

              <button
                type="submit"
                className="rounded-md bg-sky-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-sky-900"
              >
                Search
              </button>
            </form>

            <select
              aria-label="Filter package status"
              value={query.status}
              onChange={(event) =>
                updateQuery({
                  ...query,
                  status: event.target.value,
                  offset: 0,
                })
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>

          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Loading packages...
            </div>
          ) : error ? (
            <div
              role="alert"
              className="space-y-3 p-8 text-center text-sm text-red-700"
            >
              <p>{error}</p>

              <button
                type="button"
                onClick={() => updateQuery({ ...query })}
                className="underline"
              >
                Retry
              </button>
            </div>
          ) : result?.items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No matching packages found.
            </div>
          ) : (
            <div className="overflow-x-auto">

              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">
                      Package name
                    </th>

                    <th className="px-5 py-3 font-medium">
                      Duration
                    </th>

                    <th className="px-5 py-3 font-medium">
                      Status
                    </th>

                    <th className="px-5 py-3 font-medium">
                      Last updated
                    </th>
                    <th className="px-5 py-3 text-right font-medium">
                      Actions
                    </th>

                  </tr>
                </thead>

                <tbody>
                  {result?.items.map((pkg) => (
                    <tr
                      key={pkg.id}
                      className="border-t border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-900">
                          {pkg.title}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {pkg.slug}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {pkg.duration_value}{" "}
                        {pkg.duration_unit}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded px-2 py-1 text-xs font-medium capitalize ${statusStyles[pkg.status]}`}
                        >
                          {pkg.status}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {new Intl.DateTimeFormat(
                          "en-GB",
                          {
                            dateStyle: "medium",
                            timeZone: "Asia/Kathmandu",
                          }
                        ).format(
                          new Date(pkg.updated_at)
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {pkg.status === "draft" &&
                          staff.permissions.includes("packages.update") && (
                            <Link
                              href={`/admin/packages/${pkg.id}/edit`}
                              className="inline-flex rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-sky-800 hover:border-sky-300 hover:bg-sky-50"
                            >
                              Edit
                            </Link>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

            </div>
          )}

          {/* Pagination */}
          {!loading && !error && result && (
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-4">

              <p className="text-sm text-slate-500">
                {total === 0
                  ? "0 packages"
                  : `Showing ${query.offset + 1}–${Math.min(
                    query.offset + PAGE_SIZE,
                    total
                  )} of ${total}`}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={query.offset === 0}
                  onClick={() =>
                    updateQuery({
                      ...query,
                      offset: Math.max(
                        0,
                        query.offset - PAGE_SIZE
                      ),
                    })
                  }
                  className="rounded-md border border-slate-200 p-2 disabled:opacity-30"
                >
                  <ChevronLeft size={16} />
                </button>

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={
                    query.offset + PAGE_SIZE >= total
                  }
                  onClick={() =>
                    updateQuery({
                      ...query,
                      offset: query.offset + PAGE_SIZE,
                    })
                  }
                  className="rounded-md border border-slate-200 p-2 disabled:opacity-30"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

            </div>
          )}

        </section>
      </div>
    </main>
  );
}