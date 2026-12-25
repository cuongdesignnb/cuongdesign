"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  classifyClick,
  isExcludedPath,
  trackEvent,
} from "@/lib/analytics/ga";
import {
  activeMeasurementId,
  markInternalBrowser,
  readConsent,
  setConsent,
  setMeasurementId,
  useConsent,
} from "@/lib/analytics/consent";

const CONFIG_REFRESH_INTERVAL = 60_000;

let loaded = false;

// One property per page load. When the setting changes, an open tab stops reporting to the old
// property and starts with the new one on its next full load, so no visit is split or sent twice.
function loadGoogleTag(id: string) {
  if (loaded) return;
  loaded = true;

  // gtag.js reads this switch before every hit. A getter keeps it right during client-side
  // navigation, when the URL changes before React has rendered the next page.
  Object.defineProperty(window, `ga-disable-${id}`, {
    configurable: true,
    get: () =>
      activeMeasurementId() !== id || readConsent() !== "granted" || isExcludedPath(window.location.pathname),
  });

  const dataLayer = (window.dataLayer ??= []);
  window.gtag = function gtag() {
    // gtag.js only understands the Arguments object, not an array.
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  window.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  window.gtag("js", new Date());
  // `config` sends the first page_view. Later ones come from the property's enhanced measurement
  // ("page changes based on browser history events"), so nothing here sends page_view by hand.
  window.gtag("config", id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

async function refreshMeasurementId() {
  try {
    const response = await fetch("/api/analytics-config", { cache: "no-store" });
    if (response.ok) setMeasurementId((await response.json()).measurementId ?? null);
  } catch {
    // Unconfirmed: measurement pauses by itself when the last answer gets too old.
  }
}

function clearAnalyticsCookies() {
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0].trim();
    if (!/^_ga(_|$)/.test(name)) continue;
    for (const domain of ["", "; domain=.cuongdesign.net"]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}

function placementOf(element: Element) {
  if (element.closest("header")) return "header";
  return element.closest("footer") ? "footer" : "content";
}

export default function GoogleAnalytics({ measurementId }: { measurementId: string | null }) {
  const pathname = usePathname();
  const consent = useConsent();
  const excluded = isExcludedPath(pathname || "/");
  const measuring = consent === "granted" && !excluded;

  useEffect(() => setMeasurementId(measurementId), [measurementId]);

  useEffect(() => {
    if (/^\/admin(\/|$)/.test(pathname || "")) markInternalBrowser();
  }, [pathname]);

  useEffect(() => {
    if (consent === "denied") clearAnalyticsCookies();
  }, [consent]);

  useEffect(() => {
    if (!measuring) return;
    let stopped = false;
    const start = () => {
      const id = activeMeasurementId();
      if (id && !stopped) loadGoogleTag(id);
    };
    // Consent may come long after the page was opened: ask again before choosing the property.
    if (activeMeasurementId()) start();
    else void refreshMeasurementId().then(start);

    const refresh = () => {
      if (document.visibilityState === "visible") void refreshMeasurementId();
    };
    const timer = window.setInterval(refresh, CONFIG_REFRESH_INTERVAL);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [measuring]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const element = event.target.closest("[data-ga-event], a[href]");
      if (!element) return;
      const marked = element.closest("[data-ga-event]");
      const name = classifyClick(marked?.getAttribute("data-ga-event"), element.getAttribute("href"));
      if (name) trackEvent(name, { placement: placementOf(element) });
    };
    // Capture phase: handlers that stop propagation must not hide a click.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (consent !== "unset" || excluded) return null;

  return (
    <section
      aria-label="Tuỳ chọn cookie phân tích"
      className="fixed bottom-4 left-4 right-24 z-40 max-w-sm rounded-2xl border border-white/10 bg-[#0a081e] p-4 text-left shadow-2xl"
    >
      <p className="text-xs leading-relaxed text-gray-300">
        Website muốn dùng cookie Google Analytics để thống kê lượt truy cập. Chúng tôi không gửi tên, email, số
        điện thoại hay nội dung biểu mẫu của bạn.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => setConsent("granted")}
          className="cursor-pointer rounded-lg bg-pink-600 px-4 py-2 text-xs font-semibold text-white hover:bg-pink-500"
        >
          Đồng ý
        </button>
        <button
          type="button"
          onClick={() => setConsent("denied")}
          className="cursor-pointer rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-gray-200 hover:bg-white/5"
        >
          Từ chối
        </button>
      </div>
    </section>
  );
}
