import type { IncomingMessage } from "node:http";
import { hosted, get, digest } from "./store";
export function loopback(req: IncomingMessage) {
  return (
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || "") &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress || "",
    )
  );
}
export async function admin(req: IncomingMessage) {
  const token = (req.headers.cookie || "").match(
    /(?:^|; )dv_session=([^;]+)/,
  )?.[1];
  if (!token) return false;
  if (hosted) {
    const r = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", {
      headers: {
        apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
        Authorization: "Bearer " + token,
      },
      cache: "no-store",
    });
    return (
      r.ok &&
      Boolean(process.env.ADMIN_USER_ID) &&
      (await r.json()).id === process.env.ADMIN_USER_ID
    );
  }
  return (
    loopback(req) &&
    ((await get<{ expires: number }>("sessions", digest(token)))?.expires ||
      0) > Date.now()
  );
}
export function cookie(token: string, seconds: number) {
  return (
    "dv_session=" +
    token +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
    seconds +
    (hosted ? "; Secure" : "")
  );
}
