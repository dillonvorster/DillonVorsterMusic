import fs from "node:fs";
import path from "node:path";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { seed } from "./seed";
import type { Entry } from "./model";
export const hosted = Boolean(
  process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY,
);
function local() {
  if (
    process.env.VERCEL ||
    (process.env.SITE_URL &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.env.SITE_URL))
  )
    throw Error("Configure hosted storage");
  fs.mkdirSync(previewDir, { recursive: true, mode: 0o700 });
}
export const previewDir = process.env.PREVIEW_DIR || ".preview";
let connection: import("node:sqlite").DatabaseSync | undefined;
function db() {
  local();
  if (!connection) {
    const { DatabaseSync } =
      require("node:sqlite") as typeof import("node:sqlite");
    connection = new DatabaseSync(path.join(previewDir, "site.sqlite"));
    connection.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (bucket TEXT,id TEXT, data TEXT NOT NULL,PRIMARY KEY(bucket,id)); CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY,n INTEGER NOT NULL)",
    );
  }
  return connection;
}
export async function remote(endpoint: string, options: RequestInit = {}) {
  const key = process.env.SUPABASE_SECRET_KEY!;
  const r = await fetch(process.env.SUPABASE_URL + endpoint, {
    ...options,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!r.ok) throw Error("Database service failed");
  return r;
}
export async function put(bucket: string, id: string, data: unknown) {
  if (hosted) {
    await remote("/rest/v1/records?on_conflict=bucket,id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ bucket, id, data }),
    });
    return;
  }
  db()
    .prepare(
      "insert into records values(?,?,?) on conflict(bucket,id) do update set data=excluded.data",
    )
    .run(bucket, id, JSON.stringify(data));
}
export async function rows<T>(bucket: string): Promise<T[]> {
  if (hosted) {
    const all: T[] = [];
    for (let start = 0; ; start += 500) {
      const page = await (
        await remote(
          "/rest/v1/records?bucket=eq." +
            encodeURIComponent(bucket) +
            "&select=data&order=id&limit=500&offset=" +
            start,
        )
      ).json();
      all.push(...page.map((r: { data: T }) => r.data));
      if (page.length < 500) return all;
    }
  }
  return db()
    .prepare("select data from records where bucket=? order by rowid desc")
    .all(bucket)
    .map((r) => JSON.parse(String(r.data)));
}
export async function get<T>(
  bucket: string,
  id: string,
): Promise<T | undefined> {
  if (hosted)
    return (
      await (
        await remote(
          "/rest/v1/records?bucket=eq." +
            encodeURIComponent(bucket) +
            "&id=eq." +
            encodeURIComponent(id) +
            "&select=data",
        )
      ).json()
    )[0]?.data;
  const r = db()
    .prepare("select data from records where bucket=? and id=?")
    .get(bucket, id);
  return r ? JSON.parse(String(r.data)) : undefined;
}
let initialized: Promise<void> | undefined;
async function initializeContent() {
  if (await get("system", "seed-v1")) return;
  const entries = seed();
  if (hosted) {
    await remote("/rest/v1/records?on_conflict=bucket,id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates" },
      body: JSON.stringify(
        entries.map((data) => ({ bucket: "content", id: data.id, data })),
      ),
    });
  } else {
    const insert = db().prepare("insert or ignore into records values(?,?,?)");
    for (const data of entries)
      insert.run("content", data.id, JSON.stringify(data));
  }
  await put("system", "seed-v1", { ready: true });
}
export async function content() {
  initialized ??= initializeContent().catch((e) => {
    initialized = undefined;
    throw e;
  });
  await initialized;
  return rows<Entry>("content");
}
export function secret() {
  local();
  const p = path.resolve(previewDir, "admin-key.txt");
  try {
    fs.writeFileSync(p, randomBytes(32).toString("base64url"), {
      flag: "wx",
      mode: 0o600,
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  return fs.readFileSync(p, "utf8").trim();
}
export function digest(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
export function same(a: string, b: string) {
  return timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
}
export async function limit(
  scope: string,
  identity: string,
  n: number,
  seconds: number,
) {
  const id =
    digest(scope + identity) + ":" + Math.floor(Date.now() / 1000 / seconds);
  if (hosted)
    return Boolean(
      await (
        await remote("/rest/v1/rpc/take_quota", {
          method: "POST",
          body: JSON.stringify({ slot: id, maximum: n }),
        })
      ).json(),
    );
  const r = db()
    .prepare(
      "insert into limits values(?,1) on conflict(id) do update set n=n+1 returning n",
    )
    .get(id);
  return Number(r?.n) <= n;
}
