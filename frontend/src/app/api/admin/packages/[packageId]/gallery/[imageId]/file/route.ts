import { connection } from "next/server";

import { galleryRequest } from "@/lib/api/admin-gallery-server";

type Context = {
  params: Promise<{
    packageId: string;
    imageId: string;
  }>;
};

export async function GET(
  request: Request,
  context: Context
) {
  await connection();

  const {
    packageId,
    imageId,
  } = await context.params;

  return galleryRequest(
    request,
    packageId,
    "file",
    imageId
  );
}