import type { NextApiRequest, NextApiResponse } from "next";
import { previewDir } from "../../../lib/store";
import fs from "node:fs/promises";
import { loopback } from "../../../lib/auth";
export default async function image(req: NextApiRequest, res: NextApiResponse) {
  const n = String(req.query.name);
  if (!loopback(req) || !/^[-a-f0-9]{36}\.(webp|pdf)$/.test(n))
    return res.status(404).end();
  try {
    const pdf = n.endsWith(".pdf");
    res.setHeader("Content-Type", pdf ? "application/pdf" : "image/webp");
    if (pdf) res.setHeader("Content-Disposition", "attachment");
    res.end(
      await fs.readFile(
        previewDir + (pdf ? "/press-documents/" : "/site-images/") + n,
      ),
    );
  } catch {
    res.status(404).end();
  }
}
