import { connection } from "next/server";

export async function getRequestScheduleTimestamp() {
  await connection();
  return Date.now();
}
