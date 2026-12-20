import { connection } from "next/server";
import { inclusionsRequest } from "@/lib/api/admin-inclusions-server";

type Context = { params: Promise<{ packageId: string }> };

export async function GET(request: Request, context: Context) {
  await connection();
  const { packageId } = await context.params;
  return inclusionsRequest(request, packageId);
}

export async function PUT(request: Request, context: Context) {
  const { packageId } = await context.params;
  return inclusionsRequest(request, packageId);
}
