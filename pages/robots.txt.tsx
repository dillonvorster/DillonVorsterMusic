import type { GetServerSideProps } from "next";
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader("Content-Type", "text/plain");
  res.end(
    process.env.PUBLIC_INDEXING === "true"
      ? "User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: " +
          process.env.SITE_URL +
          "/sitemap.xml"
      : "User-agent: *\nDisallow: /",
  );
  return { props: {} };
};
export default function Robots() {
  return null;
}
