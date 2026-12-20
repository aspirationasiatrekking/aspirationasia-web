import { connection } from "next/server";

import {
  adminGetPackageContent,
  adminUpdatePackageContent,
} from "@/lib/api/admin-server";

type Context = {
  params: Promise<{ packageId: string }>;
};

const MAX_BODY_SIZE = 256 * 1024;

function reject(detail: string, status: number) {
  return Response.json(
    { detail },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}

export async function GET(
  _request: Request,
  context: Context
) {
  await connection();

  const { packageId } = await context.params;

  return adminGetPackageContent(packageId);
}

export async function PUT(
  request: Request,
  context: Context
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

  if (
    Number(request.headers.get("content-length") || 0) >
    MAX_BODY_SIZE
  ) {
    return reject("Content is too large.", 413);
  }

  if (!request.body) {
    return reject("Request body is required.", 400);
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", {
    fatal: true,
  });

  let received = 0;
  let rawBody = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      received += value.byteLength;

      if (received > MAX_BODY_SIZE) {
        await reader.cancel();

        return reject("Content is too large.", 413);
      }

      rawBody += decoder.decode(value, {
        stream: true,
      });
    }

    rawBody += decoder.decode();

    const body: unknown = JSON.parse(rawBody);

    const { packageId } = await context.params;

    return adminUpdatePackageContent(packageId, body);
  } catch {
    return reject("Invalid JSON request.", 400);
  } finally {
    reader.releaseLock();
  }
}