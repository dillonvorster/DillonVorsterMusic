import type { NextApiRequest, NextApiResponse } from "next";
import { checkout, verify, emailToken, Order } from "../../lib/shop";
import { get, limit, same, digest, remote } from "../../lib/store";
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST" || req.headers.origin !== process.env.SITE_URL)
    return res.status(403).end();
  try {
    if (
      !(await limit(
        "checkout",
        String(
          req.headers["x-vercel-forwarded-for"] || req.socket.remoteAddress,
        ),
        20,
        600,
      ))
    )
      return res.status(429).end();
    const b = req.body;
    if (b.action === "checkout") return res.json({ url: await checkout(b) });
    if (typeof b.token !== "string" || typeof b.ref !== "string")
      return res.status(400).end();
    let o = await get<Order>("orders", b.ref);
    if (
      !o ||
      (!same(o.token, digest("tracking:" + b.token)) &&
        !same(emailToken(b.ref), b.token))
    )
      return res.status(404).end();
    if (o.payment === "pending") {
      await verify(o.id);
      o = (await get<Order>("orders", b.ref))!;
    }
    const downloads = [];
    if (o.payment === "paid")
      for (const i of o.items.filter((i) => i.file)) {
        const r = await remote(
          "/storage/v1/object/sign/digital/" + encodeURIComponent(i.file),
          { method: "POST", body: JSON.stringify({ expiresIn: 120 }) },
        );
        downloads.push({
          title: i.title,
          url:
            process.env.SUPABASE_URL +
            "/storage/v1" +
            (await r.json()).signedURL,
        });
      }
    return res.json({
      status: o.status,
      payment: o.payment,
      total: o.total,
      downloads,
    });
  } catch {
    return res
      .status(409)
      .json({
        error:
          "Checkout unavailable. Review stock, discounts and delivery details.",
      });
  }
}
