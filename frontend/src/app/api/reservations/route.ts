import { connection } from "next/server";
import { publicReservation } from "@/lib/api/operations-server";
export async function POST(request:Request){
  await connection();
  return publicReservation(request);
}
