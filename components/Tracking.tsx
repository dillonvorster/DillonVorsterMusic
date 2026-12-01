import { useEffect, useState } from "react";
declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...a: unknown[]) => void;
    fbq?: any;
  }
}
export default function Tracking({
  af,
  settings,
}: {
  af: boolean;
  settings: Record<string, string>;
}) {
  const [choice, choose] = useState("loading");
  const ga = /^G-[A-Z0-9]+$/.test(settings.ga || "") ? settings.ga : "",
    pixel = /^\d{8,20}$/.test(settings.pixel || "") ? settings.pixel : "";
  useEffect(() => {
    choose(localStorage.getItem("dv-consent") || "");
  }, []);
  useEffect(() => {
    if (choice !== "yes") return;
    const script = (src: string) => {
      const s = document.createElement("script");
      s.async = true;
      s.src = src;
      document.head.appendChild(s);
    };
    if (ga) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () {
        window.dataLayer.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", ga, {
        send_page_view: false,
        page_location: location.origin + location.pathname,
        page_referrer: "",
      });
      window.gtag("event", "page_view", {
        page_location: location.origin + location.pathname,
      });
      script("https://www.googletagmanager.com/gtag/js?id=" + ga);
    }
    if (pixel) {
      const fb: any = function (...args: any[]) {
        fb.callMethod ? fb.callMethod(...args) : fb.queue.push(args);
      };
      fb.queue = [];
      fb.loaded = true;
      fb.version = "2.0";
      window.fbq = fb;
      fb("init", pixel);
      fb("set", "autoConfig", false, pixel);
      fb("track", "PageView");
      script("https://connect.facebook.net/en_US/fbevents.js");
    }
    const event = (e: Event) => {
      const { name, ...details } = (e as CustomEvent).detail;
      window.gtag?.("event", name, details);
      window.fbq?.("trackCustom", name, details);
    };
    window.addEventListener("site-event", event);
    return () => window.removeEventListener("site-event", event);
  }, [choice, ga, pixel]);
  function save(v: string) {
    localStorage.setItem("dv-consent", v);
    location.reload();
  }
  if ((!ga && !pixel) || choice === "loading") return null;
  return (
    <aside className="consent">
      {choice ? (
        <button
          onClick={() => {
            localStorage.removeItem("dv-consent");
            location.reload();
          }}
        >
          {af ? "Koekievoorkeure" : "Cookie preferences"}
        </button>
      ) : (
        <>
          <span>
            {af
              ? "Laat opsionele gehoormeting toe?"
              : "Allow optional audience measurement?"}
          </span>
          <button onClick={() => save("no")}>{af ? "Weier" : "Decline"}</button>
          <button onClick={() => save("yes")}>
            {af ? "Laat toe" : "Allow"}
          </button>
        </>
      )}
    </aside>
  );
}
