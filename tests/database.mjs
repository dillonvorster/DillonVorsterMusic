import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
await db.exec(
  "create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[])",
);
for (const name of ["schema", "commerce"])
  await db.exec(await readFile("supabase/" + name + ".sql", "utf8"));
await db.exec("set role anon");
await assert.rejects(() => db.query("select * from public.records"));
await assert.rejects(() => db.query("select public.take_quota('x',2)"));
await db.exec("reset role;set role service_role");
for (const expected of [true, true, false])
  assert.equal(
    (await db.query("select public.take_quota('x',2) as allowed")).rows[0]
      .allowed,
    expected,
  );
const product = {
  id: "p",
  kind: "product",
  published: true,
  meta: { stock: "2", cents: "1500" },
};
await db.query("insert into records values('content','p',$1)", [
  JSON.stringify(product),
]);
const reserve = (id, qty, cents = 1500) =>
  db.query("select reserve_order($1::jsonb)", [
    JSON.stringify({
      id,
      items: [{ id: "p", qty, cents }],
      payment: "pending",
    }),
  ]);
await assert.rejects(() => reserve("bad-price", 1, 1));
await reserve("a", 1);
await assert.rejects(() => reserve("a", 1));
await assert.rejects(() => reserve("too-many", 2));
assert.equal(
  (
    await db.query(
      "select data#>>'{meta,stock}' as stock from records where bucket='content'",
    )
  ).rows[0].stock,
  "1",
);
await db.query("select mark_paid('a')");
await db.query("select mark_paid('a')");
assert.equal(
  (
    await db.query(
      "select data->>'payment' as status from records where bucket='orders'",
    )
  ).rows[0].status,
  "paid",
);
assert.equal(
  (await db.query("select count(*) as n from records where bucket='orders'"))
    .rows[0].n,
  1,
);
await reserve("cancel", 1);
await db.query("select release_order('cancel')");
await db.query("select release_order('cancel')");
assert.equal(
  (
    await db.query(
      "select data#>>'{meta,stock}' as stock from records where bucket='content'",
    )
  ).rows[0].stock,
  "1",
);
await db.close();
console.log(
  "PASS schema, anonymous grants, quota, atomic stock, price mismatch, duplicate and idempotent settlement",
);
