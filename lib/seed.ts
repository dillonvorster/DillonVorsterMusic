import { readFileSync, existsSync } from "node:fs";
import { entry } from "./model";
export function seed() {
  const path = "data/catalogue.json";
  const catalogue: {
    title: string;
    date?: string;
    artwork?: string;
    apple?: string;
    spotify?: string;
    youtube?: string;
  }[] = existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8"))
    : [{ title: "Sal ek Ophou" }, { title: "Dans met my" }];
  return [
    entry("artist", "profile", "Dillon Vorster", "Dillon Vorster", {
      body: "Dillon Vorster is a South African recording artist and songwriter. His Afrikaans singles include Dans met my and Sal ek Ophou. Alongside his music, Dillon serves as a Christian minister, public speaker and devotional author.",
      bodyAf:
        "Dillon Vorster is ’n Suid-Afrikaanse opnamekunstenaar en liedjieskrywer. Sy Afrikaanse enkelsnitte sluit Dans met my en Sal ek Ophou in. Benewens sy musiek is Dillon ’n Christenbedienaar, openbare spreker en skrywer van oordenkings.",
    }),
    entry("ministry", "profile", "Ministry", "Bediening", {
      body: "Invite Dillon to speak at a church service, conference or community gathering. Share the theme of your event and the people you hope to reach.",
      bodyAf:
        "Nooi Dillon om by ’n kerkdiens, konferensie of gemeenskapsbyeenkoms te praat. Vertel ons van jou tema en die mense wat jy hoop om te bereik.",
    }),
    ...catalogue.map((r, i) =>
      entry("release-" + i, "release", r.title, r.title, {
        featured: i === 0,
        date: r.date || "",
        image: r.artwork || "",
        meta: Object.fromEntries(
          Object.entries({
            apple: r.apple,
            spotify: r.spotify,
            youtube: r.youtube,
          }).filter(([, v]) => v),
        ) as Record<string, string>,
      }),
    ),
    entry("only-god", "message", "Only God can", "Net God kan", {
      meta: { youtube: "https://www.youtube.com/watch?v=Jdn3RbYIJVE" },
    }),
    entry("raise-me-up", "message", "You Raise Me Up", "You Raise Me Up", {
      meta: {
        category: "Performance",
        youtube: "https://www.youtube.com/watch?v=ICoK9D5OAGY",
      },
    }),
    entry(
      "ofm-klanktoets",
      "press",
      "In conversation with OFM",
      "In gesprek met OFM",
      {
        body: "On Klanktoets, Dillon discusses Sal ek Ophou, following Dans met my, and what lies ahead for his Afrikaans music.",
        bodyAf:
          "Op Klanktoets gesels Dillon oor Sal ek Ophou, die opvolg van Dans met my, en oor sy pad vorentoe in Afrikaanse musiek.",
        url: "https://www.iono.fm/e/1741547",
        date: "2026-11-17",
        meta: { category: "Radio · OFM" },
      },
    ),
    entry("instagram", "link", "Instagram", "Instagram", {
      url: "https://www.instagram.com/dillonvorsterofficial/",
    }),
    entry("youtube", "link", "YouTube", "YouTube", {
      url: "https://www.youtube.com/channel/UCF8T6hzAKUJSOTiQ-CzEM_A",
    }),
    entry("linktree", "link", "Linktree", "Linktree", {
      url: "https://linktr.ee/DillonVorster",
    }),
  ];
}
