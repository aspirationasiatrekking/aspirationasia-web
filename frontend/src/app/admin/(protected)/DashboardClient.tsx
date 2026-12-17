"use client";

import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";

export default function AdminDashboardPage() {
  const staff = useAdmin();

  return (
    <main className="p-6 lg:p-8">

      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-900">
          Welcome, {staff.display_name}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Manage the Aspiration Asia website.
        </p>
      </header>

      {staff.permissions.includes("packages.read") && (
        <Link
          href="/admin/packages"
          className="flex max-w-md items-center gap-4 rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-sky-300"
        >
          <div className="rounded-md bg-sky-50 p-3 text-sky-800">
            <Package size={24} />
          </div>

          <div className="flex-1">
            <h2 className="font-semibold text-slate-900">
              Packages
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              View and manage travel packages.
            </p>
          </div>

          <ArrowRight
            size={18}
            className="text-slate-400"
          />
        </Link>
      )}

    </main>
  );
}