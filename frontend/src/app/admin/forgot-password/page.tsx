import type { Metadata } from "next";
import ForgotPasswordClient from "./ForgotPasswordClient";

export const metadata: Metadata = {
  title: "Password recovery",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export const instant = false;

export default function Page() {
  return <ForgotPasswordClient />;
}
