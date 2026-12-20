import { connection } from "next/server";
import { mapRequest } from "@/lib/api/admin-map-server";

type Context = { params: Promise<{ packageId: string; segments?: string[] }> };

async function handle(request: Request, context: Context) {
  await connection();
  const { packageId, segments = [] } = await context.params;
  return mapRequest(request, packageId, segments);
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
