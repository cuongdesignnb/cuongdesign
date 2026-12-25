"use client";

import { setConsent, useConsent } from "@/lib/analytics/consent";

/** Lets a visitor change their mind: withdrawing consent is as easy as giving it. */
export default function ConsentSettingsButton() {
  const consent = useConsent();
  if (consent !== "granted" && consent !== "denied") return null;
  return (
    <button
      type="button"
      onClick={() => setConsent(null)}
      className="cursor-pointer hover:text-white transition-colors"
    >
      Tuỳ chọn cookie
    </button>
  );
}
