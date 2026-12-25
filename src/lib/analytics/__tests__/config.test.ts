import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAnalyticsSettings, resolveMeasurementId } from "../config";

const row = (key: string, value: string) => ({ key, value });

test("the public id follows the stored switch and id", () => {
  assert.equal(resolveMeasurementId([]), "G-EYT41LMH9Y");
  assert.equal(resolveMeasurementId([row("ga4_measurement_id", "G-ABCDE12345")]), "G-ABCDE12345");
  assert.equal(resolveMeasurementId([row("ga4_enabled", "false")]), null);
  assert.equal(resolveMeasurementId([row("ga4_enabled", "false"), row("ga4_measurement_id", "G-ABCDE12345")]), null);
});

test("an unusable stored value turns measurement off instead of falling back to another property", () => {
  for (const value of ["", "UA-12345-1", "G-SHORT", "G-ABCDE12345');alert(1)//"]) {
    assert.equal(resolveMeasurementId([row("ga4_measurement_id", value)]), null, value);
  }
  assert.equal(resolveMeasurementId([row("ga4_enabled", "yes")]), null);
});

test("saving validates the GA4 keys and leaves the others alone", () => {
  assert.deepEqual(
    normalizeAnalyticsSettings({ ga4_enabled: "true", ga4_measurement_id: " g-abcde12345 ", smtp_host: "x" }),
    { ga4_enabled: "true", ga4_measurement_id: "G-ABCDE12345", smtp_host: "x" },
  );
  assert.deepEqual(normalizeAnalyticsSettings({ smtp_host: "x" }), { smtp_host: "x" });
  for (const id of ["", "EYT41LMH9Y", "G-EYT41LMH9", "G-EYT41LMH9YY", "G-EYT41LMH9_", "GTM-ABC1234"]) {
    assert.throws(() => normalizeAnalyticsSettings({ ga4_measurement_id: id }), /Measurement ID/, id);
  }
  assert.throws(() => normalizeAnalyticsSettings({ ga4_enabled: "on" }));
});
