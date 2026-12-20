import { connection } from "next/server";
import { navigationRequest } from "@/lib/api/admin-navigation-server";

export async function GET(request: Request) {
  await connection();
  return navigationRequest(request);
}
export async function PUT(request: Request) {
  return navigationRequest(request);
}
