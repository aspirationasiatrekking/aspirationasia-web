import { connection } from "next/server";
import { adminOperations } from "@/lib/api/operations-server";

type Context={params:Promise<{segments?:string[]}>};
async function handle(request:Request,context:Context){
  await connection();
  return adminOperations(request,(await context.params).segments??[]);
}
export const GET=handle;
export const POST=handle;
export const PUT=handle;
