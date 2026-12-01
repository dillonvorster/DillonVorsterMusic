import type { NextApiRequest, NextApiResponse } from "next";
import { admin, loopback } from "../../lib/auth";
import { hosted, remote, previewDir } from "../../lib/store";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import sharp from "sharp";
export const config = { api: { bodyParser: false } };
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (
    req.method !== "POST" ||
    req.headers.origin !==
      (hosted ? process.env.SITE_URL : "http://" + req.headers.host) ||
    !(await admin(req))
  )
    return res.status(403).end();
  try {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const c of req) {
      bytes += c.length;
      if (bytes > 4 * 1024 * 1024) return res.status(413).end();
      chunks.push(Buffer.from(c));
    }
    const raw = Buffer.concat(chunks),
      digital = req.query.type === "digital",
      pdf = digital || req.query.type === "document";
    let data: Buffer;
    if (pdf) {
      if (raw.subarray(0, 5).toString() !== "%PDF-")
        return res.status(415).end();
      data = raw;
    } else {
      const photo = sharp(raw, { limitInputPixels: 32000000 });
      if (
        !["jpeg", "png", "webp"].includes((await photo.metadata()).format || "")
      )
        return res.status(415).end();
      data = await photo
        .rotate()
        .resize({ width: 2000, withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
    }
    const id = randomUUID() + (pdf ? ".pdf" : ".webp");
    const bucket = digital
      ? "digital"
      : pdf
        ? "press-documents"
        : "site-images";
    if (hosted) {
      await remote("/storage/v1/object/" + bucket + "/" + id, {
        method: "POST",
        body: new Uint8Array(data),
        headers: { "Content-Type": pdf ? "application/pdf" : "image/webp" },
      });
    } else {
      await fs.mkdir(previewDir + "/" + bucket, { recursive: true });
      await fs.writeFile(previewDir + "/" + bucket + "/" + id, data);
    }
    return res.json({
      url: digital
        ? id
        : hosted
          ? process.env.SUPABASE_URL +
            "/storage/v1/object/public/" +
            bucket +
            "/" +
            id
          : "/api/images/" + id,
    });
  } catch {
    return res.status(400).end();
  }
}
