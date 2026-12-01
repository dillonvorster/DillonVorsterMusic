import type { GetServerSideProps } from "next";
import Head from "next/head";
import { useState } from "react";
import { content, rows, secret, hosted } from "../lib/store";
import { admin, loopback } from "../lib/auth";
import { kinds, entry, Entry, Kind, routes } from "../lib/model";
type RecordRow = Record<string, any>;
interface Props {
  authorized: boolean;
  cloud: boolean;
  entries: Entry[];
  enquiries: RecordRow[];
  orders: RecordRow[];
  mail: RecordRow[];
}
export const getServerSideProps: GetServerSideProps<Props> = async ({
  req,
  res,
}) => {
  res.setHeader("Cache-Control", "private,no-store");
  if (!hosted) {
    if (!loopback(req)) return { notFound: true };
    secret();
  }
  const authorized = await admin(req);
  return {
    props: {
      authorized,
      cloud: hosted,
      entries: authorized ? await content() : [],
      enquiries: authorized ? await rows("enquiries") : [],
      orders: authorized ? await rows("orders") : [],
      mail: authorized ? await rows("mail") : [],
    },
  };
};
const fields: Partial<Record<Kind, string[]>> = {
  release: ["spotify", "apple", "youtube"],
  message: ["youtube"],
  product: [
    "category",
    "cents",
    "stock",
    "variants",
    "shipping",
    "gallery",
    "file",
  ],
  discount: ["percent"],
  press: ["category", "youtube"],
  document: ["category"],
  settings: [
    "eyebrow",
    "eyebrowAf",
    "roles",
    "rolesAf",
    "contact",
    "description",
    "descriptionAf",
    "verification",
    "ga",
    "pixel",
  ],
};
const labels: Record<string, string> = {
  cents: "Price in cents (ZAR)",
  stock: "Available units",
  variants: "Size / colour options, separated by commas",
  shipping: "Delivery fee in cents",
  file: "Private digital PDF",
  gallery: "Additional photo URLs, separated by spaces",
  percent: "Discount percentage",
  ga: "GA4 measurement ID",
  pixel: "Meta Pixel ID",
  verification: "Search Console verification",
  description: "SEO description · English",
  descriptionAf: "SEO description · Afrikaans",
};
export default function Dashboard({
  authorized,
  cloud,
  entries,
  enquiries,
  orders,
  mail,
}: Props) {
  const [tab, select] = useState("Overview"),
    [edit, editing] = useState<Entry | null>(null),
    [msg, status] = useState(""),
    [busy, working] = useState(false);
  async function send(data: unknown) {
    working(true);
    status("");
    try {
      const r = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!r.ok) throw Error();
      location.reload();
    } catch {
      status("Unable to save. Check the details and try again.");
    } finally {
      working(false);
    }
  }
  function start(k: Kind) {
    editing(
      k === "settings"
        ? entries.find((x) => x.id === "site") ||
            entry("site", k, "Dillon Vorster", "Dillon Vorster")
        : entry("", k, "", "", { published: false }),
    );
    status("");
  }
  async function upload(
    file: File | undefined,
    digital = false,
    document = false,
  ) {
    if (!file || !edit) return;
    working(true);
    try {
      const r = await fetch(
        "/api/upload" +
          (digital ? "?type=digital" : document ? "?type=document" : ""),
        { method: "POST", body: file },
      );
      if (!r.ok) throw Error();
      const j = await r.json();
      editing(
        digital
          ? { ...edit, meta: { ...edit.meta, file: j.url } }
          : document
            ? { ...edit, url: j.url }
            : { ...edit, image: j.url },
      );
      status("Upload ready. Save to apply.");
    } catch {
      status("Upload failed. Choose a supported file under 4 MB.");
    } finally {
      working(false);
    }
  }
  return (
    <div className="admin">
      <Head>
        <title>Artist management · Dillon Vorster</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <header>
        <a className="brand" href="/en">
          <b>DV</b>
          <span>Dillon Vorster</span>
        </a>
        {authorized && (
          <button
            className="headerbtn"
            onClick={() => send({ action: "logout" })}
          >
            Sign out
          </button>
        )}
      </header>
      <main className="wrap">
        <small>Artist management</small>
        <h1>{authorized ? "Dashboard" : "Private sign-in"}</h1>
        <p role="status">{msg}</p>
        {!authorized ? (
          <form
            className="form paper"
            onSubmit={(e) => {
              e.preventDefault();
              send({
                ...Object.fromEntries(new FormData(e.currentTarget)),
                action: "login",
              });
            }}
          >
            {cloud && (
              <label>
                Email
                <input
                  type="email"
                  autoComplete="username"
                  name="email"
                  required
                />
              </label>
            )}
            <label>
              {cloud ? "Password" : "Local preview access key"}
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="btn" disabled={busy}>
              Sign in
            </button>
          </form>
        ) : (
          <>
            <div className="tabs">
              {["Overview", "Content", "Enquiries", "Orders", "Email"].map(
                (s) => (
                  <button
                    className={"btn " + (s === tab ? "" : "ghost")}
                    key={s}
                    onClick={() => {
                      select(s);
                      editing(null);
                    }}
                  >
                    {s}
                  </button>
                ),
              )}
            </div>
            {tab === "Overview" && (
              <div className="cards">
                {[
                  [enquiries.length, "Enquiries"],
                  [
                    orders.filter((o) => o.payment === "paid").length,
                    "Paid orders",
                  ],
                  [
                    "R " +
                      (
                        orders
                          .filter((o) => o.payment === "paid")
                          .reduce((a, o) => a + Number(o.total || 0), 0) / 100
                      ).toFixed(2),
                    "Paid sales",
                  ],
                  [
                    enquiries.filter((e) => e.kind === "music").length,
                    "Music enquiries",
                  ],
                  [
                    enquiries.filter((e) => e.kind === "ministry").length,
                    "Ministry enquiries",
                  ],
                  [
                    enquiries.filter((e) => e.kind === "partner").length,
                    "Partnership enquiries",
                  ],
                  [
                    entries.filter((v) => v.published).length,
                    "Published entries",
                  ],
                ].map(([n, k]) => (
                  <div className="tile stat" key={k}>
                    <h2>{n}</h2>
                    {k}
                  </div>
                ))}
              </div>
            )}
            {tab === "Content" &&
              (!edit ? (
                <>
                  <div className="fields">
                    <label>
                      Add or manage content
                      <select
                        value=""
                        onChange={(e) => start(e.target.value as Kind)}
                      >
                        <option value="" disabled>
                          Select type
                        </option>
                        {kinds.map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {entries.map((v) => (
                    <button
                      className="newsrow"
                      key={v.id}
                      onClick={() => editing(v)}
                    >
                      <span>{v.kind}</span>
                      <strong>{v.title}</strong>
                      <span>{v.published ? "Published" : "Draft"}</span>
                    </button>
                  ))}
                </>
              ) : (
                <form
                  className="form paper"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send({ action: "save", entry: edit });
                  }}
                >
                  <small>{edit.kind}</small>
                  <h2>{edit.title || "New entry"}</h2>
                  <div className="fields">
                    {(
                      [
                        "title",
                        "titleAf",
                        "body",
                        "bodyAf",
                        "date",
                        "url",
                        "image",
                      ] as const
                    ).map((k, i) => (
                      <label key={k}>
                        {
                          [
                            "Title · English",
                            "Title · Afrikaans",
                            "Body · English",
                            "Body · Afrikaans",
                            "Publication date",
                            "Website or document URL",
                            "Image URL",
                          ][i]
                        }
                        {k.startsWith("body") ? (
                          <textarea
                            rows={5}
                            value={edit[k]}
                            onChange={(e) =>
                              editing({ ...edit, [k]: e.target.value })
                            }
                          />
                        ) : (
                          <input
                            required={k.startsWith("title")}
                            type={k === "date" ? "date" : "text"}
                            value={edit[k]}
                            onChange={(e) =>
                              editing({ ...edit, [k]: e.target.value })
                            }
                          />
                        )}
                      </label>
                    ))}
                  </div>
                  <label>
                    Upload photograph
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => upload(e.target.files?.[0])}
                    />
                  </label>
                  {edit.image && (
                    <img
                      className="thumb"
                      src={edit.image}
                      alt="Image preview"
                    />
                  )}
                  {(fields[edit.kind] || []).map((k) => (
                    <label key={k}>
                      {labels[k] || k}
                      <input
                        value={edit.meta[k] || ""}
                        onChange={(e) =>
                          editing({
                            ...edit,
                            meta: { ...edit.meta, [k]: e.target.value },
                          })
                        }
                      />
                    </label>
                  ))}
                  {edit.kind === "document" && (
                    <label>
                      Upload press document PDF
                      <input
                        type="file"
                        accept="application/pdf"
                        onChange={(e) =>
                          upload(e.target.files?.[0], false, true)
                        }
                      />
                    </label>
                  )}
                  {edit.kind === "product" && (
                    <label>
                      Upload digital product PDF
                      <input
                        type="file"
                        accept="application/pdf"
                        onChange={(e) => upload(e.target.files?.[0], true)}
                      />
                    </label>
                  )}
                  {edit.kind === "settings" &&
                    Object.keys(routes)
                      .filter((k) => k !== "home")
                      .map((k) => (
                        <label key={k} className="check">
                          <input
                            type="checkbox"
                            checked={edit.meta["hide_" + k] === "true"}
                            onChange={(e) =>
                              editing({
                                ...edit,
                                meta: {
                                  ...edit.meta,
                                  ["hide_" + k]: String(e.target.checked),
                                },
                              })
                            }
                          />
                          Hide {k}
                        </label>
                      ))}
                  {(["featured", "published"] as const).map((k) => (
                    <label key={k} className="check">
                      <input
                        type="checkbox"
                        checked={edit[k]}
                        onChange={(e) =>
                          editing({ ...edit, [k]: e.target.checked })
                        }
                      />
                      {k}
                    </label>
                  ))}
                  <div className="actions">
                    <button className="btn" disabled={busy}>
                      Save entry
                    </button>
                    <button type="button" onClick={() => editing(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ))}
            {["Enquiries", "Orders"].includes(tab) &&
              (tab === "Orders" ? orders : enquiries).map((r) => (
                <details key={r.id} className="record">
                  <summary>
                    {r.name || r.email} · {r.kind || r.payment} · {r.status}
                  </summary>
                  <dl>
                    {Object.entries(r)
                      .filter(
                        ([k]) =>
                          !["token", "url", "notes", "status"].includes(k),
                      )
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>
                            {typeof v === "object"
                              ? JSON.stringify(v)
                              : String(v)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  {tab === "Orders" && r.payment === "pending" && (
                    <button
                      className="btn"
                      onClick={() => send({ action: "reconcile", id: r.id })}
                    >
                      Check payment with Paystack
                    </button>
                  )}
                  <form
                    className="form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      send({
                        ...Object.fromEntries(new FormData(e.currentTarget)),
                        action: "update",
                        id: r.id,
                        bucket: tab.toLowerCase(),
                      });
                    }}
                  >
                    <label>
                      Status
                      <select name="status" defaultValue={r.status}>
                        {(tab === "Orders"
                          ? ["Processing", "Packed", "Dispatched", "Delivered"]
                          : ["New", "In progress", "Confirmed", "Closed"]
                        ).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Internal notes
                      <textarea name="notes" defaultValue={r.notes} />
                    </label>
                    <button className="btn" disabled={busy}>
                      Save changes
                    </button>
                  </form>
                </details>
              ))}
            {tab === "Enquiries" && !enquiries.length && (
              <p>No enquiries received.</p>
            )}
            {tab === "Orders" && !orders.length && <p>No orders received.</p>}
            {tab === "Email" &&
              (mail.length ? (
                mail.map((m) => (
                  <div className="record" key={m.id}>
                    {m.subject} · {m.status}{" "}
                    {m.status !== "sent" && (
                      <button
                        onClick={() => send({ action: "retryMail", id: m.id })}
                      >
                        Retry delivery
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p>No notifications queued.</p>
              ))}
          </>
        )}
      </main>
    </div>
  );
}
