import { Suspense } from "react";
import type { Metadata } from "next";
import RecoverClient from "./RecoverClient";

export const metadata: Metadata = {
  title: "Set a new staff password",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8">Verifying recovery link…</p>}>
      <RecoverClient />
    </Suspense>
  );
}
