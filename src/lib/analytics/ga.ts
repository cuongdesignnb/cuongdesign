import { CANONICAL_SITE_HOSTNAMES } from "@/config/site";

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";

export const CONSENT_KEY = "cd_analytics_consent";
export const INTERNAL_KEY = "cd_internal_browser";

export type AnalyticsEvent =
  | "click_phone"
  | "click_zalo"
  | "click_contact"
  | "request_quote"
  | "generate_lead";

export type LeadForm =
  | "contact_page"
  | "home_contact"
  | "product_request"
  | "preview_product_request"
  | "preview_consultation"
  | "product_order";

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

/** Only the real domain may report to the production property: no localhost, IP, staging or preview host. */
export function isProductionHost(hostname: string): boolean {
  return CANONICAL_SITE_HOSTNAMES.has(hostname);
}

/** Back office, sign-in, and pages whose URL contains a customer's order id. */
export function isExcludedPath(pathname: string): boolean {
  return /^\/(admin|login|thanh-toan|download|api)(\/|$)/.test(pathname);
}

/** Never pass customer input here: events carry only fixed labels. */
export function trackEvent(name: AnalyticsEvent, params: Record<string, string> = {}): void {
  if (typeof window !== "undefined") window.gtag?.("event", name, params);
}

/** Call only after the backend has confirmed that the submission was stored. */
export function trackLead(form: LeadForm): void {
  trackEvent("generate_lead", { form_name: form });
}

const CLICK_EVENTS = new Set<string>(["click_phone", "click_zalo", "click_contact", "request_quote"]);

/** Maps a clicked link or marked element to at most one event. An explicit marker wins. */
export function classifyClick(
  marker: string | null | undefined,
  href: string | null | undefined,
): AnalyticsEvent | null {
  if (marker && CLICK_EVENTS.has(marker)) return marker as AnalyticsEvent;
  if (!href) return null;
  if (/^tel:/i.test(href)) return "click_phone";
  if (/^mailto:/i.test(href)) return "click_contact";
  try {
    const url = new URL(href, "https://cuongdesign.net/");
    if (/(^|\.)zalo\.me$/i.test(url.hostname)) return "click_zalo";
    if (
      CANONICAL_SITE_HOSTNAMES.has(url.hostname) &&
      (url.pathname === "/lien-he" || url.hash === "#contact")
    ) {
      return "click_contact";
    }
  } catch {
    // Not a navigable link.
  }
  return null;
}
