"use client";

import { CalendarDays, UserRound, Users, ClipboardList, MessageCircle, Globe, ShieldCheck } from "lucide-react";
import { useAdmin } from "./AdminContext";
import { AdminPage, panel } from "./admin-ui";

const modules = {
  bookings: {
    title: "Bookings & reservations",
    description: "Manage website bookings and reservations entered by staff.",
    icon: CalendarDays,
    columns: ["Reference", "Customer", "Package", "Departure", "Travellers", "Source", "Status", "Payment"],
    sections: [
      { icon: Globe, name: "Website reservations", detail: "Bookings made online will be linked to the customer and selected package." },
      { icon: MessageCircle, name: "Manual reservations", detail: "Create a reservation for enquiries received via WhatsApp, phone or email." },
      { icon: ClipboardList, name: "Payment records", detail: "Track deposits, outstanding balances and verified payments." },
    ],
    empty: "Booking records are not connected yet.",
    next: "The reservation workflow will create or link a customer, reserve a trip and track its status. The payment integration comes after that.",
  },
  customers: {
    title: "Customers",
    description: "Keep customer details and booking history together.",
    icon: Users,
    columns: ["Customer", "Email", "Phone", "Country", "Bookings", "Last booking"],
    sections: [
      { icon: Globe, name: "Website customers", detail: "A customer record will be created or matched when a reservation is submitted online." },
      { icon: MessageCircle, name: "Manual bookings", detail: "Staff will create or select the customer during manual reservation entry." },
    ],
    empty: "Customer records are not connected yet.",
    next: "Customer contact details will be stored through the reservation workflow; duplicate handling and access permissions will be enforced on the server.",
  },
  employees: {
    title: "Employees",
    description: "Manage staff accounts, roles and access.",
    icon: UserRound,
    columns: ["Employee", "Email", "Role", "Account status", "Last active"],
    sections: [
      { icon: Users, name: "Staff invitations", detail: "Invite individual employees rather than sharing administrator credentials." },
      { icon: ShieldCheck, name: "Access control", detail: "Assign role-based permissions and manage staff access." },
    ],
    empty: "Employee management is not connected yet.",
    next: "The existing staff authentication and role checks remain active. Invitations, account status and role management require secured backend endpoints.",
  },
} as const;

export default function OperationsModule({ module }: { module: keyof typeof modules }) {
  const staff = useAdmin();
  const config = modules[module];
  const Icon = config.icon;
  if (module === "employees" && !staff.permissions.includes("staff.read")) return <AdminPage title={config.title}><p role="alert" className="text-sm text-red-700">Staff read permission required.</p></AdminPage>;
  return <AdminPage title={config.title} description={config.description}>
    <div className="mb-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {config.sections.map(({ icon: SectionIcon, name, detail }) => <section key={name} className={`${panel} p-5`}><span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><SectionIcon size={21}/></span><h2 className="mt-4 font-semibold text-slate-900">{name}</h2><p className="mt-1.5 text-sm leading-6 text-slate-500">{detail}</p></section>)}
    </div>
    <section className={`${panel} overflow-hidden`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">{config.title}</h2><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">Planned integration</span></header>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{config.columns.map(col => <th key={col} scope="col" className="whitespace-nowrap px-5 py-3 font-medium">{col}</th>)}</tr></thead>
        <tbody><tr><td colSpan={config.columns.length}><div className="flex min-h-60 flex-col items-center justify-center gap-3 px-5 py-8 text-center"><span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><Icon size={26}/></span><p className="font-semibold text-slate-800">{config.empty}</p><p className="max-w-md text-sm leading-6 text-slate-500">{config.next}</p></div></td></tr></tbody>
      </table></div>
    </section>
  </AdminPage>;
}
