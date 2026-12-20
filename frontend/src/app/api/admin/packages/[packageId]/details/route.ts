import { connection } from "next/server";
import { detailsRequest } from "@/lib/api/admin-details-server";

type Context = { params: Promise<{ packageId: string }> };

export async function GET(request: Request, context: Context) {
  await connection();
  const { packageId } = await context.params;
  return detailsRequest(request, packageId, "details");
}

export async function PUT(request: Request, context: Context) {
  const { packageId } = await context.params;
  return detailsRequest(request, packageId, "details");
}
