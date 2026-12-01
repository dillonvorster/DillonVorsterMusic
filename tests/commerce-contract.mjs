import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash, createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
const pg = new PGlite();
await pg.exec(
  "create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[])",
);
for (const s of ["schema", "commerce"])
  await pg.exec(await readFile("supabase/" + s + ".sql", "utf8"));
const emails = new Map(),
  transactions = new Map(),
  files = new Map();
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost"),
    p = url.pathname,
    parts = [];
  for await (const c of req) parts.push(c);
  const raw = Buffer.concat(parts);
  try {
    const b =
      raw.length && !p.startsWith("/storage/v1/object/digital/")
        ? JSON.parse(raw)
        : {};
    let result = {};
    if (p === "/auth/v1/token")
      result = {
        access_token: "fixture-owner",
        user: { id: "owner" },
        expires_in: 3600,
      };
    else if (p === "/auth/v1/user")
      result = {
        id:
          req.headers.authorization === "Bearer fixture-owner"
            ? "owner"
            : "stranger",
      };
    else if (p === "/rest/v1/records" && req.method === "POST") {
      for (const r of [].concat(b)) {
        const conflict = req.headers.prefer?.includes("ignore-duplicates")
          ? "do nothing"
          : "do update set data=excluded.data";
        await pg.query(
          "insert into records values($1,$2,$3) on conflict(bucket,id) " +
            conflict,
          [r.bucket, r.id, JSON.stringify(r.data)],
        );
      }
    } else if (p === "/rest/v1/records") {
      const bucket = url.searchParams.get("bucket").slice(3),
        id = url.searchParams.get("id")?.slice(3);
      result = (
        await pg.query(
          "select data from records where bucket=$1" + (id ? " and id=$2" : ""),
          id ? [bucket, id] : [bucket],
        )
      ).rows;
    } else if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop();
      assert.ok(
        ["reserve_order", "take_quota", "set_order_url", "mark_paid"].includes(
          fn,
        ),
      );
      result = (
        await pg.query(
          "select " +
            fn +
            "(" +
            Object.keys(b)
              .map((_, i) => "$" + (i + 1))
              .join(",") +
            ") as v",
          Object.values(b).map((v) =>
            typeof v === "object" ? JSON.stringify(v) : v,
          ),
        )
      ).rows[0].v;
    } else if (p === "/paystack/transaction/initialize") {
      transactions.set(b.reference, b);
      result = {
        status: true,
        data: { authorization_url: "https://checkout.paystack.com/test-order" },
      };
    } else if (p.startsWith("/paystack/transaction/verify/")) {
      const ref = p.split("/").pop();
      result = {
        status: true,
        data: { ...transactions.get(ref), status: "success", domain: "test" },
      };
    } else if (p === "/emails") emails.set(req.headers["idempotency-key"], b);
    else if (p.startsWith("/storage/v1/object/digital/"))
      files.set(p.split("/").pop(), raw);
    else if (p.startsWith("/storage/v1/object/sign/digital/")) {
      assert.ok(files.has(p.split("/").pop()));
      assert.equal(b.expiresIn, 120);
      result = { signedURL: "/object/sign/digital/fixture?token=test" };
    } else {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(result));
  } catch {
    res.writeHead(400).end();
  }
});
fixture.listen(0, "127.0.0.1");
await once(fixture, "listening");
const mock = "http://127.0.0.1:" + fixture.address().port,
  base = "http://127.0.0.1:3298",
  key = "sk_test_contract_fixture";
const server = spawn(
  process.execPath,
  [
    "--require",
    path.resolve("tests/provider-fixture.cjs"),
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "3298",
  ],
  {
    windowsHide: true,
    stdio: "inherit",
    env: {
      ...process.env,
      SITE_URL: base,
      SUPABASE_URL: mock,
      SUPABASE_SECRET_KEY: "fixture-service",
      SUPABASE_PUBLISHABLE_KEY: "fixture-public",
      ADMIN_USER_ID: "owner",
      PAYSTACK_SECRET_KEY: key,
      MAIL_FROM: "test@example.invalid",
      BOOKING_INBOX: "bookings@example.invalid",
      RESEND_API_KEY: "fixture",
      TEST_GATEWAY: mock,
    },
  },
);
const post = (route, b, cookie = "") =>
  fetch(base + route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: base,
      Cookie: cookie,
    },
    body: JSON.stringify(b),
  });
try {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      ready = (await fetch(base + "/en")).ok;
    } catch {}
  }
  assert.ok(ready);
  const login = await post("/api/manage", {
    action: "login",
    email: "owner@example.invalid",
    password: "fixture",
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const upload = await fetch(base + "/api/upload?type=digital", {
    method: "POST",
    headers: { Origin: base, Cookie: cookie },
    body: await readFile("public/media/press-kit-en.pdf"),
  });
  assert.equal(upload.status, 200);
  const file = (await upload.json()).url;
  const entry = {
    id: "proof",
    kind: "product",
    title: "Fixture",
    titleAf: "Toets",
    published: true,
    meta: { cents: "2000", stock: "3", file },
  };
  assert.equal(
    (await post("/api/manage", { action: "save", entry }, cookie)).status,
    200,
  );
  await post(
    "/api/manage",
    {
      action: "save",
      entry: {
        ...entry,
        id: "coupon",
        kind: "discount",
        title: "TEN",
        meta: { percent: "10" },
      },
    },
    cookie,
  );
  const token = "a".repeat(64),
    ref = createHash("sha256").update(token).digest("hex").slice(0, 40);
  const cart = {
    action: "checkout",
    items: [{ id: "proof", qty: 2, cents: 1 }],
    email: "buyer@example.invalid",
    token,
    code: "TEN",
  };
  assert.equal((await post("/api/shop", cart)).status, 200);
  assert.equal((await post("/api/shop", cart)).status, 200);
  assert.equal(transactions.get(ref).amount, 3600);
  assert.equal(transactions.get(ref).currency, "ZAR");
  const webhook = (b) =>
      fetch(base + "/api/paystack", {
        method: "POST",
        headers: { "x-paystack-signature": b },
        body: payload,
      }),
    payload = JSON.stringify({
      event: "charge.success",
      data: { reference: ref },
    });
  assert.equal((await webhook("invalid")).status, 401);
  const signature = createHmac("sha512", key).update(payload).digest("hex");
  for (let i = 0; i < 2; i++)
    assert.equal((await webhook(signature)).status, 200);
  assert.equal(emails.size, 1);
  assert.equal(
    (await post("/api/shop", { action: "track", ref, token: "wrong" })).status,
    404,
  );
  const tracked = await (
    await post("/api/shop", { action: "track", ref, token })
  ).json();
  assert.equal(tracked.payment, "paid");
  assert.equal(tracked.downloads.length, 1);
  assert.equal(
    (
      await post(
        "/api/manage",
        { action: "update", bucket: "orders", id: ref, status: "Delivered" },
        cookie,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await post("/api/manage", {
        action: "enquiry",
        kind: "partner",
        locale: "en",
        name: "Fixture",
        email: "organiser@example.invalid",
        message: "Fixture enquiry",
        consent: true,
      })
    ).status,
    201,
  );
  assert.equal(emails.size, 2);
  console.log(
    "PASS isolated provider contracts: ZAR prices, coupon, duplicate checkout, webhook authentication, verified settlement, mail, private PDF delivery, order fulfilment and sponsorship enquiry.",
  );
} finally {
  server.kill();
  fixture.closeAllConnections();
  fixture.close();
  await pg.close();
}
