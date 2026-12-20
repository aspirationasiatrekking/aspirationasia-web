import { galleryRequest } from "@/lib/api/admin-gallery-server";

type Context = {
  params: Promise<{
    packageId: string;
    imageId: string;
  }>;
};

export async function PATCH(
  request: Request,
  context: Context
) {
  const {
    packageId,
    imageId,
  } = await context.params;

  return galleryRequest(
    request,
    packageId,
    "update",
    imageId
  );
}

export async function DELETE(
  request: Request,
  context: Context
) {
  const {
    packageId,
    imageId,
  } = await context.params;

  return galleryRequest(
    request,
    packageId,
    "delete",
    imageId
  );
}