import { connection } from "next/server";

import {
  adminGet,
  adminPost,
} from "@/lib/api/admin-server";

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store",
};

function reject(detail: string, status: number) {
  return Response.json(
    { detail },
    {
      status,
      headers: NO_CACHE_HEADERS,
    }
  );
}

export async function GET(request: Request) {
  await connection();

  const { searchParams } = new URL(request.url);
  const params = new URLSearchParams();

  for (const key of [
    "limit",
    "offset",
    "status",
    "search",
  ]) {
    const value = searchParams.get(key);

    if (value !== null) {
      params.set(key, value);
    }
  }

  return adminGet(
    "/api/v1/admin/packages",
    params
  );
}

export async function POST(request: Request) {
  const allowedOrigin = process.env.ADMIN_APP_ORIGIN;

  if (!allowedOrigin) {
    return reject("Server configuration missing.", 503);
  }

  if (request.headers.get("origin") !== allowedOrigin) {
    return reject("Request origin not allowed.", 403);
  }

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    return reject("JSON request required.", 415);
  }

  const contentLength = Number(
    request.headers.get("content-length") || 0
  );

  if (contentLength > 4096) {
    return reject("Request is too large.", 413);
  }

  try {
    const rawBody = await request.text();

    if (new TextEncoder().encode(rawBody).length > 4096) {
      return reject("Request is too large.", 413);
    }

    const body: unknown = JSON.parse(rawBody);

    return adminPost(
      "/api/v1/admin/packages",
      body
    );
  } catch {
    return reject("Invalid JSON request.", 400);
  }
}