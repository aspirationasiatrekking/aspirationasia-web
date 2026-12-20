import { connection } from "next/server";
import { itineraryRequest } from "@/lib/api/admin-itinerary-server";

type Context = { params: Promise<{ packageId: string; segments?: string[] }> };

async function handle(request: Request, context: Context) {
  await connection();
  const { packageId, segments = [] } = await context.params;
  return itineraryRequest(request, packageId, segments);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
