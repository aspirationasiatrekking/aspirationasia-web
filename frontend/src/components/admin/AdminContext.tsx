"use client";

import { createContext, useContext } from "react";

import type { StaffProfile } from "@/types/staff";

export const AdminContext =
  createContext<StaffProfile | null>(null);

export function useAdmin() {
  const staff = useContext(AdminContext);

  if (!staff) {
    throw new Error(
      "useAdmin must be used inside AdminContext."
    );
  }

  return staff;
}