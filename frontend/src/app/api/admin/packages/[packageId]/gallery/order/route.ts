import { galleryRequest } from "@/lib/api/admin-gallery-server";

type Context = {
  params: Promise<{
    packageId: string;
  }>;
};

export async function PUT(
  request: Request,
  context: Context
) {
  const { packageId } = await context.params;

  return galleryRequest(
    request,
    packageId,
    "reorder"
  );
}