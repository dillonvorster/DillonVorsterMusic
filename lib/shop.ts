import { createHmac, randomUUID } from "node:crypto";
import { content, get, put, hosted, remote, digest, same } from "./store";
import { mail } from "./mail";
export interface Order {
  id: string;
  email: string;
  token: string;
  created: string;
  status: string;
  payment: string;
  total: number;
  locale: string;
  address: string;
  items: {
    id: string;
    title: string;
    qty: number;
    cents: number;
    variant: string;
    file: string;
  }[];
  shipping: number;
  discount: number;
  url?: string;
  notes?: string;
}
export function paykey() {
  const k = process.env.PAYSTACK_SECRET_KEY;
  if (!k?.startsWith("sk_test_")) throw Error("Test checkout is unavailable");
  return k;
}
export async function gateway(path: string, body?: unknown) {
  const r = await fetch("https://api.paystack.co/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + paykey(),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await r.json();
  if (!r.ok || !result.status) {
    const error = Object.assign(new Error("Payment service unavailable"), {
      definitive: r.status >= 400 && r.status < 500 && r.status !== 429,
    });
    throw error;
  }
  return result.data;
}
export function emailToken(ref: string) {
  return createHmac("sha256", paykey())
    .update("tracking:" + ref)
    .digest("hex");
}
export function signed(raw: Buffer, signature: string) {
  return same(
    createHmac("sha512", paykey()).update(raw).digest("hex"),
    signature,
  );
}
export async function checkout(b: any) {
  paykey();
  if (!hosted) throw Error("Configure hosted inventory for test checkout");
  if (
    !/^[a-zA-Z0-9_-]{40,100}$/.test(b.token) ||
    typeof b.email !== "string" ||
    b.email.length > 240 ||
    !/^\S+@\S+\.\S+$/.test(b.email) ||
    !Array.isArray(b.items) ||
    !b.items.length ||
    b.items.length > 30
  )
    throw Error("Invalid cart");
  const ref = digest(b.token).slice(0, 40);
  const existing = await get<Order>("orders", ref);
  if (existing?.url && existing.payment === "pending") return existing.url;
  if (existing) throw Error("Order already submitted");
  const all = await content();
  const items: Order["items"] = [];
  let shipping = 0,
    physical = false;
  for (const line of b.items) {
    const p = all.find(
      (v) => v.published && v.kind === "product" && v.id === line.id,
    );
    if (!p || !Number.isInteger(line.qty) || line.qty < 1 || line.qty > 50)
      throw Error("Invalid item");
    const options = (p.meta.variants || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (options.length && !options.includes(line.variant))
      throw Error("Select a variant");
    if (!p.meta.file) {
      physical = true;
      shipping = Math.max(shipping, Number(p.meta.shipping || 0));
    }
    items.push({
      id: p.id,
      title: p.title,
      qty: line.qty,
      cents: Number(p.meta.cents),
      variant: String(line.variant || "").slice(0, 100),
      file: p.meta.file || "",
    });
  }
  if (physical && (!b.address || String(b.address).trim().length < 10))
    throw Error("Delivery address required");
  const subtotal = items.reduce((s, i) => s + i.qty * i.cents, 0);
  const coupon = all.find(
    (v) =>
      v.kind === "discount" &&
      v.published &&
      v.title.toUpperCase() ===
        String(b.code || "")
          .trim()
          .toUpperCase(),
  );
  if (b.code && !coupon) throw Error("Invalid code");
  const percent = Number(coupon?.meta.percent || 0);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100)
    throw Error("Invalid discount");
  const discount = Math.floor((subtotal * percent) / 100);
  const total = subtotal + shipping - discount;
  if (!Number.isSafeInteger(total) || total < 100)
    throw Error("Invalid order total");
  const order: Order = {
    id: ref,
    email: b.email,
    token: digest("tracking:" + b.token),
    created: new Date().toISOString(),
    status: "Processing",
    payment: "pending",
    total,
    locale: b.locale === "af" ? "af" : "en",
    address: String(b.address || "").slice(0, 600),
    items,
    shipping,
    discount,
  };
  await remote("/rest/v1/rpc/reserve_order", {
    method: "POST",
    body: JSON.stringify({ purchase: order }),
  });
  let tx;
  try {
    tx = await gateway("transaction/initialize", {
      email: b.email,
      amount: total,
      currency: "ZAR",
      reference: ref,
      callback_url:
        process.env.SITE_URL + "/" + order.locale + "/shop?order=" + ref,
    });
  } catch (e) {
    if ((e as { definitive?: boolean }).definitive) await release(ref);
    throw e;
  }
  if (!/^https:\/\/checkout\.paystack\.com\//.test(tx.authorization_url))
    throw Error("Invalid checkout URL");
  await remote("/rest/v1/rpc/set_order_url", {
    method: "POST",
    body: JSON.stringify({ ref, address: tx.authorization_url }),
  });
  return tx.authorization_url;
}
export async function release(ref: string) {
  await remote("/rest/v1/rpc/release_order", {
    method: "POST",
    body: JSON.stringify({ ref }),
  });
}
export async function verify(ref: string) {
  if (!/^[a-f0-9]{40}$/.test(ref)) throw Error("Invalid reference");
  const o = await get<Order>("orders", ref);
  if (!o) throw Error("Unknown transaction");
  const v = await gateway("transaction/verify/" + ref);
  if (
    v.domain === "test" &&
    v.reference === ref &&
    ["failed", "abandoned", "reversed"].includes(v.status)
  ) {
    await release(ref);
    return false;
  }
  if (
    v.domain !== "test" ||
    v.status !== "success" ||
    v.reference !== ref ||
    v.amount !== o.total ||
    v.currency !== "ZAR"
  )
    return false;
  await remote("/rest/v1/rpc/mark_paid", {
    method: "POST",
    body: JSON.stringify({ ref }),
  });
  await mail(
    "paid-" + ref,
    o.email,
    o.locale === "af" ? "Bestelling bevestig" : "Order confirmed",
    (o.locale === "af"
      ? "Jou bestelling is betaal. "
      : "Your order is paid. ") +
      "ZAR " +
      (o.total / 100).toFixed(2) +
      " · " +
      ref +
      "\n" +
      process.env.SITE_URL +
      "/" +
      o.locale +
      "/shop?order=" +
      ref +
      "#access=" +
      emailToken(ref),
  );
  return true;
}
