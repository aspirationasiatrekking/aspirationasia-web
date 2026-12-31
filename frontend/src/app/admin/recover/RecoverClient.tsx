"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type RecoveryState = "checking" | "ready" | "invalid" | "done";

export default function RecoverClient() {
  const params = useSearchParams();
  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  const type = params.get("type");
  const started = useRef(false);
  const invalidLink =
    (type !== null && type !== "recovery") ||
    ((!tokenHash || type !== "recovery") && !code);
  const [state, setState] = useState<RecoveryState>(
    invalidLink ? "invalid" : "checking"
  );
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    window.history.replaceState(null, "", "/admin/recover");
    if (invalidLink) return;

    async function verifyRecovery() {
      try {
        const supabase = createClient();
        const verified = code
          ? await supabase.auth.exchangeCodeForSession(code)
          : tokenHash && type === "recovery"
            ? await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: "recovery",
              })
            : null;
        if (!verified) {
          setState("invalid");
          return;
        }
        if (verified.error || !verified.data.user || !verified.data.session) {
          setState("invalid");
          return;
        }

        const current = await supabase.auth.getUser();
        if (
          current.error ||
          !current.data.user ||
          current.data.user.id !== verified.data.user.id
        ) {
          setState("invalid");
          return;
        }
        setState("ready");
      } catch {
        setState("invalid");
      }
    }

    void verifyRecovery();
  }, [code, invalidLink, tokenHash, type]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password.length < 12 || password.length > 128 || password !== confirmation) {
      setError("Use 12–128 characters and enter the same password twice.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const updated = await supabase.auth.updateUser({ password });
      if (updated.error) {
        setError("Password setup failed. Request a new recovery link and try again.");
        return;
      }

      setPassword("");
      setConfirmation("");
      try {
        const signedOut = await supabase.auth.signOut({ scope: "global" });
        if (signedOut.error) {
          setNotice(
            "Password updated, but session revocation could not be confirmed. Close this browser session before signing in again; staff access still requires MFA."
          );
        } else {
          setNotice(
            "Password updated. Sign in with the new password and complete MFA before accessing staff tools."
          );
        }
      } catch {
        setNotice(
          "Password updated, but session revocation could not be confirmed. Close this browser session before signing in again; staff access still requires MFA."
        );
      }
      setState("done");
    } catch {
      setError("Password setup is temporarily unavailable. Request a new recovery link if needed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Set a new password</h1>
        {state === "checking" && (
          <p className="mt-4 text-sm text-slate-600">Verifying one-time recovery link…</p>
        )}
        {state === "invalid" && (
          <div className="mt-4 space-y-4">
            <p role="alert" className="text-sm text-red-700">
              This recovery link is invalid, expired, or already used. Request a new link.
            </p>
            <Link href="/admin/forgot-password" className="text-sm text-sky-800 underline">
              Request another recovery link
            </Link>
          </div>
        )}
        {state === "ready" && (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <p className="text-sm text-slate-600">
              Choose a new password for this existing account. This does not create
              or authorize a staff account.
            </p>
            <label className="block text-sm font-medium text-slate-700">
              New password
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                disabled={busy}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                disabled={busy}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900"
              />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-sky-800 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Updating…" : "Set new password"}
            </button>
          </form>
        )}
        {state === "done" && (
          <div className="mt-4 space-y-4">
            <p role="status" className="text-sm text-emerald-800">{notice}</p>
            <Link href="/admin/login" className="text-sm text-sky-800 underline">
              Continue to staff sign in
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
