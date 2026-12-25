import { connection, NextResponse } from "next/server";
import { getMeasurementId } from "@/lib/analytics/server-config";

/** Lets tabs that are already open notice that GA4 was switched off or moved to another property. */
export async function GET() {
  await connection();
  return NextResponse.json(
    { measurementId: await getMeasurementId() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
