import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID, randomBytes } from "node:crypto";
import { admin, loopback, cookie } from "../../lib/auth";
import {
  put,
  get,
  rows,
  content,
  limit,
  secret,
  same,
  hosted,
  digest,
} from "../../lib/store";
import { enquiryKinds, kinds, entry } from "../../lib/model";
import { verify } from "../../lib/shop";
import { mail } from "../../lib/mail";
export const config = { api: { bodyParser: { sizeLimit: "48kb" } } };
const clean = (v: unknown, max = 200) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const safeUrl = (v: string) =>
  !v || /^https:\/\//i.test(v) || /^\/(media|api\/images)\/[\w.%-]+$/.test(v);
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader("Cache-Control", "private,no-store");
  if (req.method !== "POST") return res.status(405).end();
  const origin = req.headers.origin;
  if (
    !origin ||
    (hosted
      ? origin !== process.env.SITE_URL
      : !loopback(req) || origin !== "http://" + req.headers.host)
  )
    return res.status(403).end();
  const b = req.body || {};
  const ip =
    (process.env.VERCEL
      ? String(
          req.headers["x-vercel-forwarded-for"] || req.socket.remoteAddress,
        )
      : req.socket.remoteAddress) || "unknown";
  try {
    if (b.action === "login") {
      if (!(await limit("login", ip, 10, 900))) return res.status(429).end();
      let token = "",
        ttl = 3600;
      if (hosted) {
        const r = await fetch(
          process.env.SUPABASE_URL + "/auth/v1/token?grant_type=password",
          {
            method: "POST",
            headers: {
              apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              email: clean(b.email),
              password: clean(b.password, 512),
            }),
          },
        );
        if (r.ok) {
          const user = await r.json();
          if (
            process.env.ADMIN_USER_ID &&
            user.user?.id === process.env.ADMIN_USER_ID
          ) {
            token = user.access_token;
            ttl = Math.min(ttl, user.expires_in);
          }
        }
      } else if (loopback(req) && same(clean(b.password), secret())) {
        token = randomBytes(32).toString("hex");
        await put("sessions", digest(token), {
          expires: Date.now() + ttl * 1000,
        });
      }
      if (!token) return res.status(401).end();
      res.setHeader("Set-Cookie", cookie(token, ttl));
      return res.json({ ok: true });
    }
    if (b.action === "enquiry") {
      if (!(await limit("enquiry", ip, 8, 600))) return res.status(429).end();
      const record: Record<string, string> = {};
      for (const key of [
        "name",
        "email",
        "organisation",
        "phone",
        "type",
        "date",
        "venue",
        "location",
        "audience",
        "budget",
        "message",
        "kind",
        "locale",
      ])
        record[key] = clean(b[key], key === "message" ? 3000 : 240);
      if (
        b.website ||
        !b.consent ||
        !enquiryKinds.includes(b.kind) ||
        !record.name ||
        !/^\S+@\S+\.\S+$/.test(record.email) ||
        (["music", "ministry"].includes(b.kind) &&
          (!record.venue ||
            !record.location ||
            !record.type ||
            !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
            record.date < new Date().toISOString().slice(0, 10) ||
            !/^\d{1,8}$/.test(record.audience))) ||
        (!["music", "ministry"].includes(b.kind) && !record.message)
      )
        return res.status(400).end();
      const id = randomUUID();
      await put("enquiries", id, {
        ...record,
        id,
        created: new Date().toISOString(),
        status: "New",
        notes: "",
        consent: true,
      });
      await mail(
        "enquiry-" + id,
        process.env.BOOKING_INBOX || "",
        "New " + record.kind + " enquiry",
        "An enquiry from " +
          record.name +
          " is ready in your private dashboard.",
      );
      return res.status(201).json({ ok: true, id });
    }
    if (!(await admin(req))) return res.status(401).end();
    if (b.action === "logout") {
      if (!hosted) {
        const token = req.cookies.dv_session;
        if (token) await put("sessions", digest(token), { expires: 0 });
      } else {
        await fetch(process.env.SUPABASE_URL + "/auth/v1/logout", {
          method: "POST",
          headers: {
            apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
            Authorization: "Bearer " + req.cookies.dv_session,
          },
        });
      }
      res.setHeader("Set-Cookie", cookie("", 0));
      return res.json({ ok: true });
    }
    if (b.action === "save") {
      const v = b.entry || {};
      if (
        !kinds.includes(v.kind) ||
        !clean(v.title) ||
        !clean(v.titleAf) ||
        !safeUrl(clean(v.image, 2000)) ||
        !safeUrl(clean(v.url, 2000))
      )
        return res.status(400).end();
      const id = clean(v.id) || randomUUID();
      if (!/^[\w-]{1,100}$/.test(id)) return res.status(400).end();
      const meta: Record<string, string> = {};
      for (const [k, x] of Object.entries(v.meta || {})) {
        const val = clean(x, 1200);
        if (
          ["spotify", "apple", "youtube", "gallery", "proposal"].includes(k) &&
          val.split(/\s+/).some((u) => !safeUrl(u))
        )
          return res.status(400).end();
        meta[clean(k, 40)] = val;
      }
      if (
        v.kind === "product" &&
        (!/^[1-9]\d{0,7}$/.test(meta.cents) || !/^\d{1,6}$/.test(meta.stock))
      )
        return res.status(400).end();
      if (
        v.date &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) ||
          !Number.isFinite(Date.parse(v.date)))
      )
        return res.status(400).end();
      if (
        v.kind === "discount" &&
        (!/^\d{1,2}$/.test(meta.percent) || Number(meta.percent) < 1)
      )
        return res.status(400).end();
      if (
        v.kind === "product" &&
        ((meta.shipping && !/^\d{1,7}$/.test(meta.shipping)) ||
          (meta.file && !/^[-a-f0-9]{36}\.pdf$/.test(meta.file)))
      )
        return res.status(400).end();
      const e = entry(id, v.kind, clean(v.title), clean(v.titleAf), {
        body: clean(v.body, 6000),
        bodyAf: clean(v.bodyAf, 6000),
        url: clean(v.url, 2000),
        image: clean(v.image, 2000),
        date: clean(v.date, 10),
        published: v.published === true,
        featured: v.featured === true,
        meta,
      });
      await put("content", id, e);
      return res.json({ ok: true });
    }
    if (b.action === "update") {
      const bucket = b.bucket === "orders" ? "orders" : "enquiries";
      const old = await get<Record<string, unknown>>(bucket, clean(b.id));
      if (!old) return res.status(404).end();
      const allowed =
        bucket === "orders"
          ? ["Processing", "Packed", "Dispatched", "Delivered"]
          : ["New", "In progress", "Confirmed", "Closed"];
      if (!allowed.includes(b.status)) return res.status(400).end();
      if (bucket === "orders" && old.payment !== "paid")
        return res.status(409).end();
      await put(bucket, clean(b.id), {
        ...old,
        status: b.status,
        notes: clean(b.notes, 3000),
      });
      return res.json({ ok: true });
    }
    if (b.action === "reconcile") {
      await verify(clean(b.id));
      return res.json({ ok: true });
    }
    if (b.action === "retryMail") {
      const m = await get<{
        id: string;
        to: string;
        subject: string;
        text: string;
      }>("mail", clean(b.id));
      if (!m) return res.status(404).end();
      return res
        .status(
          (await mail(
            m.id,
            m.to || process.env.BOOKING_INBOX || "",
            m.subject,
            m.text,
          ))
            ? 200
            : 503,
        )
        .json({});
    }
    return res.status(400).end();
  } catch {
    return res.status(503).json({ error: "Service unavailable" });
  }
}
