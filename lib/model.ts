export const kinds = [
  "profile",
  "release",
  "press",
  "message",
  "sponsor",
  "product",
  "discount",
  "link",
  "document",
  "settings",
] as const;
export type Kind = (typeof kinds)[number];
export interface Entry {
  id: string;
  kind: Kind;
  title: string;
  titleAf: string;
  body: string;
  bodyAf: string;
  image: string;
  url: string;
  published: boolean;
  featured: boolean;
  date: string;
  meta: Record<string, string>;
}
export function entry(
  id: string,
  kind: Kind,
  title: string,
  titleAf = title,
  attrs: Partial<Entry> = {},
): Entry {
  return {
    id,
    kind,
    title,
    titleAf,
    body: "",
    bodyAf: "",
    image: "",
    url: "",
    published: true,
    featured: false,
    date: "",
    meta: {},
    ...attrs,
  };
}
export const routes = {
  home: ["Home", "Tuis"],
  music: ["Music", "Musiek"],
  about: ["About", "Oor Dillon"],
  ministry: ["Ministry", "Bediening"],
  press: ["Press", "Pers"],
  bookings: ["Bookings", "Besprekings"],
  epk: ["Press kit", "Perspakket"],
  partners: ["Partnerships", "Vennootskappe"],
  contact: ["Contact", "Kontak"],
  shop: ["Shop", "Winkel"],
  privacy: ["Privacy", "Privaatheid"],
};
export type Section = keyof typeof routes;
export const enquiryKinds = [
  "music",
  "ministry",
  "partner",
  "general",
] as const;
