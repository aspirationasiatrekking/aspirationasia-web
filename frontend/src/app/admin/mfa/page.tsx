"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

type Stage =
    | "loading"
    | "setup"
    | "verify"
    | "complete"
    | "unavailable";

export default function AdminMfaPage() {
    const router = useRouter();

    const [stage, setStage] = useState<Stage>("loading");
    const [factorId, setFactorId] = useState("");
    const [qrCode, setQrCode] = useState("");
    const [code, setCode] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    // Check account and existing MFA factors
    useEffect(() => {
        let cancelled = false;

        async function initialize() {
            try {
                const supabase = createClient();

                const { data: userData, error: userError } =
                    await supabase.auth.getUser();

                if (cancelled) return;

                if (userError || !userData.user) {
                    router.replace("/admin/login");
                    return;
                }

                const { data: assurance, error: assuranceError } =
                    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

                if (cancelled) return;

                if (assuranceError || !assurance) {
                    throw new Error("Unable to check authentication.");
                }

                if (assurance.currentLevel === "aal2") {
                    window.location.replace("/admin");
                    return;
                }

                const { data: factors, error: factorsError } =
                    await supabase.auth.mfa.listFactors();

                if (cancelled) return;

                if (factorsError || !factors) {
                    throw new Error("Unable to load MFA factors.");
                }

                console.info(
                    "Verified TOTP factors:",
                    factors.totp.filter(
                        (factor) => factor.status === "verified"
                    ).length
                );

                const existingFactor = factors.totp.find(
                    (factor) => factor.status === "verified"
                );
                if (existingFactor) {
                    setFactorId(existingFactor.id);
                    setStage("verify");
                } else {
                    setStage("setup");
                }
            } catch {
                if (!cancelled) {
                    setError("Unable to initialize authentication.");
                    setStage("unavailable");
                }
            }
        }

        void initialize();

        return () => {
            cancelled = true;
        };
    }, [router]);

    // Generate QR code for first-time enrollment
    async function handleEnroll() {
        if (busy) return;

        setBusy(true);
        setError("");

        try {
            const supabase = createClient();

            const { data: factors, error: factorsError } =
                await supabase.auth.mfa.listFactors();

            if (factorsError || !factors) {
                throw new Error("Unable to load MFA factors.");
            }

            for (const factor of factors.all) {
                if (
                    factor.factor_type === "totp" &&
                    factor.status === "unverified"
                ) {
                    const { error: cleanupError } =
                        await supabase.auth.mfa.unenroll({
                            factorId: factor.id,
                        });

                    if (cleanupError) {
                        throw new Error("Unable to clean up enrollment.");
                    }
                }
            }

            const { data, error: enrollError } =
                await supabase.auth.mfa.enroll({
                    factorType: "totp",
                });

            if (enrollError || !data) {
                throw new Error("Enrollment failed.");
            }

            setFactorId(data.id);
            setQrCode(data.totp.qr_code.trimEnd());
            setStage("verify");
        } catch {
            setError("Unable to set up authenticator. Try again.");
        } finally {
            setBusy(false);
        }
    }
    // Verify the six-digit authenticator code
    async function handleVerify(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (busy) return;

        if (!factorId || !/^\d{6}$/.test(code)) {
            setError("Enter a valid six-digit code.");
            return;
        }

        setBusy(true);
        setError("");

        try {
            const supabase = createClient();

            const { error: verifyError } =
                await supabase.auth.mfa.challengeAndVerify({
                    factorId,
                    code,
                });

            if (verifyError) {
                console.error("MFA verification failed:", {
                    code: verifyError.code,
                    status: verifyError.status,
                    message: verifyError.message,
                });

                setError("Invalid or expired code. Try again.");
                return;
            }



            const { data, error: assuranceError } =
                await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

            if (
                assuranceError ||
                data?.currentLevel !== "aal2"
            ) {
                setError("Unable to confirm MFA verification.");
                return;
            }

            setCode("");
            setQrCode("");
            window.location.replace("/admin");
        } catch {
            setError("Verification is temporarily unavailable.");
        } finally {
            setBusy(false);
        }
    }

    // Sign out and return to login
    async function handleSignOut() {
        if (busy) return;

        setBusy(true);
        setError("");

        try {
            const supabase = createClient();

            const { error: signOutError } =
                await supabase.auth.signOut({
                    scope: "local",
                });

            if (signOutError) {
                throw new Error("Sign out failed.");
            }

            router.replace("/admin/login");
        } catch {
            setError("Unable to sign out. Try again.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
            <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">

                <div className="mb-6 text-center">
                    <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-sky-100">
                        <ShieldCheck
                            size={32}
                            className="text-sky-800"
                        />
                    </div>

                    <h1 className="text-2xl font-bold text-slate-900">
                        Two-factor authentication
                    </h1>

                    <p className="mt-2 text-sm text-slate-500">
                        Protect your Aspiration Asia staff account.
                    </p>
                </div>

                {stage === "loading" && (
                    <p className="text-center text-sm text-slate-500">
                        Checking authentication...
                    </p>
                )}

                {stage === "unavailable" && (
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="w-full rounded-lg bg-sky-800 py-3 text-sm font-semibold text-white"
                    >
                        Retry
                    </button>
                )}

                {stage === "setup" && (
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">
                            Set up an authenticator app to secure your
                            account before accessing the admin panel.
                        </p>

                        <button
                            type="button"
                            onClick={handleEnroll}
                            disabled={busy}
                            className="w-full rounded-lg bg-sky-800 py-3 text-sm font-semibold text-white hover:bg-sky-900 disabled:opacity-60"
                        >
                            {busy ? "Generating..." : "Set up authenticator"}
                        </button>
                    </div>
                )}

                {stage === "verify" && (
                    <form
                        onSubmit={handleVerify}
                        className="space-y-5"
                    >
                        {qrCode && (
                            <div className="space-y-3 text-center">
                                <Image
                                    src={qrCode}
                                    alt="Authenticator setup QR code"
                                    width={200}
                                    height={200}
                                    unoptimized
                                    className="mx-auto"
                                />

                                <p className="text-sm text-slate-600">
                                    Scan this QR code using your
                                    authenticator app.
                                </p>
                            </div>
                        )}

                        <div>
                            <label
                                htmlFor="code"
                                className="mb-2 block text-sm font-medium text-slate-700"
                            >
                                Authentication code
                            </label>

                            <input
                                id="code"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                pattern="[0-9]{6}"
                                value={code}
                                onChange={(event) =>
                                    setCode(
                                        event.target.value.replace(/\D/g, "")
                                    )
                                }
                                disabled={busy}
                                required
                                placeholder="000000"
                                className="w-full rounded-lg border border-slate-300 py-3 text-center text-2xl tracking-widest text-slate-900 outline-none focus:border-sky-700"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={busy}
                            className="w-full rounded-lg bg-sky-800 py-3 text-sm font-semibold text-white hover:bg-sky-900 disabled:opacity-60"
                        >
                            {busy ? "Verifying..." : "Verify code"}
                        </button>
                    </form>
                )}

                {stage === "complete" && (
                    <div
                        role="status"
                        className="rounded-lg bg-green-50 p-4 text-center text-sm text-green-700"
                    >
                        <p className="font-semibold">
                            MFA verified successfully!
                        </p>

                        <p className="mt-2">
                            Staff authorization is the next step.
                        </p>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
                    >
                        {error}
                    </div>
                )}

                <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={busy}
                    className="mt-6 w-full text-center text-sm text-slate-500 hover:text-sky-800 disabled:opacity-60"
                >
                    Sign out and return to login
                </button>
            </div>
        </main>
    );
}