"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordClient() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");

    try {
      const supabase = createClient();
      const redirectTo = new URL("/admin/recover", window.location.origin).toString();
      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );
      if (
        recoveryError &&
        (!recoveryError.status || recoveryError.status >= 500)
      ) {
        throw new Error("Recovery service unavailable.");
      }
      setNotice(
        "If the address can receive a recovery link, instructions will be sent. Check your email and request a new link if this one expires."
      );
    } catch {
      setError("Password recovery is temporarily unavailable. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Reset staff password</h1>
        <p className="mt-2 text-sm text-slate-600">
          Request a one-time Supabase recovery link for your existing account.
          Password recovery does not grant staff access; MFA and staff authorization
          are still required.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              disabled={busy}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900"
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-sky-800 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Requesting…" : "Send recovery link"}
          </button>
        </form>
        <Link href="/admin/login" className="mt-5 inline-block text-sm text-sky-800 underline">
          Return to staff sign in
        </Link>
      </section>
    </main>
  );
}
