import { connection } from "next/server";

import { getCurrentWeekday } from "@/utils/date";

export default async function TravelHeadline() {
  await connection();

  const weekday = getCurrentWeekday();

  return <>Travel {weekday} is here</>;
}