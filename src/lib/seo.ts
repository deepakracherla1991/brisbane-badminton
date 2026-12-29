import { site } from "@/content/site";

/** Search-engine helpers: one place for the venue's structured data and local keywords. */

export const VENUE_ID = `${site.url}/#venue`;

/** Suburbs around Crestmead that the venue serves, for "near me" searches. */
export const NEARBY_SUBURBS = [
  "Crestmead",
  "Logan",
  "Browns Plains",
  "Marsden",
  "Park Ridge",
  "Regents Park",
  "Heritage Park",
  "Kingston",
  "Springwood",
  "Sunnybank",
  "Calamvale",
  "Brisbane southside",
] as const;

export const absoluteUrl = (path: string) => `${site.url}${path === "/" ? "" : path}`;

/** The venue: a sports centre (local business) with address, hours and contact details. */
export const venueJsonLd = {
  "@context": "https://schema.org",
  "@type": "SportsActivityLocation",
  "@id": VENUE_ID,
  name: site.name,
  alternateName: ["Brisbane Badminton Centre", "Brisbane Badminton Academy"],
  description: site.description,
  url: site.url,
  logo: `${site.url}/logos/logo-full-color.png`,
  image: [`${site.url}/images/gallery/main-page.jpg`, `${site.url}/images/gallery/courts-landscape.jpg`],
  email: site.contact.email,
  telephone: site.contact.whatsapp,
  priceRange: "$$",
  currenciesAccepted: "AUD",
  hasMap: site.contact.mapsUrl,
  address: {
    "@type": "PostalAddress",
    streetAddress: "39 Quilton Pl",
    addressLocality: "Crestmead",
    addressRegion: "QLD",
    postalCode: "4132",
    addressCountry: "AU",
  },
  areaServed: [{ "@type": "City", name: "Brisbane" }, { "@type": "City", name: "Logan City" }, ...NEARBY_SUBURBS.slice(2, 11).map((name) => ({ "@type": "Place", name }))],
  amenityFeature: [
    { "@type": "LocationFeatureSpecification", name: "9 BWF-standard badminton courts", value: true },
    { "@type": "LocationFeatureSpecification", name: "Pro shop and racquet restringing", value: true },
    { "@type": "LocationFeatureSpecification", name: "Online court booking", value: true },
  ],
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "10:00", closes: "23:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "06:00", closes: "23:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Sunday", opens: "06:00", closes: "21:00" },
  ],
  sameAs: [site.contact.facebook, site.contact.instagram],
};

export const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${site.url}/#website`,
  name: site.name,
  url: site.url,
  inLanguage: "en-AU",
  publisher: { "@id": VENUE_ID },
};

/** FAQ rich results from question/answer pairs shown on the page. */
export const faqJsonLd = (faqs: readonly { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

/** Breadcrumb trail, e.g. [["Academy", "/academy"], ["Little Smashers", "/academy/programs/little-smashers"]]. */
export const breadcrumbJsonLd = (items: [name: string, path: string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [["Home", "/"] as [string, string], ...items].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absoluteUrl(path) })),
});

/** Metadata for a page: canonical URL plus matching Open Graph and Twitter titles. */
export function pageMetadata({ title, description, path, image }: { title: string; description: string; path: string; image?: string }) {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, ...(image ? { images: [image] } : {}) },
    twitter: { title, description, ...(image ? { images: [image] } : {}) },
  };
}
