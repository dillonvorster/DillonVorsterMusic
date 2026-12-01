import { useState } from "react";
export default function Enquiry({ af, kind }: { af: boolean; kind: string }) {
  const t = (a: string, b: string) => (af ? b : a);
  const [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  const event = ["music", "ministry"].includes(kind);
  return (
    <form
      className="paper form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        setBusy(true);
        setMsg("");
        try {
          const r = await fetch("/api/manage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...Object.fromEntries(new FormData(f)),
              kind,
              locale: af ? "af" : "en",
              action: "enquiry",
            }),
          });
          if (!r.ok) throw Error();
          const j = await r.json();
          setMsg(
            t(
              "Thank you. Your enquiry has been received. Reference ",
              "Dankie. Jou navraag is ontvang. Verwysing ",
            ) + j.id.slice(0, 8),
          );
          f.reset();
          window.dispatchEvent(
            new CustomEvent("site-event", {
              detail: { name: kind + "_enquiry" },
            }),
          );
        } catch {
          setMsg(
            t(
              "Your enquiry could not be submitted. Check the details and try again.",
              "Jou navraag kon nie ingedien word nie. Gaan die besonderhede na en probeer weer.",
            ),
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="fields">
        {[
          ["name", "Your name", "Jou naam", "text"],
          ["email", "Email address", "E-posadres", "email"],
          ["organisation", "Organisation", "Organisasie", "text"],
          ["phone", "Contact number", "Kontaknommer", "tel"],
          ...(event
            ? [
                ["type", "Event type", "Soort geleentheid", "text"],
                ["date", "Event date", "Datum", "date"],
                ["venue", "Venue", "Lokaal", "text"],
                ["location", "Town or city", "Dorp of stad", "text"],
                [
                  "audience",
                  "Expected audience",
                  "Verwagte gehoorgrootte",
                  "number",
                ],
                [
                  "budget",
                  "Budget in rand (optional)",
                  "Begroting in rand (opsioneel)",
                  "number",
                ],
              ]
            : []),
        ].map(([name, en, afl, type]) => (
          <label key={name}>
            {t(en, afl)}
            <input
              name={name}
              type={type}
              required={!["budget", "organisation", "phone"].includes(name)}
              min={
                type === "date"
                  ? new Date().toISOString().slice(0, 10)
                  : type === "number"
                    ? 0
                    : undefined
              }
              maxLength={240}
            />
          </label>
        ))}
      </div>
      <label>
        {event
          ? t("Additional requirements", "Bykomende vereistes")
          : t("Your message", "Jou boodskap")}
        <textarea name="message" rows={4} required={!event} maxLength={3000} />
      </label>
      <label className="trap" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <label className="check">
        <input type="checkbox" name="consent" required />
        {t(
          "I agree that my details may be used to respond to this enquiry.",
          "Ek stem in dat my besonderhede gebruik mag word om hierdie navraag te beantwoord.",
        )}
      </label>
      <button className="btn" disabled={busy}>
        {busy
          ? t("Sending…", "Stuur tans…")
          : t("Send enquiry", "Stuur navraag")}
      </button>
      <p role="status">{msg}</p>
    </form>
  );
}
