// Run locally with the dedicated Supabase project variables loaded in the environment.
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import path from "node:path";
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SECRET_KEY;
if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key)
  throw Error("Set the dedicated Supabase project URL and server secret.");
const dir = process.env.PREVIEW_DIR || ".preview",
  db = new DatabaseSync(path.join(dir, "site.sqlite"), { readOnly: true });
const entries = db
  .prepare("select id,data from records where bucket='content'")
  .all()
  .map((row) => JSON.parse(row.data));
const apply = process.argv.includes("--apply");
console.log(
  (apply ? "Importing " : "Prepared ") +
    entries.length +
    " content entries for " +
    new URL(url).hostname,
);
if (!apply) {
  console.log(
    "Run with --apply to insert entries. Existing hosted entries take precedence.",
  );
  process.exit(0);
}
const headers = { apikey: key, Authorization: "Bearer " + key };
const copied = new Set();
async function upload(bucket, id) {
  if (!/^[-a-f0-9]{36}\.(pdf|webp)$/.test(id))
    throw Error("Invalid upload name");
  const target = bucket + "/" + id;
  if (!copied.has(target)) {
    const buf = await readFile(path.join(dir, bucket, id));
    const r = await fetch(url + "/storage/v1/object/" + target, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": id.endsWith(".pdf") ? "application/pdf" : "image/webp",
        "x-upsert": "true",
      },
      body: buf,
    });
    if (!r.ok) throw Error("Upload failed for " + id);
    copied.add(target);
  }
  return url + "/storage/v1/object/public/" + target;
}
async function relocate(value) {
  if (!value?.startsWith("/api/images/")) return value;
  const id = value.split("/").pop();
  return upload(id.endsWith(".pdf") ? "press-documents" : "site-images", id);
}
for (const e of entries) {
  e.image = await relocate(e.image);
  e.url = await relocate(e.url);
  if (e.meta.gallery)
    e.meta.gallery = (
      await Promise.all(e.meta.gallery.split(/\s+/).map(relocate))
    ).join(" ");
  if (e.kind === "product" && e.meta.file) await upload("digital", e.meta.file);
}
const response = await fetch(url + "/rest/v1/records?on_conflict=bucket,id", {
  method: "POST",
  headers: {
    ...headers,
    "Content-Type": "application/json",
    Prefer: "resolution=ignore-duplicates",
  },
  body: JSON.stringify(
    entries.map((data) => ({ bucket: "content", id: data.id, data })),
  ),
});
if (!response.ok) throw Error("Content import failed");
console.log("Import completed. Review both languages before publication.");
