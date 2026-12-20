import { adminGet } from "@/lib/api/admin-server";

export async function GET() {
  return adminGet("/api/v1/admin/me");
}