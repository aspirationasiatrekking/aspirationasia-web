import { connection } from "next/server";
import { forward } from "@/lib/api/operations-server";

export async function GET(_request:Request,{params}:{params:Promise<{slug:string}>}){
  await connection();
  const {slug}=await params;
  const base=process.env.API_BASE_URL?.replace(/\/+$/,"");
  if(!base||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||slug.length>200)return Response.json({detail:"Unavailable."},{status:404,headers:{"Cache-Control":"no-store"}});
  try{return await forward(base+"/packages/"+encodeURIComponent(slug)+"/departures","GET",undefined);}
  catch{return Response.json({detail:"Availability unavailable."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
