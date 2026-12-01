import type { GetServerSideProps } from "next";
import { content } from "../lib/store";
import { routes } from "../lib/model";
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const all = (await content()).filter((e) => e.published),
    site = all.find((e) => e.id === "site"),
    base = process.env.SITE_URL || "http://127.0.0.1:3210";
  const paths = Object.keys(routes)
    .filter(
      (k) =>
        site?.meta["hide_" + k] !== "true" &&
        (k !== "shop" || all.some((e) => e.kind === "product")),
    )
    .map((k) => (k === "home" ? "" : "/" + k));
  if (paths.includes("/press"))
    paths.push(
      ...all.filter((e) => e.kind === "press").map((e) => "/press/" + e.id),
    );
  if (paths.includes("/bookings"))
    paths.push("/bookings/music", "/bookings/ministry");
  res.setHeader("Content-Type", "application/xml");
  res.end(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      ["en", "af"]
        .flatMap((l) =>
          paths.map((p) => "<url><loc>" + base + "/" + l + p + "</loc></url>"),
        )
        .join("") +
      "</urlset>",
  );
  return { props: {} };
};
export default function Sitemap() {
  return null;
}
