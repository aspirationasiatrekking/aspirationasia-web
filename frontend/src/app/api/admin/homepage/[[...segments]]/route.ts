import { connection } from "next/server";
import { homepageRequest } from "@/lib/api/admin-homepage-server";

type Context = { params: Promise<{ segments?: string[] }> };

async function handle(request: Request, context: Context) {
  await connection();
  const { segments } = await context.params;
  return homepageRequest(request, segments ?? []);
}
export const GET = handle;
export const PUT = handle;
export const POST = handle;
export const DELETE = handle;
