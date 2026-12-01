import { useEffect, useState } from "react";
import type { Entry } from "../lib/model";
type Line = { id: string; variant: string; qty: number };
export default function Shop({
  products,
  af,
}: {
  products: Entry[];
  af: boolean;
}) {
  const t = (a: string, b: string) => (af ? b : a);
  const [cart, set] = useState<Line[]>([]),
    [ready, loaded] = useState(false),
    [msg, status] = useState(""),
    [busy, working] = useState(false),
    [links, downloads] = useState<{ title: string; url: string }[]>([]);
  useEffect(() => {
    try {
      set(JSON.parse(localStorage.getItem("dv-cart") || "[]"));
    } catch {}
    loaded(true);
    const ref = new URLSearchParams(location.search).get("order");
    if (ref) {
      const access = new URLSearchParams(location.hash.slice(1)).get("access");
      if (access) {
        localStorage.setItem("dv-token-" + ref, access);
        history.replaceState(null, "", location.pathname + location.search);
      }
      fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "track",
          ref,
          token: localStorage.getItem("dv-token-" + ref),
        }),
      })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const o = await r.json();
          status(
            (af
              ? (
                  { paid: "Betaal", pending: "Hangende" } as Record<
                    string,
                    string
                  >
                )[o.payment]
              : o.payment) +
              " · " +
              (af
                ? (
                    {
                      Processing: "Word verwerk",
                      Packed: "Verpak",
                      Dispatched: "Versend",
                      Delivered: "Afgelewer",
                    } as Record<string, string>
                  )[o.status]
                : o.status),
          );
          downloads(o.downloads);
          if (o.payment === "paid") {
            set([]);
            window.dispatchEvent(
              new CustomEvent("site-event", {
                detail: {
                  name: "purchase",
                  transaction_id: ref,
                  value: o.total / 100,
                  currency: "ZAR",
                },
              }),
            );
          }
        })
        .catch(() =>
          status(
            t(
              "Order status unavailable.",
              "Bestellingstatus is nie beskikbaar nie.",
            ),
          ),
        );
    }
  }, [af]);
  useEffect(() => {
    if (ready) localStorage.setItem("dv-cart", JSON.stringify(cart));
  }, [cart, ready]);
  return (
    <>
      <p role="status">{msg}</p>
      {links.map((l) => (
        <a key={l.url} href={l.url} className="btn">
          {l.title}
        </a>
      ))}
      <div className="cards">
        {products.map((p) => (
          <form
            className="tile"
            key={p.id}
            onSubmit={(e) => {
              e.preventDefault();
              const variant = String(
                new FormData(e.currentTarget).get("variant") || "",
              );
              const old = cart.find(
                (l) => l.id === p.id && l.variant === variant,
              );
              set(
                old
                  ? cart.map((l) => (l === old ? { ...l, qty: l.qty + 1 } : l))
                  : [...cart, { id: p.id, qty: 1, variant }],
              );
            }}
          >
            {p.image && <img src={p.image} alt={af ? p.titleAf : p.title} />}
            <small>{p.meta.category}</small>
            <h2>{af ? p.titleAf : p.title}</h2>
            <p>{af ? p.bodyAf : p.body}</p>
            {p.meta.gallery
              ?.split(/\s+/)
              .filter(Boolean)
              .map((url) => (
                <img src={url} alt={af ? p.titleAf : p.title} key={url} />
              ))}
            <p>R {(Number(p.meta.cents) / 100).toFixed(2)}</p>
            {p.meta.variants && (
              <label>
                {t("Size / colour", "Grootte / kleur")}
                <select name="variant">
                  {p.meta.variants.split(",").map((s) => (
                    <option key={s}>{s.trim()}</option>
                  ))}
                </select>
              </label>
            )}
            <button className="btn" disabled={Number(p.meta.stock) < 1}>
              {Number(p.meta.stock) < 1
                ? t("Sold out", "Uitverkoop")
                : t("Add to cart", "Voeg by mandjie")}
            </button>
          </form>
        ))}
      </div>
      {cart.length > 0 && (
        <form
          className="form paper"
          onSubmit={async (e) => {
            e.preventDefault();
            working(true);
            try {
              const data = Object.fromEntries(new FormData(e.currentTarget));
              const fingerprint = JSON.stringify([cart, data]);
              let token = sessionStorage.getItem(fingerprint);
              if (!token) {
                token = Array.from(
                  crypto.getRandomValues(new Uint8Array(32)),
                  (v) => v.toString(16).padStart(2, "0"),
                ).join("");
                sessionStorage.setItem(fingerprint, token);
              }
              const hash = await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(token),
              );
              const ref = Array.from(new Uint8Array(hash), (v) =>
                v.toString(16).padStart(2, "0"),
              )
                .join("")
                .slice(0, 40);
              localStorage.setItem("dv-token-" + ref, token);
              const r = await fetch("/api/shop", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...data,
                  locale: af ? "af" : "en",
                  action: "checkout",
                  items: cart,
                  token,
                }),
              });
              if (!r.ok) throw Error();
              location.assign((await r.json()).url);
            } catch {
              status(
                t(
                  "Checkout is unavailable. Check your cart or contact us.",
                  "Betaling is nie beskikbaar nie. Gaan jou mandjie na of kontak ons.",
                ),
              );
            } finally {
              working(false);
            }
          }}
        >
          <h2>{t("Shopping cart", "Winkelmandjie")}</h2>
          {cart.map((l, i) => (
            <label key={i}>
              {products.find((p) => p.id === l.id)?.title} {l.variant}
              <input
                aria-label={t("Quantity", "Hoeveelheid")}
                type="number"
                min="0"
                max="50"
                value={l.qty}
                onChange={(e) =>
                  set(
                    cart
                      .map((x, j) =>
                        i === j ? { ...x, qty: Number(e.target.value) } : x,
                      )
                      .filter((x) => x.qty > 0),
                  )
                }
              />
            </label>
          ))}
          <p>
            {t("Subtotal", "Subtotaal")} · R{" "}
            {(
              cart.reduce(
                (sum, l) =>
                  sum +
                  l.qty *
                    Number(
                      products.find((p) => p.id === l.id)?.meta.cents || 0,
                    ),
                0,
              ) / 100
            ).toFixed(2)}
            <br />
            {t("Delivery", "Aflewering")} · R{" "}
            {(
              Math.max(
                0,
                ...cart.map((l) =>
                  Number(
                    products.find((p) => p.id === l.id)?.meta.shipping || 0,
                  ),
                ),
              ) / 100
            ).toFixed(2)}
          </p>
          <label>
            {t("Email address", "E-posadres")}
            <input type="email" name="email" required />
          </label>
          <label>
            {t(
              "Delivery address for physical orders",
              "Afleweringsadres vir fisiese bestellings",
            )}
            <textarea name="address" />
          </label>
          <label>
            {t("Discount code", "Afslagkode")}
            <input name="code" />
          </label>
          <button className="btn" disabled={busy}>
            {t("Pay with Paystack (test)", "Betaal met Paystack (toets)")}
          </button>
        </form>
      )}
    </>
  );
}
