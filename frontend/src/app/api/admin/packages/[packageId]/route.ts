import { connection } from "next/server";

import {
  adminGetPackage,
  adminUpdatePackage,
} from "@/lib/api/admin-server";

type RouteContext = {
  params: Promise<{
    packageId: string;
  }>;
};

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

export async function GET(
  _request: Request,
  context: RouteContext
) {
  await connection();

  const { packageId } = await context.params;

  return adminGetPackage(packageId);
}

export async function PUT(
  request: Request,
  context: RouteContext
) {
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

    const { packageId } = await context.params;

    return adminUpdatePackage(packageId, body);
  } catch {
    return reject("Invalid JSON request.", 400);
  }
}