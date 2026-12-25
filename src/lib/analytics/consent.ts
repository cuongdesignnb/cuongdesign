"use client";

import { useSyncExternalStore } from "react";
import { CONSENT_KEY, GA_MEASUREMENT_ID, INTERNAL_KEY, isProductionHost } from "./ga";

export type ConsentState = "unavailable" | "unset" | "granted" | "denied";

const CHANGED = "cd-consent-change";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: the choice cannot be kept, so analytics stays off.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function readConsent(): ConsentState {
  if (!GA_MEASUREMENT_ID || !isProductionHost(window.location.hostname) || read(INTERNAL_KEY)) {
    return "unavailable";
  }
  const value = read(CONSENT_KEY);
  return value === "granted" || value === "denied" ? value : "unset";
}

export function setConsent(value: "granted" | "denied" | null) {
  write(CONSENT_KEY, value);
}

/** Opening the back office marks this browser as staff, so its public visits are not measured either. */
export function markInternalBrowser() {
  if (!read(INTERNAL_KEY)) write(INTERNAL_KEY, "1");
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useConsent(): ConsentState {
  return useSyncExternalStore(subscribe, readConsent, () => "unavailable");
}
