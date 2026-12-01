// Isolate the browser suite from the artist's preview database.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
const dir = await mkdtemp(join(tmpdir(), "dv-review-"));
const port = "3297",
  origin = "http://127.0.0.1:" + port;
const env = {
  ...process.env,
  SITE_URL: origin,
  PREVIEW_DIR: dir,
  TEST_ORIGIN: origin,
  SUPABASE_URL: "",
  SUPABASE_SECRET_KEY: "",
  RESEND_API_KEY: "",
  PAYSTACK_SECRET_KEY: "",
};
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  { env, stdio: "inherit", windowsHide: true },
);
try {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      ready = (await fetch(origin + "/admin")).ok;
    } catch {}
  }
  if (!ready) throw Error("Preview failed to start");
  const test = spawn(process.execPath, ["tests/browser.mjs"], {
    env,
    stdio: "inherit",
    windowsHide: true,
  });
  const [code] = await once(test, "exit");
  if (code) process.exitCode = 1;
} finally {
  server.kill();
}
