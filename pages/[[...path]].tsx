import Head from "next/head";
import type { GetServerSideProps } from "next";
import { useState } from "react";
import { content } from "../lib/store";
import type { Entry, Section } from "../lib/model";
import { routes } from "../lib/model";
import Enquiry from "../components/Enquiry";
import Media from "../components/Media";
import Shop from "../components/Shop";
import Tracking from "../components/Tracking";
type Props = {
  af: boolean;
  section: Section;
  sub: string;
  items: Entry[];
  base: string;
  indexable: boolean;
};
export const getServerSideProps: GetServerSideProps<Props> = async ({
  params,
  res,
}) => {
  const parts = (params?.path || []) as string[];
  if (!parts.length)
    return { redirect: { destination: "/en", permanent: false } };
  const [lang, s = "home", sub = ""] = parts;
  if (
    !["en", "af"].includes(lang) ||
    !Object.hasOwn(routes, s) ||
    parts.length > 3
  )
    return { notFound: true };
  const items = (await content())
    .filter((e) => e.published && e.kind !== "discount")
    .map((e) => ({
      ...e,
      meta: Object.fromEntries(
        Object.entries(e.meta).filter(([k]) => !["file", "notes"].includes(k)),
      ),
    }));
  if (
    items.find((e) => e.id === "site")?.meta["hide_" + s] === "true" ||
    (s === "shop" && !items.some((e) => e.kind === "product")) ||
    (sub &&
      !(
        (s === "bookings" && ["music", "ministry"].includes(sub)) ||
        (s === "press" && items.some((e) => e.kind === "press" && e.id === sub))
      ))
  )
    return { notFound: true };
  res.setHeader("Cache-Control", "private,no-store");
  return {
    props: {
      af: lang === "af",
      section: s as Section,
      sub,
      items,
      base: process.env.SITE_URL || "http://127.0.0.1:3210",
      indexable: process.env.PUBLIC_INDEXING === "true",
    },
  };
};
export default function Site({
  af,
  section: s,
  sub,
  items,
  base,
  indexable,
}: Props) {
  const t = (a: string, b: string) => (af ? b : a);
  const title = (e: Entry) => (af ? e.titleAf : e.title);
  const body = (e: Entry) => (af ? e.bodyAf : e.body);
  const lang = af ? "af" : "en";
  const href = (s: Section, sub = "") =>
    "/" + lang + (s === "home" ? "" : "/" + s) + (sub ? "/" + sub : "");
  const by = (k: string) => items.filter((e) => e.kind === k);
  const setting = items.find((e) => e.id === "site");
  const show = (k: Section) =>
    setting?.meta["hide_" + k] !== "true" &&
    (k !== "shop" || by("product").length > 0);
  const releases = by("release").sort((a, b) => b.date.localeCompare(a.date)),
    release = releases.find((e) => e.featured) || releases[0],
    artist = items.find((e) => e.id === "artist"),
    ministry = items.find((e) => e.id === "ministry");
  const news = by("press").sort((a, b) => b.date.localeCompare(a.date)),
    article = news.find((e) => e.id === sub);
  const [open, menu] = useState(false);
  const label = (k: Section) => routes[k][af ? 1 : 0];
  const pageTitle =
    (article
      ? title(article)
      : s === "home"
        ? t("Official website", "Amptelike webwerf")
        : label(s)) + " · Dillon Vorster";
  const description = article
    ? body(article)
    : setting?.meta[af ? "descriptionAf" : "description"] ||
      (artist ? body(artist) : "Dillon Vorster");
  const url = href(s, sub);
  const date = (d: string) =>
    d
      ? new Intl.DateTimeFormat(af ? "af-ZA" : "en-ZA", {
          year: "numeric",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        }).format(new Date(d + "T12:00:00Z"))
      : "";
  const button = (k: Section, text: string, sub = "", cls = "btn") =>
    show(k) ? (
      <a className={cls} href={href(k, sub)}>
        {text}
      </a>
    ) : null;
  const nav = (k: Section) => (
    <a key={k} aria-current={s === k ? "page" : undefined} href={href(k)}>
      {label(k)}
    </a>
  );
  const streams = (e: Entry) => (
    <div className="stream">
      {[
        ["apple", "Apple Music"],
        ["spotify", "Spotify"],
        ["youtube", "YouTube"],
      ].map(
        ([key, text]) =>
          e.meta[key] && (
            <a
              key={key}
              href={e.meta[key]}
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("site-event", {
                    detail: { name: "stream_click", platform: key },
                  }),
                )
              }
            >
              {text}
            </a>
          ),
      )}
    </div>
  );
  const cards = (list: Entry[]) => (
    <div className="cards">
      {list.map((e) => (
        <article className="tile" key={e.id}>
          {e.image && <img src={e.image} loading="lazy" alt={title(e)} />}
          <small>{e.meta.category || date(e.date)}</small>
          <h3>{title(e)}</h3>
          {body(e) && <p>{body(e)}</p>}
          {streams(e)}
          {e.meta.youtube && <Media url={e.meta.youtube} af={af} />}{" "}
          {e.url && <a href={e.url}>{t("Visit website", "Besoek webwerf")}</a>}
        </article>
      ))}
    </div>
  );
  const pressList = (
    <div>
      {news.map((e) => (
        <a className="newsrow" key={e.id} href={href("press", e.id)}>
          <span>
            {e.meta.category}
            <br />
            {date(e.date)}
          </span>
          <h3>{title(e)}</h3>
          <span aria-hidden="true">↗</span>
        </a>
      ))}
    </div>
  );
  const brandName = setting?.title || "Dillon Vorster";
  const brand = (
    <a className="brand" href={href("home")} aria-label="Dillon Vorster">
      <b>DV</b>
      <span>{brandName}</span>
    </a>
  );
  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={description} />
        <meta
          name="robots"
          content={indexable ? "index,follow" : "noindex,nofollow"}
        />
        <link rel="canonical" href={base + url} />
        {["en", "af"].map((l) => (
          <link
            key={l}
            rel="alternate"
            hrefLang={l}
            href={base + url.replace(/^\/(en|af)/, "/" + l)}
          />
        ))}
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={description} />
        <meta
          property="og:image"
          content={
            new URL(
              article?.image || setting?.image || "/media/artist.webp",
              base,
            ).href
          }
        />
        {setting?.meta.verification && (
          <meta
            name="google-site-verification"
            content={setting.meta.verification}
          />
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                "@context": "https://schema.org",
                "@type": "Person",
                name: "Dillon Vorster",
                url: base + href("home"),
                sameAs: by("link").map((e) => e.url),
              },
              ...(s === "shop"
                ? by("product").map((e) => ({
                    "@context": "https://schema.org",
                    "@type": "Product",
                    name: title(e),
                    image: e.image,
                    offers: {
                      "@type": "Offer",
                      priceCurrency: "ZAR",
                      price: Number(e.meta.cents) / 100,
                    },
                  }))
                : []),
            ]).replace(/</g, "\\u003c"),
          }}
        />
      </Head>
      <a className="skip" href="#main">
        {t("Skip to content", "Spring na inhoud")}
      </a>
      <header>
        {brand}
        <nav
          className={open ? "active" : ""}
          aria-label={t("Main navigation", "Hoofnavigasie")}
        >
          {(["music", "ministry", "about", "press", "shop", "epk"] as Section[])
            .filter(show)
            .map(nav)}
        </nav>
        <div className="headtools">
          <a
            className="language"
            href={url.replace(/^\/(en|af)/, af ? "/en" : "/af")}
            aria-label={af ? "English" : "Afrikaans"}
          >
            {af ? "EN" : "AF"}
          </a>
          {button("bookings", label("bookings"), "", "headerbtn")}
          <button
            className="hamb"
            aria-expanded={open}
            aria-label={t("Menu", "Kieslys")}
            onClick={() => menu(!open)}
          >
            ☰
          </button>
        </div>
      </header>
      <main id="main">
        {s === "home" ? (
          <>
            <section className="hero">
              <div
                className="herophoto"
                style={{
                  backgroundImage:
                    'url("' + (setting?.image || "/media/artist.webp") + '")',
                }}
              />
              <div className="herocopy">
                <div className="eyebrow">
                  <i />
                  {setting?.meta[af ? "eyebrowAf" : "eyebrow"] ||
                    t(
                      "South African recording artist",
                      "Suid-Afrikaanse opnamekunstenaar",
                    )}
                </div>
                <h1>
                  Dillon
                  <br />
                  <em>Vorster</em>
                </h1>
                <p>
                  {setting?.meta[af ? "rolesAf" : "roles"] ||
                    t(
                      "Singer-songwriter · Minister · Speaker",
                      "Sanger-liedjieskrywer · Prediker · Spreker",
                    )}
                </p>
                <div className="actions">
                  {button(
                    "bookings",
                    t("Book a performance", "Bespreek ’n optrede"),
                    "music",
                  )}
                  {button(
                    "bookings",
                    t("Ministry invitations", "Bedieningsuitnodigings"),
                    "ministry",
                    "btn ghost",
                  )}
                </div>
              </div>
            </section>
            {release && show("music") && (
              <section className="releasebar">
                {release.image && (
                  <img src={release.image} alt={title(release)} />
                )}
                <div>
                  <small>
                    {t("Featured release", "Uitgeligte uitreiking")}
                  </small>
                  <h2>{title(release)}</h2>
                </div>
                <div className="listen">{streams(release)}</div>
                {button("music", t("Discography", "Diskografie"), "", "under")}
              </section>
            )}
            {artist && show("about") && (
              <section className="spread light">
                <img src="/media/editorial.webp" alt="Dillon Vorster" />
                <div>
                  <small>{t("Biography", "Biografie")}</small>
                  <h2>{t("About Dillon", "Oor Dillon")}</h2>
                  <p>{body(artist)}</p>
                  {button("about", label("about"), "", "under")}
                </div>
              </section>
            )}
            {news.length > 0 && show("press") && (
              <section className="wrap">
                <small>
                  {t("Interviews & features", "Onderhoude en artikels")}
                </small>
                <h2>{t("Press & media", "Pers en media")}</h2>
                {pressList}
              </section>
            )}
            {by("sponsor").length > 0 && (
              <section className="wrap">
                <h2>{t("Sponsors", "Borge")}</h2>
                {cards(by("sponsor"))}
              </section>
            )}
            {by("product").some((e) => e.featured) && show("shop") && (
              <section className="wrap">
                {button("shop", label("shop"))}
                {cards(by("product").filter((e) => e.featured))}
              </section>
            )}
          </>
        ) : (
          <section className="wrap interior">
            <small>
              <a href={href("home")}>Dillon Vorster</a> / {label(s)}
            </small>
            <h1>
              {article
                ? title(article)
                : s === "bookings" && sub
                  ? t(
                      sub === "music"
                        ? "Music bookings"
                        : "Ministry invitations",
                      sub === "music"
                        ? "Musiekbesprekings"
                        : "Bedieningsuitnodigings",
                    )
                  : label(s)}
            </h1>
            {s === "music" && cards(releases)}
            {(s === "about" || s === "ministry") && (
              <div className="spread">
                <img
                  src={
                    s === "about" ? "/media/about.webp" : "/media/ministry.webp"
                  }
                  alt="Dillon Vorster"
                />
                <div>
                  {(s === "about" ? artist : ministry) && (
                    <p>{body((s === "about" ? artist : ministry)!)}</p>
                  )}
                  {button(
                    "bookings",
                    t("Invite Dillon", "Nooi Dillon"),
                    s === "about" ? "music" : "ministry",
                  )}
                </div>
              </div>
            )}
            {s === "ministry" &&
              cards(
                by("message").filter((e) => e.meta.category !== "Performance"),
              )}
            {s === "press" &&
              (article ? (
                <article className="article">
                  <small>
                    {article.meta.category} · {date(article.date)}
                  </small>
                  {article.image && (
                    <img src={article.image} alt={title(article)} />
                  )}
                  <p>{body(article)}</p>
                  {article.url && (
                    <Media url={article.meta.youtube || article.url} af={af} />
                  )}{" "}
                  {article.url && (
                    <a className="btn" href={article.url}>
                      {t("Open original feature", "Besoek oorspronklike bron")}
                    </a>
                  )}
                </article>
              ) : (
                pressList
              ))}
            {s === "bookings" && (
              <>
                <div className="tabs">
                  {button(
                    "bookings",
                    t("Music bookings", "Musiekbesprekings"),
                    "music",
                    sub !== "ministry" ? "btn" : "btn ghost",
                  )}
                  {button(
                    "bookings",
                    t("Ministry invitations", "Bedieningsuitnodigings"),
                    "ministry",
                    sub === "ministry" ? "btn" : "btn ghost",
                  )}
                </div>
                <Enquiry af={af} kind={sub || "music"} key={sub} />
              </>
            )}
            {s === "partners" && (
              <>
                <p>
                  {t(
                    "For sponsorships and brand collaborations, tell us about your organisation and the partnership you have in mind.",
                    "Vertel ons van jou organisasie en die borgskap of samewerking wat jy in gedagte het.",
                  )}
                </p>
                {cards(by("sponsor"))}
                {by("document")
                  .filter((e) => e.meta.category === "proposal")
                  .map((e) => (
                    <a key={e.id} href={e.url}>
                      {title(e)}
                    </a>
                  ))}
                <Enquiry af={af} kind="partner" />
              </>
            )}
            {s === "contact" && (
              <>
                {setting?.meta.contact && <p>{setting.meta.contact}</p>}
                <Enquiry af={af} kind="general" />
              </>
            )}
            {s === "shop" && <Shop af={af} products={by("product")} />}
            {s === "epk" && (
              <>
                <div className="spread">
                  <img src="/media/portrait.webp" alt="Dillon Vorster" />
                  <div>
                    {artist && <p>{body(artist)}</p>}
                    <a
                      className="btn"
                      download
                      href={
                        by("document").find(
                          (e) => e.meta.category === "epk-" + lang,
                        )?.url || "/media/press-kit-" + lang + ".pdf"
                      }
                    >
                      {t("Download press kit", "Laai perspakket af")} · PDF
                    </a>
                  </div>
                </div>
                <h2>{t("Press photographs", "Persfoto’s")}</h2>
                <div className="cards">
                  {["artist", "editorial", "prayer"].map((n) => (
                    <a
                      className="tile"
                      key={n}
                      download
                      href={"/media/" + n + ".webp"}
                    >
                      <img
                        src={"/media/" + n + ".webp"}
                        alt={"Dillon Vorster · " + n}
                      />
                      {t("Download photograph", "Laai foto af")}
                    </a>
                  ))}
                </div>
                <h2>{label("music")}</h2>
                {cards(releases)}
                {cards(by("message"))}
                {button("bookings", label("bookings"))}
              </>
            )}
            {s === "privacy" && (
              <article className="article">
                <p>
                  {t(
                    "When you send an enquiry, we use the contact and event details you provide to respond and manage your request. For orders, we use your email, delivery details and order history to process payment and fulfil your purchase. Paystack handles card details.",
                    "Wanneer jy ’n navraag stuur, gebruik ons jou kontak- en geleentheidsbesonderhede om te antwoord en jou versoek te hanteer. Vir bestellings gebruik ons jou e-posadres, afleweringsbesonderhede en bestelgeskiedenis. Paystack hanteer kaartbesonderhede.",
                  )}
                </p>
                <p>
                  {t(
                    "You can ask to access, correct or delete your information through the contact form. Optional audience measurement requires your consent.",
                    "Jy kan deur die kontakvorm vra om jou inligting te sien, reg te stel of te laat verwyder. Opsionele gehoormeting vereis jou toestemming.",
                  )}
                </p>
                {button("contact", label("contact"))}
              </article>
            )}
          </section>
        )}
      </main>
      <footer>
        {brand}
        <div>
          {(["bookings", "partners", "contact", "epk", "privacy"] as Section[])
            .filter(show)
            .map(nav)}
        </div>
        <div>
          {by("link").map((e) => (
            <a key={e.id} href={e.url}>
              {title(e)}
            </a>
          ))}
        </div>
        <small>© {new Date().getFullYear()} Dillon Vorster</small>
      </footer>
      <Tracking af={af} settings={setting?.meta || {}} />
    </>
  );
}
