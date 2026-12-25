import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { GA4_SETTING_KEYS, resolveMeasurementId } from "./config";

export const ANALYTICS_CONFIG_TAG = "analytics-config";

// Saving the settings form expires the tag at once. The interval only covers edits made
// directly in the database.
const readMeasurementId = unstable_cache(
  async () =>
    resolveMeasurementId(
      await prisma.setting.findMany({
        where: { key: { in: [...GA4_SETTING_KEYS] } },
        select: { key: true, value: true },
      }),
    ),
  ["analytics-measurement-id"],
  { tags: [ANALYTICS_CONFIG_TAG], revalidate: 300 },
);

/** Null means "do not measure", including when the setting cannot be read. */
export async function getMeasurementId(): Promise<string | null> {
  try {
    return await readMeasurementId();
  } catch (error) {
    console.error("[Analytics] Could not read the GA4 setting, measurement is off.", error);
    return null;
  }
}
