import type { NextApiRequest, NextApiResponse } from "next";
import { signed, verify } from "../../lib/shop";
export const config = { api: { bodyParser: false } };
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > 128000) return res.status(413).end();
      chunks.push(Buffer.from(part));
    }
    const raw = Buffer.concat(chunks);
    if (!signed(raw, String(req.headers["x-paystack-signature"] || "")))
      return res.status(401).end();
    const event = JSON.parse(raw.toString());
    if (
      event.event === "charge.success" &&
      !(await verify(event.data.reference))
    )
      return res.status(409).end();
    return res.status(200).end();
  } catch {
    return res.status(503).end();
  }
}
