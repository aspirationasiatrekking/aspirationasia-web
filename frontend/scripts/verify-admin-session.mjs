import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.STAFF_TEST_PASSWORD;

delete process.env.STAFF_TEST_PASSWORD;

if (!url || !key || !password) {
  console.error("Missing test configuration.");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

const terminal = createInterface({
  input: stdin,
  output: stdout,
});

async function checkAccess(token, expectedStatus, label) {
  const response = await fetch(
    "http://127.0.0.1:8000/api/v1/admin/me",
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }
  );

  if (response.status !== expectedStatus) {
    throw new Error(
      `${label}: expected ${expectedStatus}, received ${response.status}`
    );
  }

  console.log(`PASS: ${label} (${response.status})`);

  return response;
}

let signedIn = false;

try {
  const email = await terminal.question("Staff email: ");

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

  if (error || !data.session) {
    throw new Error("Password authentication failed.");
  }

  signedIn = true;

  console.log("PASS: Password authentication");

  await checkAccess(
    data.session.access_token,
    403,
    "Access before MFA denied"
  );

  const { data: factors, error: factorsError } =
    await supabase.auth.mfa.listFactors();

  if (factorsError || !factors) {
    throw new Error("Unable to retrieve MFA factors.");
  }

  const verified = factors.totp.filter(
    (factor) => factor.status === "verified"
  );

  if (verified.length !== 1) {
    throw new Error(
      "This test requires exactly one verified TOTP factor."
    );
  }

  const code = await terminal.question(
    "Fresh six-digit authenticator code: "
  );

  const { error: verifyError } =
    await supabase.auth.mfa.challengeAndVerify({
      factorId: verified[0].id,
      code: code.trim(),
    });

  if (verifyError) {
    throw new Error("MFA verification failed.");
  }

  console.log("PASS: MFA verification");

  const { data: sessionData } =
    await supabase.auth.getSession();

  const token = sessionData.session?.access_token;

  if (!token) {
    throw new Error("Missing MFA-verified access token.");
  }

  await checkAccess(
    token,
    200,
    "Authorized staff access"
  );

  const { error: signOutError } =
    await supabase.auth.signOut({
      scope: "local",
    });

  if (signOutError) {
    throw new Error("Sign out failed.");
  }

  signedIn = false;

  console.log("PASS: Session signed out");

  const response = await checkAccess(
    token,
    401,
    "Previously valid access token rejected"
  );

  const body = await response.json();

  if (body.detail !== "Session expired or revoked.") {
    throw new Error(
      "Token rejection was not confirmed as session revocation."
    );
  }

  console.log("PASS: Session revocation confirmed");
  console.log("\nALL SESSION SECURITY CHECKS PASSED");
} catch (error) {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
} finally {
  if (signedIn) {
    await supabase.auth.signOut({
      scope: "local",
    });
  }

  terminal.close();
}