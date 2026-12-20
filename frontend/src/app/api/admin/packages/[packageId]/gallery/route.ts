import { connection } from "next/server";

import { galleryRequest } from "@/lib/api/admin-gallery-server";

type Context = {
  params: Promise<{
    packageId: string;
  }>;
};

export async function GET(
  request: Request,
  context: Context
) {
  await connection();

  const { packageId } = await context.params;

  return galleryRequest(
    request,
    packageId,
    "list"
  );
}

export async function POST(
  request: Request,
  context: Context
) {
  const { packageId } = await context.params;

  return galleryRequest(
    request,
    packageId,
    "upload"
  );
}